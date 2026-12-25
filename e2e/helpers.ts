import { expect, type Page } from "@playwright/test";

/** A date some days from today, as the forms want it and as the pages show it. */
export function on(offset: number): { iso: string; long: string } {
  const d = new Date(Date.now() + offset * 86_400_000);
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(get("month")) - 1];
  return { iso: `${get("year")}-${get("month")}-${get("day")}`, long: `${Number(get("day"))} ${month} ${get("year")}` };
}

export async function signUp(page: Page, company: string) {
  await page.goto("/signup");
  await page.getByLabel("Company or tour name").fill(company);
  await page.getByLabel("Email").fill(`e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`);
  await page.getByLabel("Password").fill("a long test password");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/app$/);
}

export async function openDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Open the demo" }).click();
  await page.waitForURL(/\/app$/);
}

export async function addPerson(page: Page, name: string, role: string): Promise<string> {
  await page.goto("/app/people");
  await page.getByLabel("Name to show").fill(name);
  await page.getByLabel("Role", { exact: true }).fill(role);
  await page.getByLabel("Enters as").selectOption("visa_free");
  await page.getByRole("button", { name: "Add person" }).click();
  await page.waitForURL(/people\/[0-9a-f]{32}/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  return page.url();
}

/** Fails when the page is wider than the screen. */
export async function expectNoSideScroll(page: Page) {
  const [doc, win] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(doc, `${page.url()} is wider than the screen`).toBeLessThanOrEqual(win!);
}
