export type PlaceKind = "tour" | "culture" | "event" | "shopping" | "kidscafe";

export type Place = {
  id: string;
  name: string;
  kind: PlaceKind;
  indoor: boolean;
  distanceKm: number;
  address?: string;
  eventStart?: string;
  eventEnd?: string;
};

export type DayWeather = {
  date: string;
  available: boolean;
  precip: "rain" | "snow" | null;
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
