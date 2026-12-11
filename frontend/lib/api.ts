import { omitDistributionFooter } from "./source-text";
import type { Completion, Health, Source } from "./types";
export const HOSTED = process.env.NEXT_PUBLIC_DEPLOYMENT_TARGET === "hosted";
export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");
export const CHAT_TIMEOUT_MS = 210_000;
export class ApiError extends Error {
  constructor(
    message: string,
    public kind:
      | "network"
      | "timeout"
      | "cancelled"
      | "protocol"
      | "service" = "service",
    public status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function parseSources(value: unknown): Source[] {
  if (!Array.isArray(value))
    throw new ApiError(
      "The backend returned invalid source references.",
      "protocol",
    );
  return value.map((source) => {
    if (!record(source))
      throw new ApiError("A source reference was malformed.", "protocol");
    const result: Source = {};
    for (const key of [
      "id",
      "source",
      "page_kind",
      "text",
      "preview",
    ] as const) {
      if (source[key] !== undefined && source[key] !== null) {
        if (typeof source[key] !== "string")
          throw new ApiError("Invalid source text.", "protocol");
        result[key] =
          key === "text" || key === "preview"
            ? omitDistributionFooter(source[key])
            : source[key];
      }
    }
    for (const key of ["page", "score", "distance"] as const) {
      if (source[key] !== undefined && source[key] !== null) {
        if (typeof source[key] !== "number" || !Number.isFinite(source[key]))
          throw new ApiError("Invalid source metadata.", "protocol");
        result[key] = source[key];
      }
    }
    if (
      typeof source.clause === "string" ||
      typeof source.clause === "number" ||
      source.clause === null
    )
      result.clause = source.clause;
    return result;
  });
}
/** Stateful SSE framing: handles LF, CRLF and CR even when boundaries split. */
export class SSEDecoder {
  private line = "";
  private data: string[] = [];
  private previousCR = false;
  feed(text: string): string[] {
    const events: string[] = [];
    const endLine = () => {
      if (this.line === "") {
        if (this.data.length) events.push(this.data.join("\n"));
        this.data = [];
      } else if (this.line.startsWith("data:"))
        this.data.push(this.line.slice(5).replace(/^ /, ""));
      this.line = "";
    };
    for (const char of text) {
      if (char === "\n" && this.previousCR) {
        this.previousCR = false;
        continue;
      }
      this.previousCR = char === "\r";
      if (char === "\r" || char === "\n") endLine();
      else this.line += char;
    }
    if (
      this.line.length + this.data.reduce((sum, s) => sum + s.length, 0) >
      2_000_000
    )
      throw new ApiError("The backend response was too large.", "protocol");
    return events;
  }
}
function timedSignal(parent: AbortSignal | undefined, ms: number) {
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort();
  if (parent?.aborted) controller.abort();
  else parent?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ms);
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    clear: () => {
      clearTimeout(timer);
      parent?.removeEventListener("abort", cancel);
    },
  };
}
function readableError(
  error: unknown,
  timedOut: boolean,
  cancelled: boolean,
): ApiError {
  if (timedOut)
    return new ApiError(
      "The request timed out. Check the local services and try again.",
      "timeout",
    );
  if (cancelled) return new ApiError("Generation stopped.", "cancelled");
  if (error instanceof ApiError) return error;
  return new ApiError(
    HOSTED ? "Cannot reach the backend. Please retry." : "Cannot reach the backend. Check that the local service is running, then retry.",
    "network",
  );
}
async function httpError(response: Response): Promise<ApiError> {
  try {
    const body: unknown = await response.json();
    if (
      record(body) &&
      record(body.detail) &&
      typeof body.detail.message === "string"
    )
      return new ApiError(body.detail.message, "service", response.status);
    if (record(body) && typeof body.detail === "string")
      return new ApiError(body.detail, "service", response.status);
  } catch {
    /* Fall back to a safe status message, never render server HTML. */
  }
  return new ApiError(
    `The backend could not complete the request (HTTP ${response.status}).`,
    "service",
    response.status,
  );
}
export async function streamChat(
  message: string,
  signal: AbortSignal,
  onToken: (token: string) => void,
  timeoutMs = CHAT_TIMEOUT_MS,
): Promise<Completion> {
  const timeout = timedSignal(signal, timeoutMs);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    const response = await fetch(`${API_BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, stream: true }),
      signal: timeout.signal,
    });
    if (!response.ok) throw await httpError(response);
    if (
      !response.headers.get("content-type")?.includes("text/event-stream") ||
      !response.body
    )
      throw new ApiError(
        "The backend did not return a valid event stream.",
        "protocol",
      );
    reader = response.body.getReader();
    const utf8 = new TextDecoder("utf-8", { fatal: true });
    const sse = new SSEDecoder();
    let result: Completion | undefined;
    let terminal = false;
    const accept = (raw: string) => {
      if (terminal)
        throw new ApiError(
          "Received data after stream completion.",
          "protocol",
        );
      let event: unknown;
      try {
        event = JSON.parse(raw);
      } catch {
        throw new ApiError("A stream event was malformed.", "protocol");
      }
      if (!record(event))
        throw new ApiError("Invalid stream event.", "protocol");
      if (event.error !== undefined) {
        const detail = record(event.error) ? event.error : {};
        const status = [
          "rag_disabled",
          "retrieval_unavailable",
          "backend_unavailable",
          "invalid_provider",
        ].includes(String(detail.code))
          ? 503
          : undefined;
        throw new ApiError(
          typeof detail.message === "string"
            ? detail.message
            : "Generation failed. Please retry.",
          "service",
          status,
        );
      }
      if (event.done === true) {
        terminal = true;
        if (event.success !== true)
          throw new ApiError("Generation did not complete. Please retry.");
        if (event.answer_mode !== "extractive" && event.answer_mode !== "general")
          throw new ApiError("Unsupported answer mode received.", "protocol");
        result = {
          answer_mode: event.answer_mode,
          sources: parseSources(event.sources),
          visualization: event.visualization,
        };
      } else if (typeof event.token === "string") onToken(event.token);
      else throw new ApiError("Unrecognized stream event.", "protocol");
    };
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        for (const raw of sse.feed(utf8.decode())) accept(raw);
        break;
      }
      for (const raw of sse.feed(utf8.decode(value, { stream: true })))
        accept(raw);
      if (terminal) break;
    }
    if (!result)
      throw new ApiError(
        "The connection ended before the answer completed. Please retry.",
        "network",
      );
    return result;
  } catch (error) {
    throw readableError(error, timeout.timedOut(), signal.aborted);
  } finally {
    timeout.clear();
    if (reader) {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }
}
export async function getHealth(signal?: AbortSignal): Promise<Health> {
  const timeout = timedSignal(signal, 12_000);
  try {
    const response = await fetch(`${API_BASE_URL}/health`, {
      signal: timeout.signal,
      cache: "no-store",
    });
    if (!response.ok && response.status !== 503)
      throw await httpError(response);
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new ApiError(
        "The backend returned an invalid health response.",
        "protocol",
      );
    }
    if (
      !record(body) ||
      !["ok", "degraded"].includes(String(body.status)) ||
      body.service !== "smart-civilian-rag" ||
      !record(body.checks)
    )
      throw new ApiError(
        "The backend returned an invalid health response.",
        "protocol",
      );
    // The API can be reachable while its model/index readiness returns HTTP 503.
    // Optional AI metadata never determines calculator availability.
    return {
      ...body,
      status: response.status === 503 ? "degraded" : body.status,
    } as Health;
  } catch (error) {
    throw readableError(error, timeout.timedOut(), Boolean(signal?.aborted));
  } finally {
    timeout.clear();
  }
}
