import { expect, test } from "@playwright/test";

test("desktop calculator verifies live values, citations, failure checks and reset", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/calculator");
  await expect(
    page.getByRole("heading", { name: "RCC Slab Calculator", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Calculate", exact: true }).click();
  await expect(page.getByLabel(/Effective span/)).toBeFocused();
  await page.getByRole("button", { name: "Load worked example" }).click();

  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/calculator/slab") &&
      r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Calculate", exact: true }).click();
  expect((await response).status()).toBe(200);
  await expect(
    page.getByRole("heading", { name: "Slab assessment" }),
  ).toBeVisible();
  await expect(page.locator(".slab-metrics")).toContainText("13.0781");
  await expect(page.locator(".slab-metrics")).toContainText("125");
  await expect(page.locator(".slab-bars")).toContainText("255 mm c/c");
  await expect(
    page
      .getByText("Service deflection", { exact: true })
      .locator("..")
      .locator(".."),
  ).toContainText("Not verified");
  const moment = page
    .locator(".slab-steps details")
    .filter({ hasText: "Ultimate midspan moment" });
  await moment.locator("summary").click();
  await expect(moment).toContainText("11.625 × 3²/8");
  await expect(page.locator(".slab-references")).toContainText("Amendment 3");
  await expect(page.getByText(/safe design/i)).toHaveCount(0);

  await page.getByLabel(/Main bar spacing/).fill("400");
  await expect(
    page.getByRole("heading", { name: "Slab assessment" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Calculate", exact: true }).click();
  await expect(
    page
      .getByText("Main tensile steel demand", { exact: true })
      .locator("..")
      .locator(".."),
  ).toContainText("Fail");

  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.getByLabel(/Effective span/)).toHaveValue("");
  await expect(
    page.getByRole("heading", { name: "Slab assessment" }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("mobile calculator shows geometry errors, loading, connection failures and recovery", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/calculator");
  await page.getByRole("button", { name: "Load worked example" }).click();
  await page.getByLabel(/Nominal cover/).fill("80");
  await page.getByRole("button", { name: "Calculate", exact: true }).click();
  await expect(page.locator(".slab-form").getByRole("alert")).toContainText(
    "Depth must exceed two covers",
  );
  await page.getByLabel(/Nominal cover/).fill("20");
  await page.route("**/api/calculator/slab", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 750));
    await route.abort("connectionrefused");
  });
  await page.getByRole("button", { name: "Calculate", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Calculating…" }),
  ).toBeDisabled();
  await expect(page.locator(".slab-form").getByRole("alert")).toContainText(
    "could not be reached",
  );
  await expect(page.getByLabel(/Nominal cover/)).toHaveValue("20");
  await page.unroute("**/api/calculator/slab");
  await page.getByRole("button", { name: "Calculate", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Slab assessment" }),
  ).toBeVisible();
  expect(
    await page
      .locator(".content-main")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await page.screenshot({ path: "test-results/mobile-slab.png" });
});

test("calculator stays usable when research chat is disabled", async ({
  page,
}) => {
  await page.route("**/health", (route) =>
    route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        status: "ok",
        service: "smart-civilian-rag",
        rag_enabled: false,
        checks: {},
      },
    }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Research chat is unavailable" }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Ask a civil engineering question" }),
  ).toBeDisabled();
  await page.getByRole("link", { name: "Open RCC slab calculator" }).click();
  await page.getByRole("button", { name: "Load worked example" }).click();
  await page.getByRole("button", { name: "Calculate", exact: true }).click();
  await expect(page.locator(".slab-metrics")).toContainText("13.0781");
});
