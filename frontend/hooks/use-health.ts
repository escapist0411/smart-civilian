"use client";
import { useCallback, useEffect, useReducer, useRef } from "react";
import { ApiError, getHealth } from "@/lib/api";
import type { Health } from "@/lib/types";
export function useHealth() {
  const [state, set] = useReducer(
    (
      _: { data?: Health; loading: boolean; error?: string },
      next: { data?: Health; loading: boolean; error?: string },
    ) => next,
    { loading: true },
  );
  const current = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    set({ loading: true });
    try {
      const data = await getHealth(controller.signal);
      if (!controller.signal.aborted) set({ data, loading: false });
    } catch (error) {
      if (!(error instanceof ApiError && error.kind === "cancelled"))
        set({
          loading: false,
          error:
            error instanceof Error ? error.message : "Backend unavailable.",
        });
    }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 30_000);
    return () => {
      clearInterval(timer);
      current.current?.abort();
    };
  }, [refresh]);
  return { ...state, refresh, online: state.data?.status === "ok" };
}
