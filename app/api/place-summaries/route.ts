import { fetchTourSummary } from "@/lib/weekend/sources";

const MAX_IDS = 30;

/** GET /api/place-summaries?ids=tour:1,tour:2 → { summaries: { "tour:1": "…" } } */
export async function GET(request: Request) {
  const ids = (new URL(request.url).searchParams.get("ids") ?? "")
    .split(",")
    .filter((id) => /^tour:\d+$/.test(id))
    .slice(0, MAX_IDS);

  const results = await Promise.allSettled(ids.map((id) => fetchTourSummary(id.slice("tour:".length))));

  const summaries: Record<string, string> = {};
  results.forEach((result, i) => {
    if (result.status === "fulfilled" && result.value) summaries[ids[i]] = result.value;
  });
  return Response.json({ summaries });
}
