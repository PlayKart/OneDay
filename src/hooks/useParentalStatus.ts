// src/hooks/useParentalStatus.ts
//
// Loads the authoritative parental consent snapshot for the signed-in child.
//
// A short in-memory cache keeps the gate from refetching on every remount
// (route changes, tab switches), and `refresh()` always bypasses it. Nothing is
// written to localStorage or the Zustand store, so a stale client value can
// never be mistaken for an approval.
//
// There is no permissive fallback: if the backend cannot answer, the gate shows
// an error state and stays closed. A missing backend capability must never grant
// access to a minor.

import { useCallback, useEffect, useRef, useState } from "react";
import { parentalApi, getConsentErrorMessage } from "../api/parental";
import type { ParentalAccessCode, ParentalConsentSnapshot } from "../types/parental";
import { getParentalAccessFailure } from "../utils/parentalAccess";

export type ParentalStatusState = "idle" | "loading" | "ready" | "error";

interface CacheEntry {
  snapshot: ParentalConsentSnapshot | null;
  at: number;
}

const CACHE_TTL_MS = 30_000;
const cache = new Map<string, CacheEntry>();

export function invalidateParentalStatus(uid?: string | null): void {
  if (uid) cache.delete(uid);
  else cache.clear();
}

export function useParentalStatus(uid: string | null | undefined, enabled = true) {
  const cached = uid ? cache.get(uid) : undefined;
  const [snapshot, setSnapshotState] = useState<ParentalConsentSnapshot | null>(
    cached?.snapshot ?? null
  );
  const [state, setState] = useState<ParentalStatusState>(cached ? "ready" : "idle");
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<ParentalAccessCode | string | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);

  const apply = useCallback(
    (next: ParentalConsentSnapshot, uidKey: string) => {
      setSnapshotState(next);
      cache.set(uidKey, { snapshot: next, at: Date.now() });
    },
    []
  );

  const load = useCallback(
    async (force = false) => {
      if (!uid) return;

      const current = cache.get(uid);
      if (!force && current && Date.now() - current.at < CACHE_TTL_MS) {
        setSnapshotState(current.snapshot);
        setState("ready");
        return;
      }

      if (inFlight.current) return inFlight.current;

      // Keep showing a cached snapshot while a fresh one loads, so a blocked
      // screen does not flash a loading spinner or stay stale after a change.
      const hadCache = Boolean(current);
      if (!hadCache) {
        setState("loading");
      }
      setError(null);
      setErrorCode(null);

      const run = (async () => {
        try {
          const next = await parentalApi.getStatus();
          apply(next, uid);
          setErrorCode(null);
          setState("ready");
        } catch (err: any) {
          // A refusal code decides the screen; anything else stays a retryable
          // error. Both keep the gate closed.
          cache.delete(uid);
          setSnapshotState(null);
          setErrorCode(getParentalAccessFailure(err)?.code ?? null);
          setError(getConsentErrorMessage(err));
          setState("error");
        } finally {
          inFlight.current = null;
        }
      })();

      inFlight.current = run;
      return run;
    },
    [uid, apply]
  );

  useEffect(() => {
    if (!uid || !enabled) return;
    const current = cache.get(uid);
    const fresh = Boolean(current && Date.now() - current.at < CACHE_TTL_MS);
    if (current && fresh) {
      // Show the cached answer now, then refresh in the background so a status
      // change (approval, withdrawal, deletion) cannot stay on screen.
      setSnapshotState(current.snapshot);
      setState("ready");
      void load(true);
    } else {
      void load(false);
    }
  }, [uid, enabled, load]);

  // Re-read when the tab regains focus: a guardian may have approved meanwhile.
  useEffect(() => {
    if (!uid || !enabled) return;
    const onFocus = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      void load(true);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [uid, enabled, load]);

  const refresh = useCallback(() => load(true), [load]);

  return {
    snapshot,
    state,
    error,
    errorCode,
    refresh,
    setSnapshot: (next: ParentalConsentSnapshot | null) => {
      setSnapshotState(next);
      if (uid && next) cache.set(uid, { snapshot: next, at: Date.now() });
      if (uid && !next) cache.delete(uid);
    },
  };
}
