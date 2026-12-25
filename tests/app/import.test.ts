import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { decodeText, parseCsv } from "@/lib/csv/parse";
import { MAX_ROWS, readCountry, readDate, readImport, type ExistingPerson } from "@/lib/csv/read-import";
import { t } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { evaluateOne, personInput } from "@/lib/plan";
import { DEFAULT_CONFIG } from "@/lib/rules";
import { addPerson } from "@/lib/services/people";
import { loadPerson, loadPlan } from "@/lib/services/plan";
import { addStay, deleteStay, previewImport, saveImport, updateStay, type StayInput } from "@/lib/services/stays";
import { overlaps, stayError } from "@/lib/stay-check";
import { testDb, testWorkspace } from "./db";

const TODAY = "2027-03-01";
const settings = { today: TODAY, margin: 5, config: DEFAULT_CONFIG };
const read = (text: string, people: ExistingPerson[] = [], order: "dmy" | "mdy" | null = null) => readImport(text, { order, today: TODAY, people });
const HEAD = "name,entry_date,exit_date,country,note\n";

describe("CSV text", () => {
  it("reads quotes, line breaks in cells, CRLF, a byte order mark and blank lines", () => {
    expect(parseCsv('\uFEFFname,note\r\n"Sand, Mira","said ""ok""\nthen left"\r\n\r\n,\r\nTom,x')).toEqual([
      { row: 1, cells: ["name", "note"] },
      { row: 2, cells: ["Sand, Mira", 'said "ok"\nthen left'] },
      { row: 5, cells: ["Tom", "x"] },
    ]);
  });
  it("finds semicolons and tabs", () => {
    expect(parseCsv("a;b\n1,5;2")[1]!.cells).toEqual(["1,5", "2"]);
    expect(parseCsv("a\tb\n1\t2")[1]!.cells).toEqual(["1", "2"]);
  });
  it("reads files Excel saved in an older encoding", () => {
    expect(decodeText(new Uint8Array([0x5a, 0x6f, 0xeb]))).toBe("Zoë");
    expect(decodeText(new TextEncoder().encode("Zoë"))).toBe("Zoë");
  });
});

describe("cells", () => {
  it("reads countries by code, name and common other names", () => {
    expect([readCountry("de"), readCountry("Germany"), readCountry("UK"), readCountry("Czech Republic"), readCountry("Atlantis"), readCountry("toString")]).toEqual(["DE", "DE", "GB", "CZ", null, null]);
  });
  it("never guesses the order of day and month", () => {
    expect(readDate("2027-03-04", null)).toBe("2027-03-04");
    expect(readDate("03/04/2027", null)).toBe("order");
    expect(readDate("3.4.2027", "dmy")).toBe("2027-04-03");
    expect(readDate("03/04/2027", "mdy")).toBe("2027-03-04");
    expect(readDate("25/12/2026", "mdy")).toBeNull();
    expect(readDate("29/02/2027", "dmy")).toBeNull();
    expect(readDate("soon", null)).toBeNull();
  });
});

describe("preview", () => {
  it("sorts a mixed file into valid, skipped and rejected with reasons", () => {
    const { rows } = read(HEAD + [
      "Mira,2026-09-03,2026-09-19,Germany,Tour",
      "Mira,2026-10-11,2026-10-02,FR,",
      "Mira,2024-01-01,2024-02-01,FR,",
      "Mira,2024-12-20,2025-01-10,FR,",
      ",2026-10-01,2026-10-02,FR,",
      "Tom,2026-10-01,2026-10-02,Atlantis,",
      "Tom,2026-02-30,2026-03-02,ES,",
      "Tom,2027-02-20,,ES,",
      "Tom,2027-04-20,,ES,",
      "Mira,2026-09-03,2026-09-19,DE,again",
    ].join("\n"));
    expect(rows.map((r) => r.status)).toEqual(["valid", "rejected", "skipped", "valid", "rejected", "rejected", "rejected", "valid", "rejected", "skipped"]);
    expect(rows[1]!.messages[0]).toMatch(/exit date is before/);
    expect(rows[2]!.messages[0]).toMatch(/Ended before 1 January 2025|Ended before 1 Jan 2025/);
    expect(rows[3]!.stay).toMatchObject({ from: "2025-01-01", to: "2025-01-10" });
    expect(rows[5]!.messages[0]).toMatch(/Atlantis/);
    expect(rows[7]!.stay!.to).toBeNull();
    expect(rows[9]!.messages[0]).toBe("Already recorded.");
  });
  it("asks for the date order once and rejects nothing for good", () => {
    const text = HEAD + "Mira,03/04/2026,05/04/2026,FR,";
    expect(read(text)).toMatchObject({ needsOrder: true });
    expect(read(text, [], "dmy").rows[0]!.stay).toMatchObject({ from: "2026-04-03", to: "2026-04-05" });
    expect(read(text, [], "mdy").rows[0]!.stay).toMatchObject({ from: "2026-03-04", to: "2026-05-04" });
  });
  it("names missing columns and too many rows", () => {
    expect(read("name,country\nMira,FR").error).toMatch(/entry_date, exit_date/);
    expect(read("").error).toMatch(/empty/);
    expect(read(HEAD).error).toMatch(/no rows/);
    const row = "Mira,2026-09-03,2026-09-19,Germany,\n";
    expect(read(HEAD + row.repeat(MAX_ROWS)).error).toBeUndefined();
    expect(read(HEAD + row.repeat(MAX_ROWS + 1)).error).toMatch(/limit is 5,000/);
  });
  it("notes overlaps but keeps the rows, and ignores a shared travel day", () => {
    const { rows } = read(HEAD + "Mira,2026-09-03,2026-09-19,DE,\nMira,2026-09-19,2026-09-25,FR,\nMira,2026-09-10,2026-09-12,AT,");
    expect(rows.every((r) => r.status === "valid")).toBe(true);
    expect(rows[1]!.messages.join()).not.toMatch(/Overlaps/);
    expect(rows[2]!.messages.join()).toMatch(/Overlaps row 2/);
  });
  it("refuses to pick between two people with one name", () => {
    const twins = [{ id: "1", name: "Mira", stays: [] }, { id: "2", name: "mira", stays: [] }];
    expect(read(HEAD + "Mira,2026-09-03,2026-09-19,DE,", twins).rows[0]!.messages[0]).toMatch(/2 people are called Mira/);
  });
});

describe("overlaps", () => {
  const s = (id: string, from: string, to: string | null) => ({ id, from, to });
  it("finds a stay inside a long one even with another between them", () => {
    const found = overlaps([s("a", "2026-01-01", "2026-03-01"), s("b", "2026-01-05", "2026-01-06"), s("c", "2026-02-01", "2026-02-02")], TODAY);
    expect([found.get("a"), found.get("b"), found.get("c")]).toEqual(["b", "a", "a"]);
  });
  it("treats an open stay as lasting until today", () => {
    expect(overlaps([s("a", "2027-02-01", null), s("b", "2027-02-20", "2027-02-22")], TODAY).size).toBe(2);
  });
});

describe("saved stays", async () => {
  const db = await testDb();
  const mine = await testWorkspace(db);
  const other = await testWorkspace(db);
  const stay: StayInput = { country: "FR", from: "2026-09-03", to: "2026-09-19", source: "ticket", note: "" };
  const person = (name: string) => addPerson(mine, { displayName: name, role: null, entryBasis: "visa_free", visaDays: null });
  const label = async (id: string) => evaluateOne(personInput((await loadPerson(mine, id)).person, []), settings);

  it("a file saves only its valid rows, and importing it again adds nothing", async () => {
    const mira = await person("Mira Sand");
    const text = HEAD + "mira  sand,2026-09-03,2026-09-19,Germany,Tour\nMira Sand,2026-10-11,2026-10-02,FR,\nTom Okafor,2027-02-20,,Spain,Still there\n";
    expect(await saveImport(mine, TODAY, text, null, "ees_check")).toEqual({ stays: 2, people: 2, newPeople: 1 });
    expect((await loadPerson(mine, mira)).stays).toMatchObject([{ country: "DE", source: "ees_check", estimated: false, note: "Tour" }]);
    const plan = await loadPlan(mine, settings);
    expect(plan.people.find((p) => p.name === "Tom Okafor")).toMatchObject({ entryBasis: "unknown", stays: [{ country: "ES", to: null }] });
    const again = await previewImport(mine, TODAY, text, null);
    expect(again.rows.map((r) => r.status)).toEqual(["skipped", "rejected", "skipped"]);
    await expect(saveImport(mine, TODAY, text, null, "ticket")).rejects.toThrow(/nothing new/);
    expect((await loadPlan(mine, settings)).people.flatMap((p) => p.stays)).toHaveLength(2);
    expect((await loadPlan(other, settings)).people).toHaveLength(0);
  });

  it("saves the largest file allowed", async () => {
    const lines = Array.from({ length: MAX_ROWS }, (_, i) => `Person ${i % 50},${2025 + (i % 2)}-0${1 + (i % 9)}-${String(1 + (i % 28)).padStart(2, "0")},${2025 + (i % 2)}-0${1 + (i % 9)}-28,DE,${i}`);
    const { rows } = await previewImport(other, TODAY, HEAD + lines.join("\n"), null);
    const valid = rows.filter((r) => r.status === "valid").length;
    expect((await saveImport(other, TODAY, HEAD + lines.join("\n"), null, "ticket")).stays).toBe(valid);
  });

  it("estimated dates and open stays give Check, with the reason", async () => {
    const id = await person("Guess");
    const stayId = await addStay(mine, TODAY, id, { ...stay, source: "estimate" });
    expect((await label(id)).checks.map((c) => c.code)).toEqual(["estimate"]);
    await updateStay(mine, TODAY, id, stayId, stay);
    expect((await label(id)).label).toBe("clear");
    await updateStay(mine, TODAY, id, stayId, { ...stay, to: null });
    expect((await label(id)).checks.map((c) => c.code)).toContain("open_stay");
    await deleteStay(mine, id, stayId);
    expect((await loadPerson(mine, id)).stays).toHaveLength(0);
  });

  it("refuses dates that make no sense", async () => {
    const id = await person("Strict");
    await expect(addStay(mine, TODAY, id, { ...stay, to: "2026-09-01" })).rejects.toMatchObject({ field: "to" });
    await expect(addStay(mine, TODAY, id, { ...stay, from: "2027-05-01", to: null })).rejects.toMatchObject({ field: "to" });
    expect(stayError("2024-12-31", "2025-01-03", TODAY)).toMatchObject({ field: "from" });
    expect(stayError("2025-01-01", "2029-01-03", TODAY)).toMatchObject({ field: "to" });
  });

  it("another workspace cannot reach a stay", async () => {
    const id = await person("Private");
    const stayId = await addStay(mine, TODAY, id, stay);
    const stranger = await addPerson(other, { displayName: "Theirs", role: null, entryBasis: "visa_free", visaDays: null });
    await expect(addStay(other, TODAY, id, stay)).rejects.toThrow(NotFoundError);
    await expect(updateStay(other, TODAY, stranger, stayId, stay)).rejects.toThrow(NotFoundError);
    await expect(deleteStay(other, stranger, stayId)).rejects.toThrow(NotFoundError);
    await expect(deleteStay(other, id, stayId)).rejects.toThrow(NotFoundError);
    expect(await db.select().from(t.stays).where(eq(t.stays.id, stayId))).toHaveLength(1);
  });
});
