import { expect, test } from "@playwright/test";

test("홈 화면이 열리고 집 위치 저장 안내가 보인다", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("주말 어디가");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("주말 어디가");
  await expect(page.getByRole("heading", { name: "집 위치를 먼저 저장해 주세요" })).toBeVisible();
});
