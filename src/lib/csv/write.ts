/** Text a spreadsheet would run as a formula gets a leading quote mark, so it stays text. */
export const safeCell = (text: string) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);

/** Rows of cells as a CSV file that Excel, Numbers and Google Sheets all read. */
export function writeCsv(rows: (string | number | null)[][]): string {
  const cell = (value: string | number | null) => {
    if (value === null) return "";
    if (typeof value === "number") return String(value);
    const text = safeCell(value);
    return /[",;\t\r\n]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text;
  };
  // The mark at the start tells Excel that the file is UTF-8.
  return `\uFEFF${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}
