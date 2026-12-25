import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { expectNoSideScroll, openDemo } from "./helpers";

const OPEN_PAGES = ["/", "/check", "/check#v1;b.visa_free.;t.FR.2027-01-10.2027-02-08;t.DE.2027-03-01.2027-06-10", "/method", "/privacy", "/login", "/signup", "/no-such-page"];
const APP_PAGES = ["/app", "/app/people", "/app/import", "/app/jobs", "/app/jobs/new", "/app/scenarios", "/app/review", "/app/settings", "/app/print/plan"];

async function check(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await expectNoSideScroll(page);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect.soft(violations.map((v) => `${path} ${v.id}: ${v.nodes.slice(0, 4).map((n) => `${n.target.join(" ")} (${n.any[0]?.message ?? ""})`).join(" | ")}`)).toEqual([]);
}

for (const [name, viewport] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]] as const) {
  test.describe(name, () => {
    test.use({ viewport });

    test("public pages fit the screen and pass the accessibility rules", async ({ page }) => {
      for (const path of OPEN_PAGES) await check(page, path);
    });

    test("app pages fit the screen and pass the accessibility rules", async ({ page }) => {
      await openDemo(page);
      for (const path of APP_PAGES) await check(page, path);
      await page.goto("/app/people");
      await page.getByRole("link", { name: /Petra Lund/ }).click();
      await page.waitForURL(/people\/[0-9a-f]{32}/);
      const person = page.url();
      await check(page, person);
      await page.getByRole("button", { name: "Make a link" }).click();
      await check(page, await page.getByLabel("New link").inputValue());
      await check(page, person.replace("/people/", "/print/person/"));
      await page.goto("/app/jobs");
      await page.getByRole("link", { name: /Winter arena tour/ }).first().click();
      await page.waitForURL(/jobs\/[0-9a-f]{32}/);
      await check(page, page.url());
    });
  });
}
