import { addDays } from "./rules";

export type IcsEvent = { uid: string; title: string; text: string; /** ISO date */ day: string };

const escape = (text: string) => text.replace(/([\\;,])/g, "\\$1").replace(/\r\n|\r|\n/g, "\\n");

/** Lines longer than 75 bytes go on in the next one, which starts with a space. Never splits a character. */
export function fold(line: string): string {
  const parts: string[] = [];
  let part = "";
  let size = 0;
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length;
    if (size + bytes > 75) {
      parts.push(part);
      part = " ";
      size = 1;
    }
    part += char;
    size += bytes;
  }
  return [...parts, part].join("\r\n");
}

/** A calendar of all-day events. The end of an all-day event is the day after it. */
export function writeIcs(name: string, about: string, events: IcsEvent[], now: Date): string {
  const compact = (iso: string) => iso.replaceAll("-", "");
  const stamp = `${compact(now.toISOString().slice(0, 19)).replaceAll(":", "")}Z`;
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Crew90//Crew90//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${escape(name)}`, `X-WR-CALDESC:${escape(about)}`,
    ...events.flatMap((e) => [
      "BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(e.day)}`, `DTEND;VALUE=DATE:${compact(addDays(e.day, 1))}`,
      `SUMMARY:${escape(e.title)}`, `DESCRIPTION:${escape(e.text)}`, "TRANSP:TRANSPARENT", "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
