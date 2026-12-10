import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/recommendations/route";
import type { RecommendationsResponse } from "@/lib/weekend/types";

const HOME = { lat: 37.2636, lng: 127.0286 };
// 2026-12-10(목) 09:00 KST
const THURSDAY = "2026-12-10T00:00:00Z";

type Handler = (url: URL) => unknown | Promise<unknown>;

function tourItem(over: Record<string, string>) {
  return {
    contentid: "1",
    contenttypeid: "12",
    title: "장소",
    addr1: "경기도",
    mapx: String(HOME.lng),
    mapy: String(HOME.lat + 0.1),
    ...over,
  };
}

function tourResponse(items: unknown[]) {
  return {
    response: {
      header: { resultCode: "0000", resultMsg: "OK" },
      body: { items: items.length ? { item: items } : "", totalCount: items.length },
    },
  };
}

function filterByType(body: unknown, type: string, lcls: string | null) {
  const items = (body as ReturnType<typeof tourResponse>).response.body.items;
  const list = typeof items === "object" ? (items.item as { contenttypeid: string; lclsSystm3?: string }[]) : [];
  return tourResponse(list.filter((i) => i.contenttypeid === type && (!lcls || i.lclsSystm3 === lcls)));
}

function kmaResponse(items: unknown[]) {
  return {
    response: {
      header: { resultCode: "00", resultMsg: "NORMAL_SERVICE" },
      body: { items: { item: items }, totalCount: items.length },
    },
  };
}

function forecast(date: string, time: string, category: string, value: string) {
  return { fcstDate: date, fcstTime: time, category, fcstValue: value };
}

function kidscafeResponse(rows: unknown[]) {
  return {
    Kidscafe: [
      { head: [{ list_total_count: rows.length }, { RESULT: { CODE: "INFO-000" } }] },
      { row: rows },
    ],
  };
}

const defaults: Record<string, Handler> = {
  locationBasedList2: () => tourResponse([]),
  searchFestival2: () => tourResponse([]),
  getVilageFcst: () => kmaResponse([]),
  Kidscafe: () => kidscafeResponse([]),
};

function mockApis(handlers: Partial<Record<string, Handler>>) {
  const all = { ...defaults, ...handlers };
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const op = url.pathname.split("/").pop() ?? "";
    const handler = all[op];
    if (!handler) throw new Error(`unexpected request ${url.pathname}`);
    let body = await handler(url);
    // Like the real TourAPI, locationBasedList2 only returns the requested contentTypeId.
    const type = url.searchParams.get("contentTypeId");
    if (op === "locationBasedList2" && type) body = filterByType(body, type, url.searchParams.get("lclsSystm3"));
    return new Response(JSON.stringify(body), { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function call(now = THURSDAY) {
  vi.setSystemTime(new Date(now));
  const res = await GET(
    new Request(`http://localhost/api/recommendations?lat=${HOME.lat}&lng=${HOME.lng}`)
  );
  return { status: res.status, text: await res.clone().text(), body: (await res.json()) as RecommendationsResponse };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  process.env.DATA_GO_KR_SERVICE_KEY = "SECRET-DATA-KEY";
  process.env.GG_DATA_API_KEY = "SECRET-GG-KEY";
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("추천 API", () => {
  it("집에서 40km 안의 관광지·문화시설·대형 쇼핑시설만 추천하고 거리와 실내/야외를 함께 준다", async () => {
    mockApis({
      locationBasedList2: () =>
        tourResponse([
          tourItem({ contentid: "a", contenttypeid: "12", title: "가까운 공원" }),
          tourItem({ contentid: "b", contenttypeid: "14", title: "어린이 박물관" }),
          tourItem({ contentid: "c", contenttypeid: "38", title: "아울렛", lclsSystm3: "SH020200" }),
          tourItem({ contentid: "c2", contenttypeid: "38", title: "백화점", lclsSystm3: "SH010100" }),
          tourItem({ contentid: "c3", contenttypeid: "38", title: "쇼핑몰", lclsSystm3: "SH020100" }),
          tourItem({ contentid: "c4", contenttypeid: "38", title: "화장품 매장", lclsSystm3: "SH040300" }),
          tourItem({ contentid: "c5", contenttypeid: "38", title: "전통시장", lclsSystm3: "SH060200" }),
          tourItem({ contentid: "d", contenttypeid: "28", title: "번지점프장" }),
          tourItem({ contentid: "e", contenttypeid: "39", title: "식당" }),
          tourItem({ contentid: "f", contenttypeid: "12", title: "먼 수목원", mapy: String(HOME.lat + 0.45) }),
        ]),
    });

    const { body } = await call();
    const byName = Object.fromEntries(body.places.map((p) => [p.name, p]));

    expect(Object.keys(byName).sort()).toEqual(["가까운 공원", "백화점", "쇼핑몰", "아울렛", "어린이 박물관"].sort());
    expect(byName["가까운 공원"]).toMatchObject({ kind: "tour", indoor: false });
    expect(byName["어린이 박물관"]).toMatchObject({ kind: "culture", indoor: true });
    expect(byName["아울렛"]).toMatchObject({ kind: "shopping", indoor: true });
    // 위도 0.1도 ≈ 11.1km
    expect(byName["가까운 공원"].distanceKm).toBeCloseTo(11.1, 0);
  });

  it("경기도 키즈카페는 영업 중이고 40km 안인 곳만 실내 장소로 추천한다", async () => {
    mockApis({
      Kidscafe: () =>
        kidscafeResponse([
          { BIZPLC_NM: "영업 키즈카페", BSN_STATE_NM: "영업", REFINE_WGS84_LAT: HOME.lat + 0.05, REFINE_WGS84_LOGT: HOME.lng, REFINE_ROADNM_ADDR: "수원시" },
          { BIZPLC_NM: "폐업 키즈카페", BSN_STATE_NM: "폐업", REFINE_WGS84_LAT: HOME.lat + 0.05, REFINE_WGS84_LOGT: HOME.lng },
          { BIZPLC_NM: "먼 키즈카페", BSN_STATE_NM: "영업", REFINE_WGS84_LAT: HOME.lat + 0.5, REFINE_WGS84_LOGT: HOME.lng },
          { BIZPLC_NM: "좌표 없는 키즈카페", BSN_STATE_NM: "영업", REFINE_WGS84_LAT: null, REFINE_WGS84_LOGT: null },
        ]),
    });

    const { body } = await call();

    expect(body.places.map((p) => p.name)).toEqual(["영업 키즈카페"]);
    expect(body.places[0]).toMatchObject({ kind: "kidscafe", indoor: true });
  });

  it("항목마다 주소에서 뽑은 시/구/동 위치를 주고, 키즈카페에는 시설 정보로 만든 한 줄 설명을 준다", async () => {
    mockApis({
      locationBasedList2: () =>
        tourResponse([
          tourItem({ contentid: "a", title: "올림픽공원", addr1: "경기도 수원시 권선구 효원로256번길 16 (권선동)" }),
          tourItem({ contentid: "b", contenttypeid: "14", title: "서울 미술관", addr1: "서울특별시 강남구 테헤란로 지하538 (삼성동)" }),
          tourItem({ contentid: "c", title: "주소만 있는 곳", addr1: "경기도 용인시 처인구 포곡읍 에버랜드로 199" }),
        ]),
      Kidscafe: () =>
        kidscafeResponse([
          {
            BIZPLC_NM: "점프 키즈카페",
            BSN_STATE_NM: "영업",
            REFINE_WGS84_LAT: HOME.lat + 0.05,
            REFINE_WGS84_LOGT: HOME.lng,
            REFINE_ROADNM_ADDR: "경기도 의정부시 용민로 198, 월드 본 타워 지상3층 303호",
            REFINE_LOTNO_ADDR: "경기도 의정부시 민락동 806 ",
            TOT_FACLT_SCALE: 133.7,
          },
        ]),
    });

    const { body } = await call();
    const byName = Object.fromEntries(body.places.map((p) => [p.name, p]));

    expect(byName["올림픽공원"].area).toBe("수원시 권선구 권선동");
    expect(byName["서울 미술관"].area).toBe("서울 강남구 삼성동");
    expect(byName["주소만 있는 곳"].area).toBe("용인시 처인구 포곡읍");
    expect(byName["점프 키즈카페"].area).toBe("의정부시 민락동");
    expect(byName["점프 키즈카페"].summary).toBe("경기도 인허가 키즈카페 · 시설 면적 134㎡");
  });

  it("이번 주말과 기간이 겹치는 행사를 다른 장소보다 먼저 두고, 겹치지 않는 행사는 뺀다", async () => {
    mockApis({
      locationBasedList2: () =>
        tourResponse([tourItem({ contentid: "near", title: "아주 가까운 공원", mapy: String(HOME.lat + 0.01) })]),
      searchFestival2: () =>
        tourResponse([
          tourItem({ contentid: "ev1", contenttypeid: "15", title: "겨울 빛 축제", eventstartdate: "20261201", eventenddate: "20261212" }),
          tourItem({ contentid: "ev2", contenttypeid: "15", title: "일요일 시작 축제", eventstartdate: "20261213", eventenddate: "20261231" }),
          tourItem({ contentid: "ev3", contenttypeid: "15", title: "다음 주 축제", eventstartdate: "20261219", eventenddate: "20261220" }),
          tourItem({ contentid: "ev4", contenttypeid: "15", title: "지난 축제", eventstartdate: "20261101", eventenddate: "20261211" }),
          tourItem({ contentid: "ev5", contenttypeid: "15", title: "먼 축제", eventstartdate: "20261212", eventenddate: "20261213", mapy: String(HOME.lat + 0.5) }),
        ]),
    });

    const { body } = await call();

    expect(body.saturday).toBe("20261212");
    expect(body.sunday).toBe("20261213");
    expect(body.places.map((p) => p.name)).toEqual(["겨울 빛 축제", "일요일 시작 축제", "아주 가까운 공원"]);
    expect(body.places[0]).toMatchObject({ kind: "event", indoor: false, eventStart: "20261201", eventEnd: "20261212" });
  });

  it("토요일과 일요일 각각의 강수 여부와 최저·최고 기온을 주고, 예보가 없는 날은 없다고 알린다", async () => {
    mockApis({
      getVilageFcst: () =>
        kmaResponse([
          forecast("20261212", "0600", "TMN", "-3.0"),
          forecast("20261212", "1500", "TMX", "5.0"),
          forecast("20261212", "1200", "PTY", "1"),
          forecast("20261212", "1200", "POP", "70"),
          forecast("20261212", "1200", "TMP", "4"),
        ]),
    });

    const { body } = await call();

    expect(body.weather).toEqual([
      { date: "20261212", available: true, precip: "rain", sky: null, minTemp: -3, maxTemp: 5 },
      { date: "20261213", available: false, precip: null, sky: null, minTemp: null, maxTemp: null },
    ]);
  });

  it("10–17시 하늘 상태(SKY 1 맑음, 3 구름많음, 4 흐림) 중 가장 많은 것을 그날 하늘로 주고, 같으면 더 흐린 쪽으로 본다", async () => {
    mockApis({
      getVilageFcst: () =>
        kmaResponse([
          forecast("20261212", "0900", "SKY", "4"),
          forecast("20261212", "1000", "SKY", "1"),
          forecast("20261212", "1100", "SKY", "1"),
          forecast("20261212", "1200", "SKY", "3"),
          forecast("20261212", "1800", "SKY", "4"),
          forecast("20261213", "1000", "SKY", "1"),
          forecast("20261213", "1100", "SKY", "4"),
        ]),
    });

    const { body } = await call();

    expect(body.weather.map((d) => d.sky)).toEqual(["clear", "overcast"]);
  });

  it("그날 10–17시 예보가 없으면 강수를 판단할 수 없으므로 예보가 없는 날로 본다", async () => {
    mockApis({
      getVilageFcst: () =>
        kmaResponse([forecast("20261212", "1800", "TMP", "2"), forecast("20261212", "1800", "PTY", "0")]),
    });

    const { body } = await call();

    expect(body.weather[0]).toMatchObject({ date: "20261212", available: false });
  });

  it("외부 API 하나가 실패해도 나머지 추천은 주고, 불러오지 못한 정보를 알린다", async () => {
    mockApis({
      locationBasedList2: () => tourResponse([tourItem({ contentid: "a", title: "가까운 공원" })]),
      Kidscafe: () => {
        throw new Error("network down");
      },
      getVilageFcst: () => ({ response: { header: { resultCode: "03", resultMsg: "NO_DATA" } } }),
    });

    const { status, body } = await call();

    expect(status).toBe(200);
    expect(body.places.map((p) => p.name)).toEqual(["가까운 공원"]);
    expect(body.failedSources.sort()).toEqual(["날씨", "키즈카페 정보"].sort());
  });

  it("응답에는 인증키가 나타나지 않는다", async () => {
    mockApis({
      locationBasedList2: () => {
        throw new Error("boom");
      },
    });

    const { text } = await call();

    expect(text).not.toContain("SECRET-DATA-KEY");
    expect(text).not.toContain("SECRET-GG-KEY");
  });

  it("위치가 없거나 숫자가 아니면 400을 준다", async () => {
    mockApis({});
    const res = await GET(new Request("http://localhost/api/recommendations?lat=abc"));
    expect(res.status).toBe(400);
  });
});
