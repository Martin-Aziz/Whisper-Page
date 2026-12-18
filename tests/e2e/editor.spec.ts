import { test, expect } from "@playwright/test";

/**
 * E2E smoke tests for critical user journeys.
 * These tests require the Tauri dev server to be running or a built app.
 * They validate that the application loads and core interactions work.
 */
test.describe("Whisper Page — Critical User Journeys", () => {
  test.beforeEach(async ({ page }) => {
    // In dev mode, the app is served at localhost:1420
    await page.goto("http://localhost:1420");
  });

  test("application loads and shows editor", async ({ page }) => {
    // Assert the toolbar is visible
    await expect(page.getByRole("banner", { name: "Editor toolbar" })).toBeVisible();

    // Assert the main editor area is present
    await expect(page.getByRole("main")).toBeVisible();

    // Assert the status bar is present
    await expect(page.getByRole("contentinfo", { name: "Status bar" })).toBeVisible();
  });

  test("reader and source editor remain accessible", async ({ page }) => {
    await expect(page.getByRole("button", { name: "Read mode" })).toBeVisible();
    await page.getByRole("button", { name: "Source mode" }).click();
    await expect(page.locator(".source-editor")).toBeVisible();
    await page.getByRole("button", { name: "Read mode" }).click();
    await expect(page.getByRole("main")).toBeVisible();
  });

  test("rich-text mode is inaccessible while Markdown round-trip is unsafe", async ({ page }) => {
    await expect(page.getByRole("button", { name: "Rich Text mode" })).toHaveCount(0);
  });

  test("opening a document from source mode does not produce false unsaved changes", async ({ page }) => {
    await page.getByRole("button", { name: "Source mode" }).click();
    await expect(page.getByRole("contentinfo", { name: "Status bar" })).toContainText("Source");
    // The browser fallback supplies an in-memory sample document. This tests UI
    // transitions only; installed Tauri file access needs a separate native test.
    await page.getByRole("button", { name: "Open file" }).click();
    await expect(page.getByRole("button", { name: "Read mode" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("contentinfo", { name: "Status bar" })).toContainText("Read");
    await expect(page.getByLabel("Unsaved changes")).toHaveCount(0);
    await page.getByRole("button", { name: "Source mode" }).click();
    await expect(page.locator(".source-editor")).toBeVisible();
    await expect(page.getByLabel("Unsaved changes")).toHaveCount(0);
  });

  test("can toggle focus mode via keyboard shortcut", async ({ page }) => {
    await page.keyboard.press("Meta+Shift+F");
    // In focus mode the toolbar should be invisible
    const toolbar = page.getByRole("banner", { name: "Editor toolbar" });
    await expect(toolbar).toHaveClass(/opacity-0/);

    // Toggle off
    await page.keyboard.press("Escape");
  });

  test("table insert modal opens and closes", async ({ page }) => {
    await page.getByRole("button", { name: "Insert table" }).click();
    await expect(page.getByRole("dialog", { name: "Insert Table" })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Insert Table" })).not.toBeVisible();
  });

  test("untrusted HTML previews never grant scripts and same-origin simultaneously", async ({ page }) => {
    // The preview may not be present for an empty document. Verify every frame
    // exposed by reader/editor routes when HTML documents are subsequently tested.
    const previewFrames = page.locator('iframe#html-preview-frame');
    const count = await previewFrames.count();
    for (let i = 0; i < count; i++) {
      const sandbox = (await previewFrames.nth(i).getAttribute("sandbox")) ?? "";
      expect(sandbox.split(/\\s+/)).not.toEqual(expect.arrayContaining(["allow-scripts", "allow-same-origin"]));
    }
  });

  test("export modal opens and shows options", async ({ page }) => {
    await page.getByRole("button", { name: "Export to PDF" }).click();
    await expect(page.getByRole("dialog", { name: "Export to PDF" })).toBeVisible();
    await expect(page.getByText("Page Size")).toBeVisible();

    await page.keyboard.press("Escape");
  });

  test("keyboard shortcut Cmd+\\ toggles sidebar", async ({ page }) => {
    // Sidebar starts hidden
    await expect(page.getByRole("complementary", { name: "File sidebar" })).not.toBeVisible();

    await page.keyboard.press("Meta+\\");
    await expect(page.getByRole("complementary", { name: "File sidebar" })).toBeVisible();

    await page.keyboard.press("Meta+\\");
    await expect(page.getByRole("complementary", { name: "File sidebar" })).not.toBeVisible();
  });
});
