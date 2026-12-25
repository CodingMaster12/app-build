export type Txn = {
  id: string;
  kind: "income" | "expense";
  category: string;
  description: string;
  amount_cents: number;
  date: string;
  family_id: string | null;
  status: "posted" | "pending" | "rejected" | "void";
  cash: boolean;
  cleared_on: string | null;
  group_id: string | null;
};
export const EXPENSE_CATEGORIES = [
  "Ice or facility rental",
  "Tournaments",
  "Officials",
  "Uniforms and equipment",
  "Coaching and training",
  "Travel",
  "Team events",
  "Bank and admin",
  "Other",
] as const;
export const INCOME_CATEGORIES = ["Team fees", "Fundraising", "Sponsorship", "Other income"] as const;
export const TEAM_FEES = "Team fees";

const signed = (t: Txn) => (t.kind === "income" ? t.amount_cents : -t.amount_cents);
const posted = (txns: Txn[], upTo?: string) => txns.filter((t) => t.status === "posted" && (!upTo || t.date <= upTo));

export const balance = (opening: number, txns: Txn[], upTo?: string) => posted(txns, upTo).reduce((a, t) => a + signed(t), opening);
export const familyPaid = (txns: Txn[], familyId: string) =>
  posted(txns)
    .filter((t) => t.kind === "income" && t.family_id === familyId)
    .reduce((a, t) => a + t.amount_cents, 0);
export const pendingTotal = (txns: Txn[]) =>
  txns.filter((t) => t.status === "pending" && t.kind === "expense").reduce((a, t) => a + t.amount_cents, 0);

export function byCategory(txns: Txn[], kind: "income" | "expense", from?: string, to?: string) {
  const m = new Map<string, number>();
  for (const t of posted(txns, to))
    if (t.kind === kind && (!from || t.date >= from)) m.set(t.category, (m.get(t.category) ?? 0) + t.amount_cents);
  return m;
}

/**
 * Standard bank reconciliation: statement balance, plus deposits the bank has not shown yet,
 * minus payments the bank has not shown yet, should equal the ledger balance.
 */
export function reconcile(opening: number, txns: Txn[], asOf: string, statement: number) {
  const open = posted(txns, asOf).filter((t) => t.cash && (!t.cleared_on || t.cleared_on > asOf));
  const inTransit = open.filter((t) => t.kind === "income").reduce((a, t) => a + t.amount_cents, 0);
  const outstanding = open.filter((t) => t.kind === "expense").reduce((a, t) => a + t.amount_cents, 0);
  const book = balance(opening, txns, asOf);
  const adjusted = statement + inTransit - outstanding;
  return { book, adjusted, inTransit, outstanding, difference: adjusted - book, items: open };
}
