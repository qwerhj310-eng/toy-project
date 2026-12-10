export type PlaceKind = "tour" | "culture" | "event" | "shopping" | "kidscafe";

export type Place = {
  id: string;
  name: string;
  kind: PlaceKind;
  indoor: boolean;
  distanceKm: number;
  address?: string;
  /** 시/구/동 such as "수원시 권선구 권선동". */
  area?: string;
  /** One-line description when the list data already has one (kids cafes). */
  summary?: string;
  eventStart?: string;
  eventEnd?: string;
};

export type DayWeather = {
  date: string;
  available: boolean;
  precip: "rain" | "snow" | null;
  /** Sky during the outing hours; null when the forecast has no SKY values. */
  sky: "clear" | "partly" | "overcast" | null;
  minTemp: number | null;
  maxTemp: number | null;
};

export type RecommendationsResponse = {
  saturday: string;
  sunday: string;
  places: Place[];
  weather: DayWeather[];
  failedSources: string[];
};

export type Home = { lat: number; lng: number };
