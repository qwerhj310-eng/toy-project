import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/place-summaries/route";

function detail(contentid: string, overview: string) {
  return {
    response: {
      header: { resultCode: "0000" },
      body: { items: { item: [{ contentid, overview }] } },
    },
  };
}

function mockDetails(handler: (contentId: string) => unknown) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (!url.pathname.endsWith("/detailCommon2")) throw new Error(`unexpected ${url.pathname}`);
    const body = handler(url.searchParams.get("contentId") ?? "");
    return new Response(JSON.stringify(body), { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function call(ids: string) {
  const res = await GET(new Request(`http://localhost/api/place-summaries?ids=${encodeURIComponent(ids)}`));
  return { status: res.status, text: await res.clone().text(), body: (await res.json()) as { summaries: Record<string, string> } };
}

beforeEach(() => {
  process.env.DATA_GO_KR_SERVICE_KEY = "SECRET-DATA-KEY";
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("장소 한 줄 설명 API", () => {
  it("TourAPI 소개글에서 120자 안에 들어가는 문장까지를 설명으로 주고, HTML 태그는 지운다", async () => {
    mockDetails((id) =>
      id === "1"
        ? detail("1", "수원올림픽공원은 1987년에 조성된 공원이다.<br>공원에는 체육시설이 있다.")
        : detail("2", "나혜석 거리는 문화 거리다. 분수대가 있다. " + "가".repeat(100) + "다.")
    );

    const { body } = await call("tour:1,tour:2");

    expect(body.summaries).toEqual({
      "tour:1": "수원올림픽공원은 1987년에 조성된 공원이다. 공원에는 체육시설이 있다.",
      "tour:2": "나혜석 거리는 문화 거리다. 분수대가 있다.",
    });
  });

  it("첫 문장이 120자를 넘으면 120자에서 자르고 말줄임표를 붙인다", async () => {
    const long = "가".repeat(150) + "다. 다음 문장.";
    mockDetails(() => detail("1", long));

    const { body } = await call("tour:1");

    expect(body.summaries["tour:1"]).toBe("가".repeat(120) + "…");
  });

  it("TourAPI가 아닌 항목은 조회하지 않고, 조회에 실패한 항목은 빼고 나머지를 준다", async () => {
    const fetchMock = mockDetails((id) => {
      if (id === "2") throw new Error("boom");
      return detail(id, "좋은 곳이다.");
    });

    const { status, body, text } = await call("tour:1,tour:2,kidscafe:x");

    expect(status).toBe(200);
    expect(body.summaries).toEqual({ "tour:1": "좋은 곳이다." });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(text).not.toContain("SECRET-DATA-KEY");
  });
});
