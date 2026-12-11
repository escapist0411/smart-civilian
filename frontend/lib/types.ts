export interface Source {
  id?: string;
  source?: string;
  page?: number;
  page_kind?: string;
  clause?: string | number | null;
  text?: string;
  preview?: string;
  score?: number;
  distance?: number;
}
export interface Completion {
  sources: Source[];
  answer_mode: "extractive" | "general";
  visualization: unknown;
}
export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "complete" | "streaming" | "failed" | "stopped";
  sources: Source[];
  answerMode?: Completion["answer_mode"];
  error?: string;
  createdAt: number;
}
export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: Message[];
}
export interface Health {
  rag_enabled?: boolean;
  chat_mode?: "general";
  status: "ok" | "degraded";
  service: string;
  checks: {
    index?: { collection: string; count: number; dimension: number };
    ollama?: { available: boolean; model: string };
  };
  detail?: string;
}
export type Theme = "light" | "dark" | "system";
