import { test, expect } from "@playwright/test";
import { SSEDecoder, streamChat } from "../lib/api";
import { restoreHistory, serializeHistory } from "../lib/storage";
const done =
  'data: {"done":true,"success":true,"answer_mode":"extractive","sources":[{"id":"S1","source":"IS 456:2000","page":49,"text":"Exact evidence","distance":0.4}],"visualization":null}\n\n';
function response(text: string, split = 1) {
  const bytes = new TextEncoder().encode(text);
  return new Response(
    new ReadableStream({
      start(controller) {
        for (let i = 0; i < bytes.length; i += split)
          controller.enqueue(bytes.slice(i, i + split));
        controller.close();
      },
    }),
    { headers: { "Content-Type": "text/event-stream" } },
  );
}
test("SSE framing accepts split CRLF, comments, multiline data, and multiple events", () => {
  const parser = new SSEDecoder();
  let events: string[] = [];
  for (const char of ": keepalive\r\ndata: first\r\ndata: second\r\n\r\ndata: third\n\n")
    events = events.concat(parser.feed(char));
  expect(events).toEqual(["first\nsecond", "third"]);
});
test("partial UTF-8 survives byte-by-byte streaming and sources attach at completion", async () => {
  const fetch = globalThis.fetch;
  globalThis.fetch = async () =>
    response('data: {"token":"Concrete — Δ 你好"}\n\n' + done);
  try {
    let text = "";
    const result = await streamChat(
      "question",
      new AbortController().signal,
      (t) => (text += t),
    );
    expect(text).toBe("Concrete — Δ 你好");
    expect(result.sources[0].page).toBe(49);
  } finally {
    globalThis.fetch = fetch;
  }
});
test("error then unsuccessful done is a failure, never a successful partial answer", async () => {
  const fetch = globalThis.fetch;
  globalThis.fetch = async () =>
    response(
      'data: {"token":"partial"}\n\ndata: {"error":{"message":"Model unavailable"}}\n\ndata: {"done":true,"success":false}\n\n',
      999,
    );
  try {
    await expect(
      streamChat("question", new AbortController().signal, () => {}),
    ).rejects.toThrow("Model unavailable");
  } finally {
    globalThis.fetch = fetch;
  }
});
test("missing done, unsuccessful done, invalid JSON, invalid sources and wrong mode are rejected", async () => {
  const fetch = globalThis.fetch;
  try {
    for (const body of [
      'data: {"token":"partial"}\n\n',
      'data: {"done":true,"success":false}\n\n',
      "data: invalid\n\n",
      done.replace('"page":49', '"page":"not-a-page"'),
      done.replace('"extractive"', '"unverified"'),
    ]) {
      globalThis.fetch = async () => response(body);
      await expect(
        streamChat("question", new AbortController().signal, () => {}),
      ).rejects.toThrow();
    }
  } finally {
    globalThis.fetch = fetch;
  }
});
test("request timeout and cancellation are distinguished", async () => {
  const fetch = globalThis.fetch;
  globalThis.fetch = async (_, init) =>
    new Promise((_, reject) => {
      const signal = init?.signal;
      const abort = () => reject(new DOMException("Aborted", "AbortError"));
      if (signal?.aborted) abort();
      else signal?.addEventListener("abort", abort, { once: true });
    });
  try {
    await expect(
      streamChat("q", new AbortController().signal, () => {}, 10),
    ).rejects.toMatchObject({ kind: "timeout" });
    const controller = new AbortController();
    const request = streamChat("q", controller.signal, () => {});
    controller.abort();
    await expect(request).rejects.toMatchObject({ kind: "cancelled" });
  } finally {
    globalThis.fetch = fetch;
  }
});
test("local history never restores an incomplete answer as complete", () => {
  const raw = serializeHistory(
    [
      {
        id: "c",
        title: "Test",
        createdAt: 1,
        updatedAt: 1,
        messages: [
          {
            id: "m",
            role: "assistant",
            content: "partial",
            status: "streaming",
            sources: [],
            createdAt: 1,
          },
        ],
      },
    ],
    "c",
  );
  const restored = restoreHistory(raw);
  expect(restored.conversations[0].messages[0]).toMatchObject({
    status: "stopped",
    content: "",
    sources: [],
  });
  expect(() => restoreHistory("{not json")).toThrow();
});

test("source cards omit the PDF distribution footer without altering engineering text", async () => {
  const fetch = globalThis.fetch;
  const footer =
    "Free Standard provided by BIS via BSB Edge Private Limited to Example Person (reader@example.test) 192.0.2.1.";
  const body = done.replace(
    "Exact evidence",
    "Exact evidence " + footer + " Other engineering text.",
  );
  globalThis.fetch = async () => response(body);
  try {
    const result = await streamChat(
      "question",
      new AbortController().signal,
      () => {},
    );
    expect(result.sources[0].text).toBe(
      "Exact evidence [Distribution footer omitted] Other engineering text.",
    );
  } finally {
    globalThis.fetch = fetch;
  }
});
