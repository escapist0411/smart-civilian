"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  type ReactNode,
} from "react";
import { useHealth } from "./use-health";
import { ApiError, streamChat } from "@/lib/api";
import { restoreHistory, serializeHistory, STORAGE_KEY } from "@/lib/storage";
import type { Conversation, Message, Theme } from "@/lib/types";
interface State {
  conversations: Conversation[];
  activeId: string | null;
  ready: boolean;
  storageError: string;
  theme: Theme;
}
const initial: State = {
  conversations: [],
  activeId: null,
  ready: false,
  storageError: "",
  theme: "system",
};
function reducer(state: State, update: (state: State) => State) {
  return update(state);
}
interface Workspace extends State {
  active?: Conversation;
  busy: boolean;
  newChat: () => void;
  select: (id: string) => void;
  rename: (id: string, title: string) => void;
  remove: (id: string) => void;
  send: (question: string, retryId?: string) => Promise<void>;
  stop: () => void;
  setTheme: (theme: Theme) => void;
}
const Context = createContext<Workspace | null>(null);
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial);
  const { setChatRequestUnavailable } = useHealth();
  const running = useRef<{
    controller: AbortController;
    conversationId: string;
    messageId: string;
  } | null>(null);
  useEffect(() => {
    try {
      const history = restoreHistory(localStorage.getItem(STORAGE_KEY));
      const storedTheme = localStorage.getItem("smart-civilian.theme");
      const theme: Theme =
        storedTheme === "light" || storedTheme === "dark"
          ? storedTheme
          : "system";
      dispatch((s) => ({ ...s, ...history, theme, ready: true }));
    } catch {
      dispatch((s) => ({
        ...s,
        ready: true,
        storageError:
          "Saved history could not be read. New conversations will stay in memory if browser storage is unavailable.",
      }));
    }
  }, []);
  useEffect(() => {
    if (!state.ready) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        serializeHistory(state.conversations, state.activeId),
      );
    } catch {
      dispatch((s) =>
        s.storageError
          ? s
          : {
              ...s,
              storageError:
                "Browser storage is full or unavailable. This session works, but new changes may not survive a refresh.",
            },
      );
    }
  }, [state.conversations, state.activeId, state.ready]);
  useEffect(() => {
    if (!state.ready) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        state.theme === "system"
          ? media.matches
            ? "dark"
            : "light"
          : state.theme;
    };
    apply();
    media.addEventListener("change", apply);
    try {
      localStorage.setItem("smart-civilian.theme", state.theme);
    } catch {
      /* Chat remains usable without persistence. */
    }
    return () => media.removeEventListener("change", apply);
  }, [state.theme, state.ready]);
  const updateMessage = useCallback(
    (
      conversationId: string,
      messageId: string,
      update: (m: Message) => Message,
    ) => {
      dispatch((s) => ({
        ...s,
        conversations: s.conversations.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) =>
                  m.id === messageId ? update(m) : m,
                ),
              }
            : c,
        ),
      }));
    },
    [],
  );
  const stop = useCallback(() => {
    const request = running.current;
    if (!request) return;
    running.current = null;
    request.controller.abort();
    updateMessage(request.conversationId, request.messageId, (m) => ({
      ...m,
      content: "",
      sources: [],
      status: "stopped",
      error: "Generation stopped. You can retry this question.",
    }));
  }, [updateMessage]);
  useEffect(
    () => () => {
      running.current?.controller.abort();
    },
    [],
  );
  const newChat = useCallback(() => {
    stop();
    dispatch((s) => ({ ...s, activeId: null }));
  }, [stop]);
  const select = useCallback(
    (id: string) => {
      stop();
      dispatch((s) => ({ ...s, activeId: id }));
    },
    [stop],
  );
  const rename = useCallback((id: string, title: string) => {
    if (title.trim())
      dispatch((s) => ({
        ...s,
        conversations: s.conversations.map((c) =>
          c.id === id ? { ...c, title: title.trim().slice(0, 100) } : c,
        ),
      }));
  }, []);
  const remove = useCallback(
    (id: string) => {
      if (running.current?.conversationId === id) stop();
      dispatch((s) => ({
        ...s,
        activeId: s.activeId === id ? null : s.activeId,
        conversations: s.conversations.filter((c) => c.id !== id),
      }));
    },
    [stop],
  );
  const send = useCallback(
    async (question: string, retryId?: string) => {
      const text = question.trim();
      if (!text || text.length > 4000 || running.current || !state.ready)
        return;
      const conversationId = state.activeId || crypto.randomUUID();
      const messageId = retryId || crypto.randomUUID();
      const now = Date.now();
      const assistant: Message = {
        id: messageId,
        role: "assistant",
        content: "",
        status: "streaming",
        sources: [],
        createdAt: now,
      };
      const user: Message = {
        id: crypto.randomUUID(),
        role: "user",
        content: text,
        status: "complete",
        sources: [],
        createdAt: now,
      };
      dispatch((s) => {
        const existing = s.conversations.find((c) => c.id === conversationId);
        const conversation: Conversation = existing
          ? {
              ...existing,
              updatedAt: now,
              messages: retryId
                ? existing.messages.map((m) =>
                    m.id === retryId ? assistant : m,
                  )
                : [...existing.messages, user, assistant],
            }
          : {
              id: conversationId,
              title: text.slice(0, 64),
              createdAt: now,
              updatedAt: now,
              messages: [user, assistant],
            };
        return {
          ...s,
          activeId: conversationId,
          conversations: [
            conversation,
            ...s.conversations.filter((c) => c.id !== conversationId),
          ].slice(0, 50),
        };
      });
      const request = {
        controller: new AbortController(),
        conversationId,
        messageId,
      };
      running.current = request;
      try {
        const completion = await streamChat(
          text,
          request.controller.signal,
          (token) => {
            if (running.current !== request) return;
            updateMessage(conversationId, messageId, (m) => ({
              ...m,
              content: m.content + token,
            }));
          },
        );
        if (running.current !== request) return;
        setChatRequestUnavailable(false);
        updateMessage(conversationId, messageId, (m) => ({
          ...m,
          status: "complete",
          sources: completion.sources,
          answerMode: completion.answer_mode,
        }));
      } catch (error) {
        if (running.current !== request) return;
        if (error instanceof ApiError && error.status === 503)
          setChatRequestUnavailable(true);
        updateMessage(conversationId, messageId, (m) => ({
          ...m,
          content: "",
          sources: [],
          status:
            error instanceof ApiError && error.kind === "cancelled"
              ? "stopped"
              : "failed",
          error:
            error instanceof Error
              ? error.message
              : "Something went wrong. Please retry.",
        }));
      } finally {
        if (running.current === request) running.current = null;
      }
    },
    [state.activeId, state.ready, updateMessage, setChatRequestUnavailable],
  );
  const active = state.conversations.find((c) => c.id === state.activeId);
  const busy = state.conversations.some((c) =>
    c.messages.some((m) => m.status === "streaming"),
  );
  return (
    <Context.Provider
      value={{
        ...state,
        active,
        busy,
        send,
        stop,
        newChat,
        select,
        rename,
        remove,
        setTheme: (theme) => dispatch((s) => ({ ...s, theme })),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useWorkspace() {
  const value = useContext(Context);
  if (!value) throw new Error("Workspace provider missing");
  return value;
}
