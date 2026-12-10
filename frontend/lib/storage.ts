import { omitDistributionFooter } from "./source-text";
import type { Conversation, Message } from "./types";
import { parseSources } from "./api";
export const STORAGE_KEY = "smart-civilian.conversations.v1";
export function restoreHistory(raw: string | null): {
  conversations: Conversation[];
  activeId: string | null;
} {
  if (!raw) return { conversations: [], activeId: null };
  const saved = JSON.parse(raw);
  if (saved?.version !== 1 || !Array.isArray(saved.conversations))
    throw new Error("Invalid history");
  const conversations: Conversation[] = saved.conversations
    .slice(0, 50)
    .map((c: Conversation) => {
      if (
        !c ||
        typeof c.id !== "string" ||
        typeof c.title !== "string" ||
        !Number.isFinite(c.createdAt) ||
        !Number.isFinite(c.updatedAt) ||
        !Array.isArray(c.messages)
      )
        throw new Error("Invalid conversation");
      const messages = c.messages.slice(-200).map((m: Message) => {
        if (
          !m ||
          typeof m.id !== "string" ||
          !["user", "assistant"].includes(m.role) ||
          typeof m.content !== "string" ||
          !["complete", "streaming", "failed", "stopped"].includes(m.status)
        )
          throw new Error("Invalid message");
        const interrupted = m.status === "streaming";
        return {
          ...m,
          content: interrupted ? "" : m.content,
          status: interrupted ? ("stopped" as const) : m.status,
          sources: m.status === "complete" ? parseSources(m.sources) : [],
        };
      });
      return {
        id: c.id,
        title: c.title.slice(0, 100),
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        messages,
      };
    });
  return {
    conversations,
    activeId: conversations.some((c) => c.id === saved.activeId)
      ? saved.activeId
      : null,
  };
}
export function serializeHistory(
  conversations: Conversation[],
  activeId: string | null,
) {
  return JSON.stringify({
    version: 1,
    activeId,
    conversations: conversations
      .slice(0, 50)
      .map((c) => ({
        ...c,
        messages: c.messages
          .slice(-200)
          .map((m) =>
            m.status === "streaming"
              ? { ...m, content: "", sources: [], status: "stopped" }
              : m.role === "assistant"
                ? { ...m, content: omitDistributionFooter(m.content) }
                : m,
          ),
      })),
  });
}
