import type { DayWeather, Place } from "@/lib/weekend/types";

export type ForecastItem = { fcstDate: string; fcstTime: string; category: string; fcstValue: string };

export type WeatherMismatch = "비" | "눈" | "폭염" | "한파";

// The hours a 34-month-old is likely to be outside on an outing.
const OUTING_START = 1000;
const OUTING_END = 1700;
const RAIN_PROBABILITY = 60;
const HEAT_MAX = 33;
const COLD_MAX = 0;

// PTY: 1 비, 2 비/눈, 3 눈, 4 소나기
const SNOW_PTY = new Set(["2", "3"]);

export function summarizeDay(items: ForecastItem[], date: string): DayWeather {
  const day = items.filter((i) => i.fcstDate === date);
  const window = day.filter((i) => {
    const t = Number(i.fcstTime);
    return t >= OUTING_START && t <= OUTING_END;
  });
  // Without the outing hours, precipitation cannot be judged.
  if (window.length === 0) {
    return { date, available: false, precip: null, minTemp: null, maxTemp: null };
  }

  const values = (category: string) =>
    day.filter((i) => i.category === category).map((i) => Number(i.fcstValue)).filter(Number.isFinite);
  const hourly = values("TMP");
  const tmn = values("TMN");
  const tmx = values("TMX");
  const minTemp = tmn[0] ?? (hourly.length ? Math.min(...hourly) : null);
  const maxTemp = tmx[0] ?? (hourly.length ? Math.max(...hourly) : null);

  let precip: DayWeather["precip"] = null;
  for (const time of new Set(window.map((i) => i.fcstTime))) {
    const at = (category: string) => window.find((i) => i.fcstTime === time && i.category === category)?.fcstValue;
    const pty = at("PTY") ?? "0";
    const pop = Number(at("POP") ?? 0);
    if (pty !== "0" || pop >= RAIN_PROBABILITY) {
      const temp = Number(at("TMP") ?? NaN);
      const snow = SNOW_PTY.has(pty) || (pty === "0" && temp <= 0);
      precip = snow ? "snow" : (precip ?? "rain");
    }
  }

  return { date, available: true, precip, minTemp, maxTemp };
}

/** Why an outdoor place does not suit the day's weather. Indoor places always suit. */
export function weatherMismatch(place: Pick<Place, "indoor">, day: DayWeather | undefined): WeatherMismatch[] {
  if (place.indoor || !day?.available) return [];
  const reasons: WeatherMismatch[] = [];
  if (day.precip === "rain") reasons.push("비");
  if (day.precip === "snow") reasons.push("눈");
  if (day.maxTemp !== null && day.maxTemp >= HEAT_MAX) reasons.push("폭염");
  if (day.maxTemp !== null && day.maxTemp <= COLD_MAX) reasons.push("한파");
  return reasons;
}
