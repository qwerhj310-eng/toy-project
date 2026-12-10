"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

import type { Place } from "@/lib/weekend/types";

type Ctx = { summaries: Record<string, string>; request: (id: string) => void };

const SummariesContext = createContext<Ctx | null>(null);

const BATCH_SIZE = 30;

/** Loads one-line descriptions for the places currently on screen, in batches. */
export function PlaceSummariesProvider({ children }: { children: React.ReactNode }) {
  const [summaries, setSummaries] = useState<Record<string, string>>({});
  const requested = useRef(new Set<string>());
  const pending = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    timer.current = null;
    const ids = [...pending.current];
    pending.current.clear();
    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
      const batch = ids.slice(i, i + BATCH_SIZE);
      fetch(`/api/place-summaries?ids=${encodeURIComponent(batch.join(","))}`)
        .then((res) => (res.ok ? res.json() : { summaries: {} }))
        .then((data: { summaries?: Record<string, string> }) => {
          if (data.summaries) setSummaries((prev) => ({ ...prev, ...data.summaries }));
        })
        // A missing description is not worth an error state; the item still shows.
        .catch(() => {});
    }
  }, []);

  const request = useCallback(
    (id: string) => {
      if (requested.current.has(id)) return;
      requested.current.add(id);
      pending.current.add(id);
      timer.current ??= setTimeout(flush, 0);
    },
    [flush]
  );

  return <SummariesContext.Provider value={{ summaries, request }}>{children}</SummariesContext.Provider>;
}

export function usePlaceSummary(place: Place) {
  const ctx = useContext(SummariesContext);
  const needsFetch = !place.summary && place.id.startsWith("tour:");
  const request = ctx?.request;

  useEffect(() => {
    if (needsFetch && request) request(place.id);
  }, [needsFetch, request, place.id]);

  return place.summary ?? ctx?.summaries[place.id];
}
