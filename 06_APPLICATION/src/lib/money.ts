/** All money is whole cents. Never use floating-point dollars for arithmetic. */
export const MAX_CENTS = 100_000_000; // $1,000,000

export function parseMoney(input: string): number | null {
  let s = input.trim().replace(/[\s$]/g, "").replace(/^CAD?/i, "");
  let sign = 1;
  if (/^\(.*\)$/.test(s)) {
    sign = -1;
    s = s.slice(1, -1);
  }
  if (/^[-−+]/.test(s)) {
    if (s[0] !== "+") sign = -1;
    s = s.slice(1).replace(/^\$/, "");
  }
  if (/^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/.test(s)) s = s.replace(/,/g, "");
  else if (/^\d+,\d{2}$/.test(s))
    s = s.replace(",", "."); // French Canadian decimals
  else if (!/^\.\d{1,2}$/.test(s)) return null;
  const [d = "0", c = ""] = s.split(".");
  const cents = Number(d || "0") * 100 + Number(c.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents > MAX_CENTS) return null;
  return cents === 0 ? 0 : sign * cents;
}

const fmt = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", currencyDisplay: "narrowSymbol" });
export const money = (cents: number) => fmt.format(cents / 100).replace("-", "−");
export const plainMoney = (cents: number) => (cents / 100).toFixed(2);

/** Split a total by weights so the parts always add up to the total. */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (left <= 0) break;
    out[i]!++;
    left--;
  }
  return out;
}
