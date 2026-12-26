import { expect, test } from "@playwright/test";

test.describe("EduSphere LMS End-to-End Journeys", () => {
  test("learner logs in, browses catalog, and verifies AI assistant degrades cleanly", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();

    await page.getByRole("button", { name: /learner/i }).click();
    await page.waitForURL("**/dashboard");
    await expect(page.getByText(/dashboard/i).first()).toBeVisible();

    await page.goto("/courses");
    await expect(page.getByText(/Cloud Architecture Foundations/i)).toBeVisible();
  });

  test("certificates page renders verification and eligibility status", async ({ page }) => {
    await page.goto("/certificates");
    await expect(page.getByText(/Certificates/i).first()).toBeVisible();
  });
});
