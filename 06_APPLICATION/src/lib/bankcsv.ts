import Papa from "papaparse";
import { parseMoney } from "./money";
import { isIsoDate } from "./dates";

export type BankRow = { date: string; description: string; amount_cents: number; fingerprint: string };
export type ParseResult = { ok: true; rows: BankRow[]; skipped: number; dateNote: string | null } | { ok: false; error: string };
export const MAX_ROWS = 2000;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const iso = (y: number, m: number, d: number) => {
  const s = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return isIsoDate(s) ? s : null;
};

export function parseDate(raw: string, dayFirst: boolean): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/);
  if (m) return iso(+m[1]!, +m[2]!, +m[3]!);
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return iso(+m[1]!, +m[2]!, +m[3]!);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/);
  if (m) {
    const y = +m[3]! < 100 ? 2000 + +m[3]! : +m[3]!;
    return dayFirst ? iso(y, +m[2]!, +m[1]!) : iso(y, +m[1]!, +m[2]!);
  }
  m = s.match(/^(\d{1,2})[- ]([A-Za-z]{3})[a-z]*\.?[- ,]+(\d{4})$/);
  if (m) return iso(+m[3]!, MONTHS.indexOf(m[2]!.toLowerCase()) + 1, +m[1]!);
  m = s.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/);
  if (m) return iso(+m[3]!, MONTHS.indexOf(m[1]!.toLowerCase()) + 1, +m[2]!);
  return null;
}

/** Hide account and card numbers before anything is stored. */
export const maskNumbers = (s: string) =>
  s
    .replace(/\d[\d -]{4,}\d/g, (x) => (x.replace(/\D/g, "").length >= 6 ? "••" + x.replace(/\D/g, "").slice(-3) : x))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);

const isDateCell = (c: string) => !!(parseDate(c, true) || parseDate(c, false));

export function parseBankCsv(text: string, opts: { dayFirst?: boolean } = {}): ParseResult {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, "").trim(), { skipEmptyLines: "greedy" });
  const grid = parsed.data.map((r) => r.map((c) => String(c ?? "").trim()));
  if (!grid.length) return { ok: false, error: "The file is empty. Download the CSV again from your bank and try once more." };
  if (grid.length > MAX_ROWS + 20) return { ok: false, error: `The file has more than ${MAX_ROWS} rows. Export a shorter date range.` };

  // Find a header in the first 15 rows, because some banks print account details first.
  let head = -1;
  const has = (c: string, re: RegExp) => re.test(c.toLowerCase());
  const DATE = /\bdate\b|^date/,
    DESC = /desc|details|payee|memo|narrative|transaction$/,
    OUT = /debit|withdraw|money out|paid out|retrait|débit/,
    IN = /credit|deposit|money in|paid in|dépôt|crédit/,
    AMT = /amount|cad\$|montant|^cad$/;
  for (let i = 0; i < Math.min(15, grid.length); i++) {
    const r = grid[i]!;
    if (r.some((c) => has(c, DATE)) && r.some((c) => has(c, AMT) || has(c, OUT) || has(c, IN)) && !r.some(isDateCell)) {
      head = i;
      break;
    }
  }

  let dateCol: number,
    descCols: number[],
    outCol = -1,
    inCol = -1,
    amtCol = -1,
    body: string[][];
  if (head >= 0) {
    const h = grid[head]!;
    body = grid.slice(head + 1);
    dateCol = h.findIndex((c) => has(c, DATE));
    const numeric = (i: number) => body.some((r) => parseMoney(r[i] ?? "") !== null);
    amtCol = h.findIndex((c, i) => has(c, AMT) && !has(c, OUT) && !has(c, IN) && numeric(i));
    if (amtCol < 0) {
      outCol = h.findIndex((c, i) => has(c, OUT) && numeric(i));
      inCol = h.findIndex((c, i) => has(c, IN) && numeric(i));
    }
    descCols = h.flatMap((c, i) => (has(c, DESC) && i !== dateCol && !has(c, DATE) ? [i] : []));
  } else {
    // No header (TD style): date, description, money out, money in, balance.
    body = grid;
    const r = grid.find((x) => x.some(isDateCell)) ?? [];
    dateCol = r.findIndex(isDateCell);
    const text = r.findIndex((c, i) => i !== dateCol && /[A-Za-z]{2}/.test(c) && !isDateCell(c));
    descCols = text >= 0 ? [text] : [];
    if (dateCol >= 0 && text >= 0) {
      const rest = r.length - text - 1;
      if (rest >= 3) {
        outCol = text + 1;
        inCol = text + 2;
      } else if (rest >= 1) amtCol = text + 1;
    }
  }
  if (dateCol < 0 || (amtCol < 0 && outCol < 0 && inCol < 0))
    return {
      ok: false,
      error: "We could not find the date and amount columns. Use the CSV (spreadsheet) export from your bank, not a PDF or a copied page.",
    };

  // Slash dates are ambiguous. Any part above 12 settles it.
  const parts = body.map((r) => (r[dateCol] ?? "").match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}$/)).filter((x) => x !== null);
  const dayProof = parts.some((p) => +p[1]! > 12),
    monthProof = parts.some((p) => +p[2]! > 12);
  if (dayProof && monthProof)
    return { ok: false, error: "The dates in this file use two different orders, so we cannot read them safely." };
  const dayFirst = dayProof || (!monthProof && !!opts.dayFirst);
  const dateNote =
    parts.length && !dayProof && !monthProof
      ? `Dates were read as ${dayFirst ? "day/month/year" : "month/day/year"}. If that is wrong, remove this import and choose the other order.`
      : null;

  const rows: BankRow[] = [];
  let skipped = 0;
  const seen = new Map<string, number>();
  for (const r of body) {
    const date = parseDate(r[dateCol] ?? "", dayFirst);
    let amount: number | null;
    if (amtCol >= 0) amount = parseMoney(r[amtCol] ?? "");
    else {
      const o = outCol >= 0 ? parseMoney(r[outCol] ?? "") : null,
        i = inCol >= 0 ? parseMoney(r[inCol] ?? "") : null;
      amount = o === null && i === null ? null : Math.abs(i ?? 0) - Math.abs(o ?? 0);
    }
    if (!date || !amount) {
      skipped++;
      continue;
    }
    const description =
      maskNumbers(
        descCols
          .map((c) => r[c] ?? "")
          .filter(Boolean)
          .join(" "),
      ) || "No description";
    // Two identical payments on one day are both real, so number them. Re-importing gives the same numbers.
    const key = `${date}|${amount}|${description.toLowerCase()}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    rows.push({ date, description, amount_cents: amount, fingerprint: `${key}|${n}` });
  }
  if (!rows.length)
    return { ok: false, error: "We found the columns but no transactions we could read. Check that the file has dated rows with amounts." };
  return { ok: true, rows, skipped, dateNote };
}
