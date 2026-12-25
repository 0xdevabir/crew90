import { COUNTRIES, COUNTRY_CODES, EARLIEST_DATE, isCountryCode, longDate, parseDay, tryParseDay, type CountryCode } from "../rules";
import { overlaps, stayError } from "../stay-check";
import { parseCsv } from "./parse";

export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 5000;
export const COLUMNS = ["name", "entry_date", "exit_date", "country", "note"] as const;
const NOTE_LENGTH = 200;

export type DateOrder = "dmy" | "mdy";
export type RowStatus = "valid" | "skipped" | "rejected";
export type ImportRow = {
  row: number;
  status: RowStatus;
  /** As written in the file, so the person can find the row. */
  written: { name: string; entry: string; exit: string; country: string };
  messages: string[];
  stay: { personId: string | null; name: string; country: CountryCode; from: string; to: string | null; note: string } | null;
};
export type ImportResult = { rows: ImportRow[]; needsOrder: boolean; ignoredColumns: string[]; error?: string };

export type ExistingPerson = { id: string; name: string; stays: { id: string; country: CountryCode; from: string; to: string | null }[] };

const NAMES = new Map<string, CountryCode>([
  ...COUNTRY_CODES.map((c) => [COUNTRIES[c].name.toLowerCase(), c] as const),
  ["uk", "GB"], ["great britain", "GB"], ["england", "GB"], ["scotland", "GB"], ["wales", "GB"], ["northern ireland", "GB"],
  ["czech republic", "CZ"], ["the netherlands", "NL"], ["holland", "NL"], ["republic of ireland", "IE"],
  ["schengen", "XS"], ["other", "ZZ"],
]);

export function readCountry(text: string): CountryCode | null {
  const code = text.trim().toUpperCase();
  return isCountryCode(code) ? code : (NAMES.get(text.trim().toLowerCase()) ?? null);
}

/** `null`: not a date. `"order"`: could be read two ways, so the person must choose. */
export function readDate(text: string, order: DateOrder | null): string | null | "order" {
  if (tryParseDay(text) !== null) return text;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (!m) return null;
  if (!order) return "order";
  const [day, month] = order === "dmy" ? [m[1]!, m[2]!] : [m[2]!, m[1]!];
  const iso = `${m[3]}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return tryParseDay(iso) === null ? null : iso;
}

export const sameName = (name: string) => name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
const stayKey = (person: string, s: { country: string; from: string; to: string | null }) => `${person}|${s.country}|${s.from}|${s.to ?? ""}`;

/** Reads the file and says what would happen to each row. Nothing is saved here. */
export function readImport(text: string, { order, today, people }: { order: DateOrder | null; today: string; people: ExistingPerson[] }): ImportResult {
  const none = { rows: [], needsOrder: false, ignoredColumns: [] };
  const [header, ...lines] = parseCsv(text);
  if (!header) return { ...none, error: "The file is empty." };
  const columns = header.cells.map((c) => c.toLowerCase().replace(/[\s-]+/g, "_"));
  const missing = (["name", "entry_date", "exit_date", "country"] as const).filter((c) => !columns.includes(c));
  if (missing.length) return { ...none, error: `The first row must name the columns. Missing: ${missing.join(", ")}.` };
  if (!lines.length) return { ...none, error: "The file has column names but no rows below them." };
  if (lines.length > MAX_ROWS) return { ...none, error: `The file has ${lines.length.toLocaleString("en-GB")} rows. The limit is ${MAX_ROWS.toLocaleString("en-GB")}. Split it into smaller files.` };
  const ignoredColumns = header.cells.filter((_, i) => !(COLUMNS as readonly string[]).includes(columns[i]!)).filter(Boolean);
  const at = Object.fromEntries(COLUMNS.map((c) => [c, columns.indexOf(c)])) as Record<(typeof COLUMNS)[number], number>;

  const byName = new Map<string, ExistingPerson[]>();
  for (const p of people) byName.set(sameName(p.name), [...(byName.get(sameName(p.name)) ?? []), p]);
  const known = new Set(people.flatMap((p) => p.stays.map((s) => stayKey(sameName(p.name), s))));
  let needsOrder = false;

  const rows = lines.map(({ row, cells }): ImportRow => {
    const cell = (c: (typeof COLUMNS)[number]) => (at[c] < 0 ? "" : (cells[at[c]] ?? ""));
    const written = { name: cell("name"), entry: cell("entry_date"), exit: cell("exit_date"), country: cell("country") };
    const messages: string[] = [];
    const end = (status: RowStatus, stay: ImportRow["stay"] = null): ImportRow => ({ row, status, written, messages, stay });

    const name = written.name.trim().replace(/\s+/g, " ");
    if (!name) messages.push("The name is missing.");
    else if (name.length > 60) messages.push("The name is longer than 60 characters.");
    const matches = byName.get(sameName(name)) ?? [];
    if (matches.length > 1) messages.push(`${matches.length} people are called ${name}. Rename one first.`);
    const country = readCountry(written.country);
    if (!country) messages.push(written.country ? `Country not recognised: ${written.country.slice(0, 40)}. Use the English name or two-letter code, or “Other” for a country outside Schengen.` : "The country is missing.");

    const read = (value: string, label: string) => {
      const date = readDate(value, order);
      if (date === "order") { needsOrder = true; messages.push(`Choose how to read ${value}.`); return null; }
      if (date === null) messages.push(value ? `${label} is not a date: ${value.slice(0, 20)}.` : `The ${label.toLowerCase()} is missing.`);
      return date;
    };
    let from = read(written.entry, "Entry date");
    const to = written.exit ? read(written.exit, "Exit date") : null;
    if (messages.length || !from || !country) return end("rejected");

    if (to && to >= from && to < EARLIEST_DATE) {
      messages.push(`Ended before ${longDate(parseDay(EARLIEST_DATE))}. Too old to matter to any count.`);
      return end("skipped");
    }
    if (from < EARLIEST_DATE && (to === null || to >= from)) {
      messages.push(`Cut to start on ${longDate(parseDay(EARLIEST_DATE))}, the first date Crew90 counts.`);
      from = EARLIEST_DATE;
    }
    const problem = stayError(from, to, today);
    if (problem) { messages.push(problem.message); return end("rejected"); }
    const key = stayKey(sameName(name), { country, from, to });
    if (known.has(key)) { messages.push("Already recorded."); return end("skipped"); }
    known.add(key);
    if (to === null) messages.push("No exit date. Saved as an open stay.");
    const note = cell("note");
    if (note.length > NOTE_LENGTH) messages.push(`The note was cut to ${NOTE_LENGTH} characters.`);
    if (!matches.length) messages.push("New person.");
    return end("valid", { personId: matches[0]?.id ?? null, name: matches[0]?.name ?? name, country, from, to, note: note.slice(0, NOTE_LENGTH) });
  });

  noteOverlaps(rows, byName, today);
  return { rows, needsOrder, ignoredColumns };
}

function noteOverlaps(rows: ImportRow[], byName: Map<string, ExistingPerson[]>, today: string) {
  const groups = new Map<string, ImportRow[]>();
  for (const r of rows) if (r.stay) groups.set(sameName(r.stay.name), [...(groups.get(sameName(r.stay.name)) ?? []), r]);
  for (const [name, group] of groups) {
    const existing = byName.get(name)?.[0]?.stays ?? [];
    const found = overlaps([...existing, ...group.map((r) => ({ id: `row ${r.row}`, from: r.stay!.from, to: r.stay!.to }))], today);
    for (const r of group) {
      const other = found.get(`row ${r.row}`);
      if (other) r.messages.push(`Overlaps ${other.startsWith("row ") ? other : "a stay already recorded"}. Shared days count once.`);
    }
  }
}
