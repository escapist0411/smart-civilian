"use client";
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError, getHealth } from "@/lib/api";
import type { Health } from "@/lib/types";
function useHealthState() {
  const [state, set] = useReducer(
    (
      previous: { data?: Health; loading: boolean; error?: string },
      next: { data?: Health; loading: boolean; error?: string },
    ) => ({
      ...next,
      // A refresh or transient outage does not change known deployment capabilities.
      data: next.data || previous.data,
      error: next.loading ? previous.error : next.error,
    }),
    { loading: true },
  );
  const [chatRequestUnavailable, setChatRequestUnavailable] = useState(false);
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
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30_000);
    return () => {
      clearInterval(timer);
      current.current?.abort();
    };
  }, [refresh]);
  const data = state.error ? undefined : state.data;
  const checking = state.loading && !state.data && !state.error;
  const calculatorOnline = Boolean(data);
  const generalChat = state.data?.chat_mode === "general";
  const chatDisabled = state.data?.rag_enabled === false && !generalChat;
  const chatOnline =
    data?.status === "ok" &&
    !chatDisabled &&
    (generalChat || (data.checks.ollama?.available === true &&
      (data.checks.index?.count ?? 0) > 0)) &&
    !chatRequestUnavailable;
  return {
    ...state,
    data,
    refresh,
    checking,
    calculatorOnline,
    chatDisabled,
    generalChat,
    chatOnline,
    setChatRequestUnavailable,
  };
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
