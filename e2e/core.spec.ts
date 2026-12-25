import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { addPerson, on, openDemo, signUp } from "./helpers";

test("from an empty account to a fixed plan, a traveller's reply and a clean delete", async ({ page, browser }) => {
  await signUp(page, "E2E Rigging");
  await expect(page.getByRole("heading", { name: "No crew yet" })).toBeVisible();

  // Two riggers. One has 60 days behind them.
  const mira = await addPerson(page, "Mira Test", "Rigger");
  const add = page.getByRole("form", { name: "Add a stay" });
  await add.getByLabel("Country").selectOption("DE");
  await add.getByLabel("Entry date").fill(on(-100).iso);
  await add.getByLabel("Exit date").fill(on(-41).iso);
  await add.getByRole("button", { name: "Add stay" }).click();
  await expect(page.getByText("Germany").first()).toBeVisible();
  const ade = await addPerson(page, "Ade Test", "Rigger");

  // A 40 day job: the 31st day is one too many for the first of them.
  await page.goto("/app/jobs/new");
  await page.getByLabel("Job name").fill("Spring tour");
  const leg = page.getByRole("group", { name: "Leg 1" });
  await leg.getByRole("combobox").selectOption("FR");
  await leg.getByLabel(/First day/).fill(on(10).iso);
  await leg.getByLabel(/Last day/).fill(on(49).iso);
  await page.getByRole("button", { name: "Create job" }).click();
  await page.waitForURL(/jobs\/(?!new)/);
  await page.getByRole("button", { name: "Add Mira Test" }).click();

  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1 of 2 goes over 90 days");
  await expect(page.getByText(`First is Mira Test, on ${on(40).long}.`)).toBeVisible();

  // Fix it with the suggested swap, and see that it was saved.
  await page.getByRole("button", { name: /^Swap Mira Test for/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nobody goes over 90 days on these dates");
  await expect(page.getByText("Ade Test replaces Mira Test on Spring tour.")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nobody goes over 90 days on these dates");

  // The traveller confirms from a phone, without an account.
  await page.goto(ade);
  await page.getByRole("button", { name: "Make a link" }).click();
  const link = await page.getByLabel("New link").inputValue();
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const me = await phone.newPage();
  const answer = await me.goto(link);
  expect(answer!.headers()["cache-control"]).toContain("no-store");
  await expect(me.locator("body")).not.toContainText("Mira");
  await me.getByRole("form", { name: "Confirm Spring tour" }).getByRole("button").click();
  await expect(me.getByText("You said these dates are right")).toBeVisible();
  await page.goto("/app/review");
  await expect(page.locator("main")).toContainText("Ade Test");
  await page.getByRole("button", { name: "Accept" }).first().click();
  await expect(page.locator("main")).not.toContainText("Spring tour");

  // Nobody else can open the records.
  const other = await browser.newContext();
  const stranger = await other.newPage();
  await signUp(stranger, "Somebody else");
  expect((await stranger.goto(mira))!.status()).toBe(404);
  expect((await stranger.request.get(mira.replace("/people/", "/export/person/"))).status()).toBe(404);

  // Take the plan out, then delete it all.
  await page.goto("/app");
  const [csv] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download CSV" }).click()]);
  expect(readFileSync(await csv.path(), "utf8")).toContain("Ade Test");
  const [ics] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: /to a calendar/ }).click()]);
  expect(readFileSync(await ics.path(), "utf8")).toContain("BEGIN:VEVENT");
  await page.goto("/app/settings");
  await page.getByText("Delete the workspace", { exact: true }).click();
  await page.getByLabel(/^Type/).fill("E2E Rigging");
  await page.getByRole("button", { name: "Delete everything" }).click();
  await page.waitForURL(/login/);
  await page.goto("/app");
  await expect(page).toHaveURL(/login/);
  expect((await me.goto(link))!.status()).toBe(404);
  await phone.close();
  await other.close();
});

test("the landing page shows a conflict at once and can fix it without an account", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "1 of 12 goes over 90 days" })).toBeVisible();
  await page.getByRole("button", { name: /^Swap Mira Sand for/ }).first().click();
  await expect(page.getByRole("heading", { name: "Nobody goes over 90 days on these dates" })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("heading", { name: "1 of 12 goes over 90 days" })).toBeVisible();
});

test("the demo can be copied, changed and compared", async ({ page }) => {
  await openDemo(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1 of 12 goes over 90 days");
  await page.goto("/app/scenarios");
  await page.getByLabel("Name of the copy").fill("Arena later");
  await page.getByRole("button", { name: "Make copy" }).click();
  await page.waitForURL(/plan=/);
  await page.getByRole("button", { name: /^Move Winter/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nobody goes over 90 days on these dates");
  await page.waitForLoadState("networkidle");
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1 of 12 goes over 90 days");
  await page.goto("/app/scenarios");
  await expect(page.getByRole("table").first()).toContainText("Arena later");
});

test("a CSV of past trips is imported", async ({ page }) => {
  await signUp(page, "E2E Import");
  await page.goto("/app/import");
  const file = { name: "trips.csv", mimeType: "text/csv", buffer: Buffer.from(`name,entry_date,exit_date,country\nLena Test,${on(-60).iso},${on(-41).iso},DE\nLena Test,${on(-20).iso},${on(-11).iso},FR\n`) };
  await page.getByLabel("CSV file").setInputFiles(file);
  await expect(page.getByText("ready to save")).toBeVisible();
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByText("stays saved")).toBeVisible();
  await page.goto("/app/people");
  await expect(page.getByRole("link", { name: /Lena Test/ })).toBeVisible();
});
