import { daysBetween } from "./dates";

export type MatchFamily = { id: string; label: string; aliases: string[]; owing: number; expected: number[] };
export type OpenTxn = {
  id: string;
  kind: "income" | "expense";
  amount_cents: number;
  date: string;
  description: string;
  family_id: string | null;
};
export type Suggestion =
  | { type: "family"; family_id: string; confidence: "high" | "medium"; reason: string }
  | { type: "existing"; txn_id: string; confidence: "high" | "medium"; reason: string }
  | { type: "unsure"; candidates: string[]; reason: string }
  | { type: "none"; reason: string };

export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const NOISE = new Set(
  "interac e transfer etransfer etrf etfr trf email money transfert virement autodeposit auto deposit deposits received recu sent send from de payment pymt credit memo mobile online banking request fulfilled no description the family famille and ref cancel".split(
    " ",
  ),
);

/** The part of a bank description that may be a sender's name. */
export const senderName = (desc: string) =>
  normalize(desc)
    .split(" ")
    .filter((w) => w.length > 1 && !NOISE.has(w) && !/\d/.test(w))
    .join(" ");

const hasPhrase = (hay: string, needle: string) => needle.length > 2 && ` ${hay} `.includes(` ${needle} `);

export function suggest(
  row: { amount_cents: number; description: string; date: string },
  families: MatchFamily[],
  open: OpenTxn[],
): Suggestion {
  const kind = row.amount_cents > 0 ? "income" : "expense";
  const abs = Math.abs(row.amount_cents);
  const text = normalize(row.description);

  // 1. Who does the name point to?
  const named = families
    .map((f) => {
      if (f.aliases.some((a) => hasPhrase(text, normalize(a)))) return { f, score: 3 };
      const words = normalize(f.label)
        .split(" ")
        .filter((w) => w.length > 2 && !NOISE.has(w));
      return { f, score: words.some((w) => hasPhrase(text, w)) ? 2 : 0 };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const top = named[0],
    tied = top ? named.filter((n) => n.score === top.score) : [];

  // 2. Was it already typed into the ledger? Prevents duplicates.
  const dupes = open.filter((t) => t.kind === kind && t.amount_cents === abs && Math.abs(daysBetween(t.date, row.date)) <= 14);
  if (kind === "income" && tied.length === 1) {
    const mine = dupes.filter((t) => t.family_id === top!.f.id);
    if (mine.length)
      return {
        type: "existing",
        txn_id: mine[0]!.id,
        confidence: "high",
        reason: `Already in your ledger for ${top!.f.label}, same amount`,
      };
  } else if (dupes.length === 1)
    return { type: "existing", txn_id: dupes[0]!.id, confidence: "medium", reason: "Same amount as an entry already in your ledger" };
  else if (dupes.length > 1 && !named.length)
    return { type: "none", reason: `${dupes.length} ledger entries have this amount. Choose the right one` };
  if (kind === "expense") return { type: "none", reason: "Not in your ledger yet. Choose a category" };

  if (tied.length === 1)
    return {
      type: "family",
      family_id: top!.f.id,
      confidence: "high",
      reason: top!.score === 3 ? "Sender name matches" : "Family name appears in the description",
    };
  const fits = (f: MatchFamily) => f.expected.includes(abs) || f.owing === abs;
  if (tied.length > 1) {
    const both = tied.filter((t) => fits(t.f));
    if (both.length === 1)
      return {
        type: "family",
        family_id: both[0]!.f.id,
        confidence: "medium",
        reason: "Several families share this name; only one owes this amount",
      };
    return { type: "unsure", candidates: tied.map((t) => t.f.id), reason: "More than one family matches this name" };
  }
  // 3. No name. Amount alone is weak evidence, so it is never "high".
  const amount = families.filter(fits);
  if (amount.length === 1)
    return {
      type: "family",
      family_id: amount[0]!.id,
      confidence: "medium",
      reason: "No name found, but only this family owes this exact amount",
    };
  if (amount.length > 1)
    return { type: "unsure", candidates: amount.map((f) => f.id), reason: `No name found, and ${amount.length} families owe this amount` };
  return { type: "none", reason: "No family matches. Choose one, or record it as other income" };
}
