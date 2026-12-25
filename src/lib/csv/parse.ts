/** Reads comma, semicolon or tab separated text, with quotes, into rows of cells. Blank lines are left out. */
export function parseCsv(text: string): { row: number; cells: string[] }[] {
  const source = text.replace(/^\uFEFF/, "");
  const delimiter = guessDelimiter(source);
  const out: { row: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let row = 1;
  const endCell = () => { cells.push(cell.trim()); cell = ""; };
  const endRow = () => {
    endCell();
    if (cells.some(Boolean)) out.push({ row, cells });
    cells = [];
    row++;
  };
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === delimiter) endCell();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && source[i + 1] === "\n") i++;
      endRow();
    } else cell += c;
  }
  if (cell || cells.length) endRow();
  return out;
}

function guessDelimiter(text: string): string {
  const first = text.split(/\r\n|\r|\n/).find((l) => l.trim()) ?? "";
  const n = (d: string) => first.split(d).length;
  return [";", "\t"].reduce((best, d) => (n(d) > n(best) ? d : best), ",");
}

/** Excel often saves in an older encoding, so text that is not UTF-8 is read that way. */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
