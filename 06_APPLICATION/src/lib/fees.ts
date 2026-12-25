import { allocate } from "./money";

export type BudgetLine = { kind: "income" | "expense"; category: string; label: string; amount_cents: number };
export type Instalment = { id?: string; label: string; due_date: string; amount_cents: number };

export function budgetTotals(lines: BudgetLine[]) {
  const sum = (k: string) => lines.filter((l) => l.kind === k).reduce((a, l) => a + l.amount_cents, 0);
  const income = sum("income"),
    expense = sum("expense");
  return { income, expense, shortfall: Math.max(0, expense - income) };
}

/** Fee per family, rounded UP to a whole dollar so the team never under-collects. Overrides are taken off first. */
export function computeFee(lines: BudgetLine[], overrides: (number | null)[]) {
  const { shortfall } = budgetTotals(lines);
  const standard = overrides.filter((o) => o === null).length;
  const fixed = overrides.reduce<number>((a, o) => a + (o ?? 0), 0);
  const rest = Math.max(0, shortfall - fixed);
  const fee = standard ? Math.ceil(rest / standard / 100) * 100 : 0;
  return { fee, expected: fee * standard + fixed, shortfall, covered: fee * standard + fixed >= shortfall };
}

/** A family with a different fee pays the same proportions on the same dates. */
export const scaleInstalments = (plan: Instalment[], fee: number): Instalment[] => {
  const parts = allocate(
    fee,
    plan.map((p) => p.amount_cents),
  );
  return plan.map((p, i) => ({ ...p, amount_cents: parts[i]! }));
};

export type FamilyStatus = {
  fee: number;
  paid: number;
  owing: number;
  credit: number;
  behind: number;
  state: "paid" | "behind" | "on_track";
  next: { label: string; due_date: string; amount_cents: number } | null;
};

export function familyStatus(fee: number, paid: number, plan: Instalment[], today: string): FamilyStatus {
  const own = scaleInstalments(
    [...plan].sort((a, b) => a.due_date.localeCompare(b.due_date)),
    fee,
  );
  const due = own.filter((i) => i.due_date < today).reduce((a, i) => a + i.amount_cents, 0);
  const behind = Math.max(0, due - paid);
  let running = 0,
    next: FamilyStatus["next"] = null;
  for (const i of own) {
    running += i.amount_cents;
    if (running > paid && i.due_date >= today) {
      next = { label: i.label, due_date: i.due_date, amount_cents: Math.min(i.amount_cents, running - paid) };
      break;
    }
  }
  const owing = Math.max(0, fee - paid);
  return {
    fee,
    paid,
    owing,
    credit: Math.max(0, paid - fee),
    behind,
    state: owing === 0 ? "paid" : behind > 0 ? "behind" : "on_track",
    next,
  };
}

/** True when a new budget differs enough that families should approve it again. */
export const needsReapproval = (oldExpense: number, newExpense: number) =>
  oldExpense > 0 && Math.abs(newExpense - oldExpense) * 10 > oldExpense;

/** Share a season-end surplus in proportion to what each family paid. */
export const splitSurplus = (surplus: number, paid: number[]) =>
  allocate(
    Math.max(0, surplus),
    paid.map((p) => Math.max(0, p)),
  );
