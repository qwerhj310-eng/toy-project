import { kstNowParts, previousDate } from "@/lib/weekend/dates";
import { distanceKm, MAX_DISTANCE_KM, toKmaGrid } from "@/lib/weekend/geo";
import type { Home, Place, PlaceKind } from "@/lib/weekend/types";
import { areaFromAddress } from "@/lib/weekend/area";
import type { ForecastItem } from "@/lib/weekend/weather";

const TOUR_BASE = "https://apis.data.go.kr/B551011/KorService2";
const KMA_BASE = "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0";
const GG_BASE = "https://openapi.gg.go.kr";

const DAY = 60 * 60 * 24;

// TourAPI contenttypeid → place kind. Leisure (28), lodging (32), food (39), courses (25) are excluded.
const TOUR_KINDS: Record<string, { kind: PlaceKind; indoor: boolean }> = {
  "12": { kind: "tour", indoor: false },
  "14": { kind: "culture", indoor: true },
  "38": { kind: "shopping", indoor: true },
};
// Shopping is limited to large facilities: department stores, malls, outlets.
// Most other TourAPI shopping entries are brand shops (SH040300) that are not outings with a child.
const LARGE_SHOPPING = ["SH010100", "SH020100", "SH020200"];
const TOUR_QUERIES: { contentTypeId: string; lclsSystm3?: string }[] = [
  { contentTypeId: "12" },
  { contentTypeId: "14" },
  ...LARGE_SHOPPING.map((lclsSystm3) => ({ contentTypeId: "38", lclsSystm3 })),
];

/** A failure whose message never carries the request URL (which holds the service key). */
export class SourceError extends Error {}

async function getJson(url: URL, revalidate: number): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { next: { revalidate } });
  } catch {
    throw new SourceError(`request to ${url.hostname} failed`);
  }
  if (!res.ok) throw new SourceError(`${url.hostname} responded ${res.status}`);
  try {
    return await res.json();
  } catch {
    throw new SourceError(`${url.hostname} returned non-JSON`);
  }
}

function serviceKey() {
  const key = process.env.DATA_GO_KR_SERVICE_KEY;
  if (!key) throw new SourceError("DATA_GO_KR_SERVICE_KEY is not set");
  return key;
}

type TourItem = Record<string, string | undefined>;

function tourItems(json: unknown): TourItem[] {
  const response = (json as { response?: { header?: { resultCode?: string }; body?: { items?: unknown } } })
    ?.response;
  if (response?.header?.resultCode !== "0000") throw new SourceError("TourAPI returned an error");
  const items = response.body?.items as { item?: TourItem[] | TourItem } | "" | undefined;
  if (!items || !items.item) return [];
  return Array.isArray(items.item) ? items.item : [items.item];
}

function tourUrl(operation: string, params: Record<string, string>) {
  const url = new URL(`${TOUR_BASE}/${operation}`);
  url.search = new URLSearchParams({
    serviceKey: serviceKey(),
    MobileOS: "ETC",
    MobileApp: "weekend-where",
    _type: "json",
    ...params,
  }).toString();
  return url;
}

function withinRange(home: Home, lat: number, lng: number) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;
  const km = distanceKm(home, { lat, lng });
  return km <= MAX_DISTANCE_KM ? Math.round(km * 10) / 10 : null;
}

export async function fetchTourPlaces(home: Home): Promise<Place[]> {
  const lists = await Promise.all(
    TOUR_QUERIES.map(async (query) =>
      tourItems(
        await getJson(
          tourUrl("locationBasedList2", {
            numOfRows: "1000",
            pageNo: "1",
            mapX: String(home.lng),
            mapY: String(home.lat),
            radius: String(MAX_DISTANCE_KM * 1000),
            arrange: "E",
            ...query,
          }),
          DAY
        )
      )
    )
  );

  const places: Place[] = [];
  for (const item of lists.flat()) {
    const type = TOUR_KINDS[item.contenttypeid ?? ""];
    if (!type) continue;
    if (item.contenttypeid === "38" && !LARGE_SHOPPING.includes(item.lclsSystm3 ?? "")) continue;
    const km = withinRange(home, Number(item.mapy), Number(item.mapx));
    if (km === null) continue;
    places.push({
      id: `tour:${item.contentid}`,
      name: item.title ?? "",
      ...type,
      distanceKm: km,
      address: item.addr1 || undefined,
      area: areaFromAddress(item.addr1),
    });
  }
  return places;
}

export async function fetchWeekendEvents(home: Home, saturday: string, sunday: string): Promise<Place[]> {
  // searchFestival2 returns events that are still running on or after eventStartDate.
  const items = tourItems(
    await getJson(tourUrl("searchFestival2", { numOfRows: "2000", pageNo: "1", eventStartDate: saturday }), DAY / 4)
  );

  const events: Place[] = [];
  for (const item of items) {
    const start = item.eventstartdate ?? "";
    const end = item.eventenddate ?? "";
    if (!start || !end || start > sunday || end < saturday) continue;
    const km = withinRange(home, Number(item.mapy), Number(item.mapx));
    if (km === null) continue;
    events.push({
      id: `tour:${item.contentid}`,
      name: item.title ?? "",
      kind: "event",
      indoor: false,
      distanceKm: km,
      address: item.addr1 || undefined,
      area: areaFromAddress(item.addr1),
      eventStart: start,
      eventEnd: end,
    });
  }
  return events;
}

type KidscafeRow = {
  BIZPLC_NM?: string;
  BSN_STATE_NM?: string;
  REFINE_WGS84_LAT?: number | string | null;
  REFINE_WGS84_LOGT?: number | string | null;
  REFINE_ROADNM_ADDR?: string | null;
  REFINE_LOTNO_ADDR?: string | null;
  TOT_FACLT_SCALE?: number | string | null;
};

function kidscafeSummary(row: KidscafeRow) {
  const size = Number(row.TOT_FACLT_SCALE);
  return Number.isFinite(size) && size > 0
    ? `경기도 인허가 키즈카페 · 시설 면적 ${Math.round(size)}㎡`
    : "경기도 인허가 키즈카페";
}

export async function fetchKidscafes(home: Home): Promise<Place[]> {
  const key = process.env.GG_DATA_API_KEY;
  if (!key) throw new SourceError("GG_DATA_API_KEY is not set");
  const url = new URL(`${GG_BASE}/Kidscafe`);
  url.search = new URLSearchParams({ KEY: key, Type: "json", pIndex: "1", pSize: "1000" }).toString();

  const json = (await getJson(url, DAY)) as { Kidscafe?: [unknown, { row?: KidscafeRow[] }] };
  if (!json?.Kidscafe) throw new SourceError("Gyeonggi data returned an error");
  const rows = json.Kidscafe[1]?.row ?? [];

  const places: Place[] = [];
  for (const row of rows) {
    if (row.BSN_STATE_NM !== "영업" || row.REFINE_WGS84_LAT == null || row.REFINE_WGS84_LOGT == null) continue;
    const km = withinRange(home, Number(row.REFINE_WGS84_LAT), Number(row.REFINE_WGS84_LOGT));
    if (km === null) continue;
    const address = row.REFINE_ROADNM_ADDR || row.REFINE_LOTNO_ADDR || undefined;
    places.push({
      id: `kidscafe:${row.BIZPLC_NM}|${address ?? ""}`,
      name: row.BIZPLC_NM ?? "",
      kind: "kidscafe",
      indoor: true,
      distanceKm: km,
      address: address?.trim(),
      area: areaFromAddress(row.REFINE_ROADNM_ADDR, row.REFINE_LOTNO_ADDR),
      summary: kidscafeSummary(row),
    });
  }
  return places;
}

/** The latest short-term forecast base time that KMA has already published. */
function latestBase(now: Date) {
  const { date, hour, minute } = kstNowParts(now);
  const minutes = hour * 60 + minute - 15;
  const bases = [2, 5, 8, 11, 14, 17, 20, 23];
  const base = [...bases].reverse().find((h) => h * 60 <= minutes);
  if (base === undefined) return { baseDate: previousDate(date), baseTime: "2300" };
  return { baseDate: date, baseTime: `${String(base).padStart(2, "0")}00` };
}

export async function fetchForecast(home: Home, now: Date): Promise<ForecastItem[]> {
  const { nx, ny } = toKmaGrid(home.lat, home.lng);
  const { baseDate, baseTime } = latestBase(now);
  const url = new URL(`${KMA_BASE}/getVilageFcst`);
  url.search = new URLSearchParams({
    serviceKey: serviceKey(),
    dataType: "JSON",
    numOfRows: "1500",
    pageNo: "1",
    base_date: baseDate,
    base_time: baseTime,
    nx: String(nx),
    ny: String(ny),
  }).toString();

  const json = (await getJson(url, 60 * 30)) as {
    response?: { header?: { resultCode?: string }; body?: { items?: { item?: ForecastItem[] } } };
  };
  if (json?.response?.header?.resultCode !== "00") throw new SourceError("KMA returned an error");
  return json.response.body?.items?.item ?? [];
}

// About two lines of small text on a phone.
const SUMMARY_MAX = 120;
function shortSummary(overview: string) {
  const text = overview.replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const sentences = text.match(/[^.!?]+(?:[.!?]+|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  let summary = "";
  for (const sentence of sentences) {
    const next = summary ? `${summary} ${sentence}` : sentence;
    if (next.length > SUMMARY_MAX) break;
    summary = next;
  }
  if (summary) return summary;
  const first = sentences[0] ?? text;
  return first.length > SUMMARY_MAX ? `${first.slice(0, SUMMARY_MAX)}…` : first;
}

/** One-line description from TourAPI's overview, or null when it has none. */
export async function fetchTourSummary(contentId: string): Promise<string | null> {
  const [item] = tourItems(await getJson(tourUrl("detailCommon2", { contentId }), DAY * 7));
  const summary = item?.overview ? shortSummary(item.overview) : "";
  return summary || null;
}
