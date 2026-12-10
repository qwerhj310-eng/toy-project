"use client";

import {
  CloudIcon,
  CloudMidRainIcon,
  CloudMidSnowIcon,
  HelpCircleIcon,
  Sun01Icon,
  SunCloud02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useMemo, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Toggle } from "@/components/ui/toggle";
import { HomeSetup } from "@/components/weekend/home-setup";
import { PlaceItem } from "@/components/weekend/place-item";
import { PlaceSummariesProvider } from "@/components/weekend/place-summaries";
import { outingDay } from "@/lib/weekend/dates";
import { STORAGE_KEYS, useStoredState } from "@/lib/weekend/storage";
import type { DayWeather, Home, Place, PlaceKind, RecommendationsResponse } from "@/lib/weekend/types";
import { weatherMismatch } from "@/lib/weekend/weather";

const MAX_CANDIDATES = 3;
const PAGE_SIZE = 20;
const KIND_FILTERS: { kind: PlaceKind; label: string }[] = [
  { kind: "event", label: "행사" },
  { kind: "tour", label: "관광지" },
  { kind: "culture", label: "문화시설" },
  { kind: "shopping", label: "쇼핑" },
  { kind: "kidscafe", label: "키즈카페" },
];

type TodayPick = { date: string; place: Place };
// Older saves kept only the id; newer ones keep the place so the list can show it.
type VisitedEntry = string | Place;
const visitedId = (entry: VisitedEntry) => (typeof entry === "string" ? entry : entry.id);
type Load =
  | { state: "loading" }
  | { state: "error" }
  | { state: "ready"; data: RecommendationsResponse };

// Rain or snow decides the outing, so it wins over the sky.
function weatherLook(day: DayWeather) {
  if (!day.available) return { icon: HelpCircleIcon, label: "예보 없음" };
  if (day.precip === "rain") return { icon: CloudMidRainIcon, label: "비" };
  if (day.precip === "snow") return { icon: CloudMidSnowIcon, label: "눈" };
  if (day.sky === "clear") return { icon: Sun01Icon, label: "맑음" };
  if (day.sky === "partly") return { icon: SunCloud02Icon, label: "구름많음" };
  if (day.sky === "overcast") return { icon: CloudIcon, label: "흐림" };
  return { icon: HelpCircleIcon, label: "비·눈 소식 없음" };
}

function weatherLine(day: DayWeather) {
  if (!day.available) return "예보가 아직 없습니다";
  return `${weatherLook(day).label} · 최저 ${day.minTemp ?? "-"}° / 최고 ${day.maxTemp ?? "-"}°`;
}

function WeatherDay({ label, day }: { label: string; day: DayWeather }) {
  const look = weatherLook(day);
  return (
    <li className="flex items-center justify-between gap-4">
      <span className="font-medium">{label}</span>
      <span className="flex items-center gap-2">
        <span role="img" aria-label={look.label} className="text-primary">
          <HugeiconsIcon icon={look.icon} size={28} strokeWidth={1.8} aria-hidden="true" />
        </span>
        {weatherLine(day)}
      </span>
    </li>
  );
}

function dayLabel(ymd: string, weekday: string) {
  return `${weekday} ${Number(ymd.slice(4, 6))}/${Number(ymd.slice(6, 8))}`;
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  const id = `section-${title.replaceAll(" ", "-")}`;
  return (
    <section aria-labelledby={id}>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id={id}>{title}</h2>
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </section>
  );
}

export function WeekendApp({ now: nowProp }: { now?: Date }) {
  const [now] = useState(() => nowProp ?? new Date());
  const [home, setHome, homeLoaded] = useStoredState<Home | null>(STORAGE_KEYS.home, null);
  const [candidates, setCandidates] = useStoredState<Place[]>(STORAGE_KEYS.candidates, []);
  const [visited, setVisited] = useStoredState<VisitedEntry[]>(STORAGE_KEYS.visited, []);
  const [todayPick, setTodayPick] = useStoredState<TodayPick | null>(STORAGE_KEYS.today, null);
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [showMore, setShowMore] = useState(false);
  const [editingHome, setEditingHome] = useState(false);
  const [hiddenKinds, setHiddenKinds] = useState<ReadonlySet<PlaceKind>>(() => new Set());

  const today = outingDay(now);

  useEffect(() => {
    if (!home) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoad({ state: "loading" });
    fetch(`/api/recommendations?lat=${home.lat}&lng=${home.lng}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        return (await res.json()) as RecommendationsResponse;
      })
      .then((data) => !cancelled && setLoad({ state: "ready", data }))
      .catch(() => !cancelled && setLoad({ state: "error" }));
    return () => {
      cancelled = true;
    };
  }, [home, reloadKey]);

  const visitedIds = useMemo(() => new Set(visited.map(visitedId)), [visited]);
  const activeCandidates = candidates.filter((p) => !visitedIds.has(p.id));
  const chosen = todayPick && todayPick.date === today && !visitedIds.has(todayPick.place.id) ? todayPick.place : null;
  const candidateIds = new Set(activeCandidates.map((p) => p.id));

  const data = load.state === "ready" ? load.data : null;
  const todayWeather = data?.weather.find((d) => d.date === today);
  const recommendations = (data?.places ?? []).filter(
    (p) => !visitedIds.has(p.id) && !candidateIds.has(p.id) && p.id !== chosen?.id
  );
  const shownRecommendations = recommendations.filter((p) => !hiddenKinds.has(p.kind));
  const allHidden = hiddenKinds.size === KIND_FILTERS.length;
  const visitedPlaces = visited.map((entry) =>
    typeof entry === "string" ? (data?.places.find((p) => p.id === entry) ?? null) : entry
  );
  const full = activeCandidates.length >= MAX_CANDIDATES;
  const allMismatch =
    activeCandidates.length > 0 && activeCandidates.every((p) => weatherMismatch(p, todayWeather).length > 0);
  const weatherFit = recommendations.filter((p) => weatherMismatch(p, todayWeather).length === 0);

  function addCandidate(place: Place) {
    setCandidates((prev) => (prev.length >= MAX_CANDIDATES || prev.some((p) => p.id === place.id) ? prev : [...prev, place]));
  }
  function removeCandidate(place: Place) {
    setCandidates((prev) => prev.filter((p) => p.id !== place.id));
  }
  function markVisited(place: Place) {
    setVisited((prev) => (prev.some((e) => visitedId(e) === place.id) ? prev : [...prev, place]));
    setCandidates((prev) => prev.filter((p) => p.id !== place.id));
    if (todayPick?.place.id === place.id) setTodayPick(null);
  }
  function toggleKind(kind: PlaceKind) {
    setHiddenKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });
  }
  function unmarkVisited(id: string) {
    setVisited((prev) => prev.filter((e) => visitedId(e) !== id));
  }
  function chooseToday(place: Place) {
    if (!today) return;
    setTodayPick({ date: today, place });
  }

  const visitedButton = (place: Place) => (
    <Button variant="ghost" size="sm" onClick={() => markVisited(place)}>
      다녀옴
    </Button>
  );

  if (!homeLoaded) return null;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">주말 어디가</h1>
          <p className="text-sm text-muted-foreground">이번 주말, 아직 안 가 본 곳으로</p>
        </div>
        {home && !editingHome && (
          <Button variant="outline" size="sm" onClick={() => setEditingHome(true)}>
            집 위치 바꾸기
          </Button>
        )}
      </header>

      {(!home || editingHome) && (
        <HomeSetup
          initial={home}
          onSave={(next) => {
            setHome(next);
            setEditingHome(false);
          }}
          onCancel={home ? () => setEditingHome(false) : undefined}
        />
      )}

      {home && load.state === "loading" && (
        <div className="flex flex-col gap-3" aria-busy="true">
          <p className="text-sm text-muted-foreground">추천을 불러오는 중입니다</p>
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      )}

      {home && load.state === "error" && (
        <Alert variant="destructive">
          <AlertTitle>추천을 불러오지 못했습니다</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            잠시 후 다시 시도해 주세요.
            <Button size="sm" variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
              다시 불러오기
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {data && (
        <PlaceSummariesProvider>
          {data.failedSources.length > 0 && (
            <Alert role="alert">
              <AlertTitle>일부 정보를 불러오지 못했습니다</AlertTitle>
              <AlertDescription>다음 정보 없이 추천합니다: {data.failedSources.join(", ")}</AlertDescription>
            </Alert>
          )}

          <Section title="이번 주말 날씨" description="집 위치 기준 10–17시 예보입니다.">
            <ul className="flex flex-col gap-2 text-sm">
              <WeatherDay label={dayLabel(data.saturday, "토요일")} day={data.weather[0]} />
              <WeatherDay label={dayLabel(data.sunday, "일요일")} day={data.weather[1]} />
            </ul>
          </Section>

          {chosen && (
            <section aria-label="오늘 갈 곳">
              <Card className="ring-2 ring-primary">
                <CardHeader>
                  <CardDescription>오늘 갈 곳</CardDescription>
                </CardHeader>
                <CardContent>
                  <ul>
                    <PlaceItem place={chosen} actions={visitedButton(chosen)} />
                  </ul>
                </CardContent>
              </Card>
            </section>
          )}

          {today ? (
            <Section title="오늘 정하기" description="후보마다 오늘 날씨가 맞는지 보고 하나를 정하세요.">
              {activeCandidates.length === 0 ? (
                <p className="text-sm text-muted-foreground">골라 둔 후보가 없습니다. 아래 추천에서 후보를 담아 주세요.</p>
              ) : (
                <ul>
                  {activeCandidates.map((place) => {
                    const reasons = weatherMismatch(place, todayWeather);
                    return (
                      <PlaceItem
                        key={place.id}
                        place={place}
                        status={
                          !place.indoor && !todayWeather?.available ? (
                            <Badge variant="outline">날씨 정보 없음</Badge>
                          ) : reasons.length ? (
                            <Badge variant="destructive">날씨가 맞지 않음 · {reasons.join(", ")}</Badge>
                          ) : (
                            <Badge>날씨 맞음</Badge>
                          )
                        }
                        actions={
                          <>
                            <Button size="sm" onClick={() => chooseToday(place)} disabled={chosen?.id === place.id}>
                              오늘 갈 곳으로 정하기
                            </Button>
                            <Button variant="outline" size="sm" aria-label={`${place.name} 후보에서 빼기`} onClick={() => removeCandidate(place)}>
                              빼기
                            </Button>
                            {visitedButton(place)}
                          </>
                        }
                      />
                    );
                  })}
                </ul>
              )}
              {allMismatch && (
                <Button className="mt-4" variant="secondary" onClick={() => setShowMore(true)}>
                  날씨에 맞는 추천 더 받기
                </Button>
              )}
            </Section>
          ) : (
            <Section title="후보" description={`외출하는 날 아침에 이 중 하나를 정합니다. (${activeCandidates.length}/${MAX_CANDIDATES})`}>
              {activeCandidates.length === 0 ? (
                <p className="text-sm text-muted-foreground">아직 고른 후보가 없습니다.</p>
              ) : (
                <ul>
                  {activeCandidates.map((place) => (
                    <PlaceItem
                      key={place.id}
                      place={place}
                      actions={
                        <>
                          <Button variant="outline" size="sm" aria-label={`${place.name} 후보에서 빼기`} onClick={() => removeCandidate(place)}>
                            빼기
                          </Button>
                          {visitedButton(place)}
                        </>
                      }
                    />
                  ))}
                </ul>
              )}
            </Section>
          )}

          {today && showMore && allMismatch && (
            <Section title="날씨에 맞는 추천" description="오늘 날씨에 맞는 곳입니다.">
              {weatherFit.length === 0 ? (
                <p className="text-sm text-muted-foreground">오늘 날씨에 맞는 다른 장소가 없습니다.</p>
              ) : (
                <ul>
                  {weatherFit.slice(0, 10).map((place) => (
                    <PlaceItem
                      key={place.id}
                      place={place}
                      actions={
                        <Button size="sm" onClick={() => chooseToday(place)}>
                          오늘 갈 곳으로 정하기
                        </Button>
                      }
                    />
                  ))}
                </ul>
              )}
            </Section>
          )}

          <Section title="추천" description="이번 주말 행사를 먼저, 나머지는 가까운 순으로 보여줍니다.">
            <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="추천 종류">
              {KIND_FILTERS.map(({ kind, label }) => {
                const count = recommendations.filter((p) => p.kind === kind).length;
                return (
                  <Toggle
                    key={kind}
                    variant="chip"
                    size="sm"
                    pressed={!hiddenKinds.has(kind)}
                    onPressedChange={() => toggleKind(kind)}
                    aria-label={`${label} ${count}곳`}
                    className="px-3"
                  >
                    {label}
                    <span className="tabular-nums opacity-80">{count}</span>
                  </Toggle>
                );
              })}
            </div>
            {full && <p className="mb-2 text-sm text-muted-foreground">후보는 {MAX_CANDIDATES}곳까지 고를 수 있습니다</p>}
            {allHidden ? (
              <p className="text-sm text-muted-foreground">보고 싶은 종류를 켜면 추천을 볼 수 있습니다</p>
            ) : shownRecommendations.length === 0 && recommendations.length > 0 ? (
              <p className="text-sm text-muted-foreground">켜 둔 종류에 맞는 추천이 없습니다. 다른 종류를 켜 보세요.</p>
            ) : shownRecommendations.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>40km 안에 추천할 곳이 없습니다</EmptyTitle>
                  <EmptyDescription>집 위치를 확인하거나, 다녀온 곳이 많다면 다음 주말에 새 행사를 기다려 주세요.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <>
                <ul>
                  {shownRecommendations.slice(0, shown).map((place) => (
                    <PlaceItem
                      key={place.id}
                      place={place}
                      actions={
                        <>
                          <Button size="sm" onClick={() => addCandidate(place)} disabled={full}>
                            후보에 담기
                          </Button>
                          {visitedButton(place)}
                        </>
                      }
                    />
                  ))}
                </ul>
                {shownRecommendations.length > shown && (
                  <Button className="mt-4 w-full" variant="outline" onClick={() => setShown((n) => n + PAGE_SIZE)}>
                    더 보기 ({shownRecommendations.length - shown}곳 남음)
                  </Button>
                )}
              </>
            )}
          </Section>

          {visited.length > 0 && (
            <Section title="다녀온 곳" description="다녀온 곳은 추천에서 빠집니다. 취소하면 다시 추천합니다.">
              <ul>
                {visited.map((entry, i) => {
                  const id = visitedId(entry);
                  const place = visitedPlaces[i];
                  const name = place?.name ?? "이름을 알 수 없는 장소";
                  const cancel = (
                    <Button variant="outline" size="sm" aria-label={`${name} 다녀옴 취소`} onClick={() => unmarkVisited(id)}>
                      다녀옴 취소
                    </Button>
                  );
                  return place ? (
                    <PlaceItem key={id} place={place} actions={cancel} />
                  ) : (
                    <li key={id} aria-label={name} className="flex items-center justify-between gap-2 border-b py-3 text-sm last:border-b-0">
                      {name}
                      {cancel}
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}
        </PlaceSummariesProvider>
      )}
    </main>
  );
}
