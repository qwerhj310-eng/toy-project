"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";

import { createClient } from "@/lib/supabase/client";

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

type Remote = { supabase: SupabaseClient; userId: string };

/** The account table stores keys without the localStorage prefix. */
const remoteKey = (key: string) => key.replace(/^weekend:/, "");

function supabaseConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

/** The signed-in user's Supabase client, or null for guests (and when Supabase is not configured). */
async function getRemote(): Promise<Remote | null> {
  try {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    return data.session ? { supabase, userId: data.session.user.id } : null;
  } catch {
    return null;
  }
}

/**
 * State persisted in this browser's localStorage. Signed-in users also save it to their account,
 * and the account copy wins on load. `loaded` is false until the first read after mount.
 */
export function useStoredState<T>(key: string, fallback: T) {
  const [state, setState] = useState<{ value: T; loaded: boolean }>({ value: fallback, loaded: false });

  const remoteRef = useRef<Remote | null>(null);

  useEffect(() => {
    let cancelled = false;
    const hasLocal = localStorage.getItem(key) !== null;
    const local = read(key, fallback);
    // Read after mount so the server render and the first client render match.
    if (!supabaseConfigured()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ value: local, loaded: true });
      return;
    }
    (async () => {
      const remote = await getRemote();
      remoteRef.current = remote;
      let value = local;
      if (remote) {
        try {
          const { data } = await remote.supabase
            .from("user_state")
            .select("value")
            .eq("user_id", remote.userId)
            .eq("key", remoteKey(key))
            .maybeSingle();
          if (data) {
            value = data.value as T;
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, JSON.stringify(value));
          } else if (hasLocal) {
            // First sign-in on this account: keep what this browser already had.
            await remote.supabase.from("user_state").upsert({ user_id: remote.userId, key: remoteKey(key), value: local });
          }
        } catch {
          // Offline or request failed: fall back to this browser's copy.
        }
      }
      if (!cancelled) setState({ value, loaded: true });
    })();
    return () => {
      cancelled = true;
    };
    // fallback is a constant default; re-reading only depends on the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      setState((prev) => {
        const value = typeof next === "function" ? (next as (p: T) => T)(prev.value) : next;
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(value));
        const remote = remoteRef.current;
        if (remote) {
          const table = remote.supabase.from("user_state");
          const request =
            value === null
              ? table.delete().eq("user_id", remote.userId).eq("key", remoteKey(key))
              : table.upsert({ user_id: remote.userId, key: remoteKey(key), value });
          void request.then(() => undefined, () => undefined);
        }
        return { value, loaded: true };
      });
    },
    [key]
  );

  return [state.value, update, state.loaded] as const;
}
