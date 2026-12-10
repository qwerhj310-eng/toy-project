"use client";

import { useCallback, useEffect, useState } from "react";

export const STORAGE_KEYS = {
  home: "weekend:home",
  candidates: "weekend:candidates",
  today: "weekend:today",
  visited: "weekend:visited",
} as const;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/** State persisted in this browser's localStorage. `loaded` is false until the first read after mount. */
export function useStoredState<T>(key: string, fallback: T) {
  const [state, setState] = useState<{ value: T; loaded: boolean }>({ value: fallback, loaded: false });

  useEffect(() => {
    // Read after mount so the server render and the first client render match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ value: read(key, fallback), loaded: true });
    // fallback is a constant default; re-reading only depends on the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      setState((prev) => {
        const value = typeof next === "function" ? (next as (p: T) => T)(prev.value) : next;
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(value));
        return { value, loaded: true };
      });
    },
    [key]
  );

  return [state.value, update, state.loaded] as const;
}
