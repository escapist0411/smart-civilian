import { test, expect } from "@playwright/test";
const question =
  "What minimum reinforcement is required for mild-steel and high-strength deformed bars in slabs?";
const headers = {
  "content-type": "text/event-stream",
  "access-control-allow-origin": "*",
};
const mockAnswer =
  'data: {"token":"[S1] Test reference, PDF page 49:\\n> Exact fixture text"}\n\ndata: {"done":true,"success":true,"answer_mode":"extractive","sources":[{"id":"S1","source":"Test reference","page":49,"text":"Exact fixture text","distance":0.4}],"visualization":null}\n\n';
test.beforeEach(async ({ page }) => {
  if (process.env.REFERENCE_FIXTURE === "1") {
    await page.route("**/health", (route) =>
      route.fulfill({
        json: {
          status: "ok",
          service: "smart-civilian-rag",
          checks: {
            index: { collection: "synthetic", count: 1, dimension: 384 },
            ollama: { available: true, model: "fixture" },
          },
        },
        headers: { "access-control-allow-origin": "*" },
      }),
    );
  }
});
test("live RAG, source cards, copy, rename, refresh, switch and delete", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  if (process.env.REFERENCE_FIXTURE === "1") {
    await page.route("**/api/chat", (route) =>
      route.fulfill({
        headers,
        body: mockAnswer.replaceAll(
          "Exact fixture text",
          "Synthetic reinforcement reference 26.5.2.1",
        ),
      }),
    );
  }
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await expect(page.getByText("Calculator Online")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Build on knowledge/ }),
  ).toBeInViewport();
  await expect(page.locator(".suggestion-card").first()).toBeEnabled();
  await page.screenshot({
    path: "test-results/desktop-home.png",
    fullPage: true,
  });
  await page
    .getByRole("textbox", { name: "Ask a civil engineering question" })
    .fill(question);
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.getByRole("button", { name: "Copy response" })).toBeVisible(
    { timeout: 180_000 },
  );
  await expect(
    page.getByRole("button", { name: "Stop generation" }),
  ).toHaveCount(0);
  const response = page.getByRole("article", { name: "Assistant response" });
  await expect(response.locator(".message-content")).toContainText("26.5.2.1");
  await expect(
    response.getByRole("heading", { name: "Retrieved sources" }),
  ).toBeVisible();
  await response.locator("details").first().locator("summary").click();
  await expect(
    response.locator("details").first().locator("blockquote"),
  ).toContainText("reinforcement");
  await expect(response.locator("details").first()).toContainText(
    "not factual confidence",
  );
  await page.getByRole("button", { name: "Copy response" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("26.5.2.1");
  await page.getByRole("button", { name: /^Rename / }).click();
  await page.getByLabel("Conversation name").fill("Reinforcement study");
  await page.getByRole("button", { name: "Save name" }).click();
  await page.reload();
  await expect(page.locator(".conversation-title")).toContainText(
    "Reinforcement study",
  );
  await expect(
    page
      .getByRole("article", { name: "Assistant response" })
      .locator("details"),
  ).not.toHaveCount(0);
  await page.screenshot({
    path: "test-results/desktop-conversation.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "New conversation" }).click();
  await expect(
    page.getByRole("heading", { name: /Build on knowledge/ }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Reinforcement study", exact: true })
    .click();
  await expect(page.locator(".conversation-title")).toContainText(
    "Reinforcement study",
  );
  await page
    .getByRole("button", { name: "Delete Reinforcement study", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Delete conversation", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: /Build on knowledge/ }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("failed streams clear partial text and retry preserves the question", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      headers,
      body:
        ++calls === 1
          ? 'data: {"token":"UNSAFE PARTIAL OUTPUT"}\n\ndata: {"error":{"message":"The model is unavailable."}}\n\ndata: {"done":true,"success":false,"sources":[]}\n\n'
          : mockAnswer,
    }),
  );
  await page.goto("/");
  await page.getByRole("textbox").fill("Test preserved question");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.getByText("The model is unavailable.")).toBeVisible();
  await expect(page.getByText("UNSAFE PARTIAL OUTPUT")).toHaveCount(0);
  await expect(
    page.getByRole("article", { name: "Your question" }),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Retry question" }).click();
  await expect(
    page.getByRole("button", { name: "Copy response" }),
  ).toBeVisible();
  await expect(
    page.getByRole("article", { name: "Your question" }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("article", { name: "Assistant response" }),
  ).toHaveCount(1);
});
test("stop generation cancels the request and late results do not overwrite a new conversation", async ({
  page,
}) => {
  await page.route("**/api/chat", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.fulfill({ headers, body: mockAnswer }).catch(() => {});
  });
  await page.goto("/");
  await page.getByRole("textbox").fill("Cancel this question");
  await page.getByRole("button", { name: "Send question" }).click();
  await page.getByRole("button", { name: "Stop generation" }).click();
  await expect(
    page.getByText("Generation stopped", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy response" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "New conversation" }).click();
  await page.waitForTimeout(2800);
  await expect(
    page.getByText("Exact fixture text", { exact: false }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Cancel this question", exact: true })
    .click();
  await expect(
    page.getByText("Generation stopped", { exact: true }),
  ).toBeVisible();
});
test("interrupted stream and offline backend produce clear recoverable errors", async ({
  page,
}) => {
  await page.route("**/health", (route) => route.abort("connectionrefused"));
  await page.route("**/api/chat", (route) =>
    route.fulfill({ headers, body: 'data: {"token":"Incomplete text"}\n\n' }),
  );
  await page.goto("/");
  await expect(page.getByText("Calculator Offline")).toBeVisible();
  await page.getByRole("textbox").fill("Interrupted");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(
    page.getByText(
      "The connection ended before the answer completed. Please retry.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Incomplete text", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(
    page.getByRole("status").getByText("Calculator Offline"),
  ).toBeVisible();
});
test("themes, library, calculator, keyboard shortcut and mobile layout", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/settings");
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page
    .getByRole("link", { name: "Reference Library", exact: true })
    .click();
  await expect(
    page.getByText("Currently indexed", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Static reference entry/)).toBeVisible();
  await page
    .getByRole("link", { name: "RCC Slab Calculator", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "RCC Slab Calculator", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/dark-calculator.png",
    fullPage: true,
  });
  await page.keyboard.press("Meta+k");
  await expect(
    page.getByRole("heading", { name: /Build on knowledge/ }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(
    page.getByRole("dialog", { name: "Workspace navigation" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Open navigation" }),
  ).toBeFocused();
  await page.screenshot({
    path: "test-results/mobile-dark-home.png",
    fullPage: true,
  });
  for (const path of ["/", "/library", "/calculator", "/settings"]) {
    await page.goto(path);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.screenshot({
    path: "test-results/mobile-settings.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("chat HTTP 503 updates the AI indicator independently", async ({
  page,
}) => {
  await page.route("**/health", (route) =>
    route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        status: "ok",
        service: "smart-civilian-rag",
        rag_enabled: true,
        checks: {
          index: { collection: "test", count: 1, dimension: 384 },
          ollama: { available: true, model: "fixture" },
        },
      },
    }),
  );
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      status: 503,
      headers: { "access-control-allow-origin": "*" },
      json: {
        detail: {
          code: "retrieval_unavailable",
          message: "AI is temporarily unavailable.",
        },
      },
    }),
  );
  await page.goto("/");
  const header = page.locator("header.topbar");
  await expect(header.getByText("AI Chat Online")).toBeVisible();
  await page
    .getByRole("textbox", { name: "Ask a civil engineering question" })
    .fill("Test question");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(header.getByText("AI Chat Unavailable")).toBeVisible();
  await expect(header.getByText("Calculator Online")).toBeVisible();
});
