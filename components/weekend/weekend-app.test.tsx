import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WeekendApp } from "@/components/weekend/weekend-app";

// The real map needs a canvas-capable browser; the test stands in a click at a known point.
vi.mock("@/components/weekend/home-map", () => ({
  HomeMap: ({ center, onPick }: { center: { lat: number; lng: number }; onPick: (p: { lat: number; lng: number }) => void }) => (
    <div data-testid="home-map" data-center={`${center.lat},${center.lng}`}>
      <button type="button" onClick={() => onPick({ lat: 37.2636, lng: 127.0286 })}>
        지도에서 수원 찍기
      </button>
    </div>
  ),
}));
import type { DayWeather, Place, RecommendationsResponse } from "@/lib/weekend/types";

const THURSDAY = new Date("2026-12-10T00:00:00Z"); // 09:00 KST
const SATURDAY = new Date("2026-12-12T00:00:00Z"); // 09:00 KST

const park: Place = { id: "tour:1", name: "호수 공원", kind: "tour", indoor: false, distanceKm: 12.3 };
const museum: Place = { id: "tour:2", name: "어린이 박물관", kind: "culture", indoor: true, distanceKm: 8.1 };
const forest: Place = { id: "tour:3", name: "숲 체험원", kind: "tour", indoor: false, distanceKm: 20 };
const zoo: Place = { id: "tour:4", name: "동물원", kind: "tour", indoor: false, distanceKm: 25 };
const kidscafe: Place = { id: "kidscafe:a", name: "점프 키즈카페", kind: "kidscafe", indoor: true, distanceKm: 3.4 };
const festival: Place = {
  id: "tour:9",
  name: "겨울 빛 축제",
  kind: "event",
  indoor: false,
  distanceKm: 30,
  eventStart: "20261201",
  eventEnd: "20261213",
};

const rainySaturday: DayWeather = { date: "20261212", available: true, precip: "rain", sky: "overcast", minTemp: -3, maxTemp: 5 };
const noSunday: DayWeather = { date: "20261213", available: false, precip: null, sky: null, minTemp: null, maxTemp: null };

function response(over: Partial<RecommendationsResponse> = {}): RecommendationsResponse {
  return {
    saturday: "20261212",
    sunday: "20261213",
    places: [festival, kidscafe, museum, park, forest, zoo],
    weather: [rainySaturday, noSunday],
    failedSources: [],
    ...over,
  };
}

function mockRecommendations(
  body: RecommendationsResponse | Promise<never>,
  summaries: Record<string, string> = {}
) {
  const fetchMock = vi.fn<(input: RequestInfo | URL) => Promise<Response>>(async (input) => {
    if (String(input).startsWith("/api/place-summaries")) {
      const ids = new URL(String(input), "http://localhost").searchParams.get("ids")?.split(",") ?? [];
      const picked = Object.fromEntries(ids.filter((id) => summaries[id]).map((id) => [id, summaries[id]]));
      return new Response(JSON.stringify({ summaries: picked }), { status: 200 });
    }
    return body instanceof Promise ? body : new Response(JSON.stringify(body), { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function saveHome() {
  localStorage.setItem("weekend:home", JSON.stringify({ lat: 37.26, lng: 127.03 }));
}

function region(name: string) {
  return screen.getByRole("region", { name });
}

function card(name: string) {
  return screen.getByRole("listitem", { name });
}

async function renderLoaded(now = THURSDAY) {
  const view = render(<WeekendApp now={now} />);
  await screen.findByRole("region", { name: "추천" });
  return view;
}

function remount(now = THURSDAY) {
  const view = render(<WeekendApp now={now} />);
  return view;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("집 위치", () => {
  it("집 위치가 없으면 저장하라는 안내를 보여주고, 저장한 위치는 다시 열어도 유지된다", async () => {
    const fetchMock = mockRecommendations(response());
    const first = render(<WeekendApp now={THURSDAY} />);

    expect(screen.getByRole("heading", { name: "집 위치를 먼저 저장해 주세요" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "추천" })).not.toBeInTheDocument();

    expect(screen.getByRole("button", { name: "이 위치를 집으로 저장" })).toBeDisabled();
    fireEvent.click(await screen.findByRole("button", { name: "지도에서 수원 찍기" }));
    fireEvent.click(screen.getByRole("button", { name: "이 위치를 집으로 저장" }));

    await screen.findByRole("region", { name: "추천" });
    expect(String(fetchMock.mock.calls[0][0])).toContain("lat=37.2636");
    first.unmount();

    remount();
    await screen.findByRole("region", { name: "추천" });
    expect(screen.queryByRole("heading", { name: "집 위치를 먼저 저장해 주세요" })).not.toBeInTheDocument();
  });
});

describe("집 위치 바꾸기", () => {
  beforeEach(saveHome);

  it("저장한 위치를 중심으로 지도를 열고, 취소하면 원래 위치로 추천을 계속 보여준다", async () => {
    mockRecommendations(response());
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: "집 위치 바꾸기" }));
    expect(await screen.findByTestId("home-map")).toHaveAttribute("data-center", "37.26,127.03");

    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(screen.queryByTestId("home-map")).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("weekend:home")!)).toEqual({ lat: 37.26, lng: 127.03 });
    expect(region("추천")).toBeInTheDocument();
  });
});

describe("추천", () => {
  beforeEach(saveHome);

  it("행사를 먼저 보여주고 항목마다 이름, 종류, 실내/야외, 거리를 보여준다", async () => {
    mockRecommendations(response());
    await renderLoaded();

    const items = within(screen.getByRole("region", { name: "추천" })).getAllByRole("listitem");
    expect(items[0]).toHaveAccessibleName("겨울 빛 축제");
    expect(items[0]).toHaveTextContent("행사·축제");
    expect(items[0]).toHaveTextContent("12/1–12/13");
    expect(card("점프 키즈카페")).toHaveTextContent("키즈카페");
    expect(card("점프 키즈카페")).toHaveTextContent("실내");
    expect(card("점프 키즈카페")).toHaveTextContent("3.4km");
    expect(card("호수 공원")).toHaveTextContent("야외");
  });

  it("항목마다 시/구/동 위치와 한 줄 설명을 보여준다", async () => {
    mockRecommendations(
      response({
        places: [
          { ...park, area: "수원시 권선구 권선동" },
          { ...kidscafe, area: "의정부시 민락동", summary: "경기도 인허가 키즈카페 · 시설 면적 134㎡" },
        ],
      }),
      { [park.id]: "호숫가를 따라 걷는 산책 공원이다." }
    );
    // next dev renders in StrictMode, which mounts effects twice.
    render(
      <StrictMode>
        <WeekendApp now={THURSDAY} />
      </StrictMode>
    );
    await screen.findByRole("region", { name: "추천" });

    expect(card("호수 공원")).toHaveTextContent("수원시 권선구 권선동");
    expect(await within(card("호수 공원")).findByText("호숫가를 따라 걷는 산책 공원이다.")).toBeInTheDocument();
    expect(card("점프 키즈카페")).toHaveTextContent("의정부시 민락동");
    expect(card("점프 키즈카페")).toHaveTextContent("경기도 인허가 키즈카페 · 시설 면적 134㎡");
  });

  it("행사와 주변 장소의 종류(관광지, 문화시설, 쇼핑, 키즈카페)를 각각 끄고 켤 수 있다", async () => {
    mockRecommendations(response());
    await renderLoaded();
    const recs = region("추천");
    const names = () => within(recs).queryAllByRole("listitem").map((li) => li.getAttribute("aria-label"));
    const toggle = (name: string) => within(recs).getByRole("button", { name: new RegExp(`^${name} \\d+곳$`) });
    for (const name of ["행사", "관광지", "문화시설", "쇼핑", "키즈카페"]) {
      expect(toggle(name)).toHaveAttribute("aria-pressed", "true");
    }

    fireEvent.click(toggle("관광지"));
    expect(toggle("관광지")).toHaveAttribute("aria-pressed", "false");
    expect(names()).toEqual(["겨울 빛 축제", "점프 키즈카페", "어린이 박물관"]);

    fireEvent.click(toggle("행사"));
    fireEvent.click(toggle("키즈카페"));
    expect(names()).toEqual(["어린이 박물관"]);

    fireEvent.click(toggle("관광지"));
    expect(names()).toEqual(["어린이 박물관", "호수 공원", "숲 체험원", "동물원"]);

    for (const name of ["관광지", "문화시설", "쇼핑"]) fireEvent.click(toggle(name));
    expect(names()).toHaveLength(0);
    expect(recs).toHaveTextContent("보고 싶은 종류를 켜면 추천을 볼 수 있습니다");

    fireEvent.click(toggle("쇼핑"));
    expect(recs).toHaveTextContent("켜 둔 종류에 맞는 추천이 없습니다");
  });

  it("종류 버튼마다 지금 추천할 수 있는 장소 수를 보여주고, 다녀온 곳은 세지 않는다", async () => {
    mockRecommendations(response());
    await renderLoaded();
    const recs = region("추천");
    const label = (name: string) =>
      within(recs).getByRole("button", { name: new RegExp(`^${name} `) }).getAttribute("aria-label");

    expect(["행사", "관광지", "문화시설", "쇼핑", "키즈카페"].map(label)).toEqual([
      "행사 1곳",
      "관광지 3곳",
      "문화시설 1곳",
      "쇼핑 0곳",
      "키즈카페 1곳",
    ]);

    fireEvent.click(within(card("호수 공원")).getByRole("button", { name: "다녀옴" }));
    expect(label("관광지")).toBe("관광지 2곳");
  });

  it("불러오는 동안 불러오는 중임을 보여준다", async () => {
    mockRecommendations(new Promise<never>(() => {}));
    render(<WeekendApp now={THURSDAY} />);

    expect(await screen.findByText("추천을 불러오는 중입니다")).toBeInTheDocument();
  });

  it("불러오지 못한 정보가 있으면 무엇인지 알리고 나머지 추천은 그대로 보여준다", async () => {
    mockRecommendations(response({ failedSources: ["키즈카페 정보"] }));
    await renderLoaded();

    expect(screen.getByRole("alert")).toHaveTextContent("키즈카페 정보");
    expect(card("호수 공원")).toBeInTheDocument();
  });

  it("40km 안에 추천할 곳이 없으면 빈 상태 안내를 보여준다", async () => {
    mockRecommendations(response({ places: [] }));
    render(<WeekendApp now={THURSDAY} />);

    expect(await screen.findByText("40km 안에 추천할 곳이 없습니다")).toBeInTheDocument();
  });

  it("토요일과 일요일 각각의 날씨 요약을 보여주고, 예보가 없는 날은 없다고 알린다", async () => {
    mockRecommendations(response());
    await renderLoaded();

    const weather = screen.getByRole("region", { name: "이번 주말 날씨" });
    expect(within(weather).getByText(/토요일/).closest("li")).toHaveTextContent("비 · 최저 -3° / 최고 5°");
    expect(within(weather).getByText(/일요일/).closest("li")).toHaveTextContent("예보가 아직 없습니다");
  });

  it("날씨를 아이콘으로 보여준다: 비·눈이 있으면 그 아이콘, 없으면 맑음·구름많음·흐림 아이콘", async () => {
    const clearSunday: DayWeather = { date: "20261213", available: true, precip: null, sky: "clear", minTemp: -1, maxTemp: 7 };
    mockRecommendations(response({ weather: [rainySaturday, clearSunday] }));
    await renderLoaded();

    const weather = screen.getByRole("region", { name: "이번 주말 날씨" });
    const day = (label: RegExp) => within(weather).getByText(label).closest("li") as HTMLElement;
    expect(within(day(/토요일/)).getByRole("img", { name: "비" })).toBeInTheDocument();
    expect(within(day(/일요일/)).getByRole("img", { name: "맑음" })).toBeInTheDocument();
    expect(day(/일요일/)).toHaveTextContent("맑음 · 최저 -1° / 최고 7°");
  });

  it("예보가 없는 날은 예보 없음 아이콘을 보여준다", async () => {
    mockRecommendations(response());
    await renderLoaded();

    const weather = screen.getByRole("region", { name: "이번 주말 날씨" });
    expect(within(within(weather).getByText(/일요일/).closest("li") as HTMLElement).getByRole("img", { name: "예보 없음" })).toBeInTheDocument();
  });
});

describe("후보", () => {
  beforeEach(saveHome);

  it("후보는 3곳까지 고를 수 있고, 뺄 수 있으며, 다시 열어도 유지된다", async () => {
    mockRecommendations(response());
    const first = await renderLoaded();

    for (const name of ["호수 공원", "숲 체험원", "동물원"]) {
      fireEvent.click(within(card(name)).getByRole("button", { name: "후보에 담기" }));
    }

    const candidates = screen.getByRole("region", { name: "후보" });
    expect(within(candidates).getAllByRole("listitem")).toHaveLength(3);
    expect(within(card("어린이 박물관")).getByRole("button", { name: "후보에 담기" })).toBeDisabled();
    expect(screen.getByText("후보는 3곳까지 고를 수 있습니다")).toBeInTheDocument();

    fireEvent.click(within(candidates).getByRole("button", { name: "동물원 후보에서 빼기" }));
    expect(within(candidates).getAllByRole("listitem")).toHaveLength(2);
    expect(within(card("어린이 박물관")).getByRole("button", { name: "후보에 담기" })).toBeEnabled();
    first.unmount();

    remount();
    const again = await screen.findByRole("region", { name: "후보" });
    expect(within(again).getAllByRole("listitem").map((li) => li.getAttribute("aria-label"))).toEqual([
      "호수 공원",
      "숲 체험원",
    ]);
  });
});

describe("외출하는 날", () => {
  beforeEach(saveHome);

  function pick(names: string[]) {
    localStorage.setItem(
      "weekend:candidates",
      JSON.stringify([festival, kidscafe, museum, park, forest, zoo].filter((p) => names.includes(p.name)))
    );
  }

  it("후보마다 오늘 날씨가 맞는지 보여준다: 실내는 항상 맞고, 야외는 맞지 않는 이유를 보여준다", async () => {
    mockRecommendations(response());
    pick(["호수 공원", "어린이 박물관"]);
    await renderLoaded(SATURDAY);

    const today = screen.getByRole("region", { name: "오늘 정하기" });
    expect(within(today).getByRole("listitem", { name: "어린이 박물관" })).toHaveTextContent("날씨 맞음");
    expect(within(today).getByRole("listitem", { name: "호수 공원" })).toHaveTextContent("날씨가 맞지 않음 · 비");
    expect(within(today).queryByRole("button", { name: "날씨에 맞는 추천 더 받기" })).not.toBeInTheDocument();
  });

  it("후보가 모두 날씨와 맞지 않으면 후보와 다녀온 곳을 뺀 날씨에 맞는 추천을 더 받아 오늘 갈 곳으로 정할 수 있다", async () => {
    mockRecommendations(response());
    pick(["호수 공원", "숲 체험원"]);
    localStorage.setItem("weekend:visited", JSON.stringify([kidscafe.id]));
    await renderLoaded(SATURDAY);

    fireEvent.click(screen.getByRole("button", { name: "날씨에 맞는 추천 더 받기" }));

    const more = screen.getByRole("region", { name: "날씨에 맞는 추천" });
    expect(within(more).getAllByRole("listitem").map((li) => li.getAttribute("aria-label"))).toEqual([
      "어린이 박물관",
    ]);

    fireEvent.click(within(more).getByRole("button", { name: "오늘 갈 곳으로 정하기" }));
    expect(screen.getByRole("region", { name: "오늘 갈 곳" })).toHaveTextContent("어린이 박물관");
  });

  it("후보 중 하나를 오늘 갈 곳으로 정하면 따로 구분해서 보여준다", async () => {
    mockRecommendations(response());
    pick(["어린이 박물관", "호수 공원"]);
    await renderLoaded(SATURDAY);

    const today = screen.getByRole("region", { name: "오늘 정하기" });
    fireEvent.click(
      within(within(today).getByRole("listitem", { name: "어린이 박물관" })).getByRole("button", {
        name: "오늘 갈 곳으로 정하기",
      })
    );

    expect(screen.getByRole("region", { name: "오늘 갈 곳" })).toHaveTextContent("어린이 박물관");
  });

  it("오늘 예보를 불러오지 못하면 야외 후보를 날씨가 맞는다고 하지 않고 날씨 정보가 없다고 보여준다", async () => {
    mockRecommendations(
      response({ weather: [{ ...noSunday, date: "20261212" }, noSunday], failedSources: ["날씨"] })
    );
    pick(["호수 공원", "어린이 박물관"]);
    await renderLoaded(SATURDAY);

    const today = screen.getByRole("region", { name: "오늘 정하기" });
    expect(within(today).getByRole("listitem", { name: "호수 공원" })).toHaveTextContent("날씨 정보 없음");
    expect(within(today).getByRole("listitem", { name: "호수 공원" })).not.toHaveTextContent("날씨 맞음");
    expect(within(today).getByRole("listitem", { name: "어린이 박물관" })).toHaveTextContent("날씨 맞음");
  });

  it("평일에는 오늘 정하기를 보여주지 않는다", async () => {
    mockRecommendations(response());
    pick(["호수 공원"]);
    await renderLoaded(THURSDAY);

    expect(screen.queryByRole("region", { name: "오늘 정하기" })).not.toBeInTheDocument();
  });
});

describe("다녀온 곳", () => {
  beforeEach(saveHome);

  it("다녀옴을 체크하면 추천과 후보에서 바로 사라지고 다시 열어도 추천되지 않는다", async () => {
    mockRecommendations(response());
    const first = await renderLoaded();
    fireEvent.click(within(card("호수 공원")).getByRole("button", { name: "후보에 담기" }));

    fireEvent.click(within(card("호수 공원")).getByRole("button", { name: "다녀옴" }));

    expect(within(region("추천")).queryByRole("listitem", { name: "호수 공원" })).not.toBeInTheDocument();
    expect(within(region("후보")).queryByRole("listitem", { name: "호수 공원" })).not.toBeInTheDocument();
    first.unmount();

    remount();
    await screen.findByRole("region", { name: "추천" });
    expect(within(region("추천")).queryByRole("listitem", { name: "호수 공원" })).not.toBeInTheDocument();
  });

  it("다녀온 곳을 목록으로 보여주고, 다녀옴을 취소하면 다시 추천되며 다시 열어도 유지된다", async () => {
    mockRecommendations(response());
    const first = await renderLoaded();
    expect(screen.queryByRole("region", { name: "다녀온 곳" })).not.toBeInTheDocument();

    fireEvent.click(within(card("호수 공원")).getByRole("button", { name: "다녀옴" }));
    fireEvent.click(within(card("동물원")).getByRole("button", { name: "다녀옴" }));

    const visited = region("다녀온 곳");
    expect(within(visited).getAllByRole("listitem").map((li) => li.getAttribute("aria-label"))).toEqual(["호수 공원", "동물원"]);

    fireEvent.click(within(visited).getByRole("button", { name: "호수 공원 다녀옴 취소" }));

    expect(within(region("추천")).getByRole("listitem", { name: "호수 공원" })).toBeInTheDocument();
    expect(within(region("다녀온 곳")).queryByRole("listitem", { name: "호수 공원" })).not.toBeInTheDocument();
    first.unmount();

    remount();
    await screen.findByRole("region", { name: "추천" });
    expect(within(region("추천")).getByRole("listitem", { name: "호수 공원" })).toBeInTheDocument();
    expect(within(region("다녀온 곳")).getByRole("listitem", { name: "동물원" })).toBeInTheDocument();
  });

  it("예전 형식(장소 id만)으로 저장된 다녀온 곳도 이름을 찾아 보여주고 취소할 수 있다", async () => {
    mockRecommendations(response());
    localStorage.setItem("weekend:visited", JSON.stringify(["tour:1"]));
    await renderLoaded();

    const visited = region("다녀온 곳");
    expect(within(visited).getByRole("listitem", { name: "호수 공원" })).toBeInTheDocument();
    fireEvent.click(within(visited).getByRole("button", { name: "호수 공원 다녀옴 취소" }));

    expect(within(region("추천")).getByRole("listitem", { name: "호수 공원" })).toBeInTheDocument();
  });

  it("오늘 갈 곳에서 다녀옴을 체크하면 오늘 갈 곳과 후보에서 사라진다", async () => {
    mockRecommendations(response());
    localStorage.setItem("weekend:candidates", JSON.stringify([museum]));
    localStorage.setItem("weekend:today", JSON.stringify({ date: "20261212", place: museum }));
    await renderLoaded(SATURDAY);

    const today = screen.getByRole("region", { name: "오늘 갈 곳" });
    fireEvent.click(within(today).getByRole("button", { name: "다녀옴" }));

    await waitFor(() => expect(screen.queryByRole("region", { name: "오늘 갈 곳" })).not.toBeInTheDocument());
    expect(within(region("오늘 정하기")).queryByRole("listitem", { name: "어린이 박물관" })).not.toBeInTheDocument();
    expect(within(region("추천")).queryByRole("listitem", { name: "어린이 박물관" })).not.toBeInTheDocument();
  });
});
