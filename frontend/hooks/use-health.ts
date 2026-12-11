"use client";
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  type ReactNode,
} from "react";
import { ApiError, getHealth } from "@/lib/api";
import type { Health } from "@/lib/types";
function useHealthState() {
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

const HealthContext = createContext<ReturnType<typeof useHealthState> | null>(
  null,
);

export function HealthProvider({ children }: { children: ReactNode }) {
  const health = useHealthState();
  return createElement(HealthContext.Provider, { value: health }, children);
}

export function useHealth() {
  const health = useContext(HealthContext);
  if (!health) throw new Error("Missing health provider");
  return health;
}
