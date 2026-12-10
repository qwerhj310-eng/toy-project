import { thisWeekend } from "@/lib/weekend/dates";
import { fetchForecast, fetchKidscafes, fetchTourPlaces, fetchWeekendEvents } from "@/lib/weekend/sources";
import type { Place, RecommendationsResponse } from "@/lib/weekend/types";
import { summarizeDay } from "@/lib/weekend/weather";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  if (!params.get("lat") || !params.get("lng") || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return Response.json({ error: "lat and lng are required" }, { status: 400 });
  }
  const home = { lat, lng };
  const now = new Date();
  const { saturday, sunday } = thisWeekend(now);

  const [tour, events, kidscafes, forecast] = await Promise.allSettled([
    fetchTourPlaces(home),
    fetchWeekendEvents(home, saturday, sunday),
    fetchKidscafes(home),
    fetchForecast(home, now),
  ]);

  const failedSources: string[] = [];
  const settled = <T,>(result: PromiseSettledResult<T>, label: string, fallback: T) => {
    if (result.status === "fulfilled") return result.value;
    console.error(`[recommendations] ${label}:`, result.reason instanceof Error ? result.reason.message : "failed");
    failedSources.push(label);
    return fallback;
  };

  const eventPlaces = settled(events, "행사 정보", [] as Place[]).sort((a, b) => a.distanceKm - b.distanceKm);
  const eventIds = new Set(eventPlaces.map((p) => p.id));
  const others = [...settled(tour, "관광 정보", [] as Place[]), ...settled(kidscafes, "키즈카페 정보", [] as Place[])]
    .filter((p) => !eventIds.has(p.id))
    .sort((a, b) => a.distanceKm - b.distanceKm);
  const items = settled(forecast, "날씨", []);

  const body: RecommendationsResponse = {
    saturday,
    sunday,
    places: [...eventPlaces, ...others],
    weather: [summarizeDay(items, saturday), summarizeDay(items, sunday)],
    failedSources,
  };
  return Response.json(body);
}
