import { describe, expect, it } from "vitest";
import { allocate, money, parseMoney } from "@/lib/money";
import { computeFee, familyStatus, needsReapproval, scaleInstalments, splitSurplus } from "@/lib/fees";
import { balance, reconcile, type Txn } from "@/lib/ledger";
import { isIsoDate, monthEnd } from "@/lib/dates";
import { csvCell } from "@/lib/csvout";

describe("money", () => {
  it.each([
    ["12", 1200],
    ["$1,234.5", 123450],
    ["-40.00", -4000],
    ["-$5", -500],
    ["(5.25)", -525],
    ["12,50", 1250],
    [".5", 50],
    ["1 234.00", 123400],
    ["0", 0],
  ])("parses %s", (s, c) => expect(parseMoney(s)).toBe(c));
  it.each(["", "abc", "1.234", "1,23,4", "1e5", "--5", "99999999999", "NaN"])("rejects %s", (s) => expect(parseMoney(s)).toBeNull());
  it("formats", () => expect(money(-123456)).toBe("−$1,234.56"));
  it("never loses a cent", () => {
    for (let t = 0; t < 500; t++) {
      const w = [3, 7, 1, 11].slice(0, 1 + (t % 4));
      const p = allocate(t, w);
      expect(p.reduce((a, b) => a + b, 0)).toBe(t);
      expect(p.every((x) => x >= 0)).toBe(true);
    }
  });
});

const E = (amount_cents: number, kind: "income" | "expense" = "expense") => ({ kind, category: "x", label: "x", amount_cents });
describe("fees", () => {
  it("rounds up so the budget is covered", () =>
    expect(computeFee([E(1000000), E(150000, "income")], Array(17).fill(null))).toMatchObject({
      fee: 50000,
      expected: 850000,
      covered: true,
    }));
  it("rounds an uneven split up to a dollar", () => expect(computeFee([E(100000)], [null, null, null]).fee).toBe(33400));
  it("takes overrides off first", () =>
    expect(computeFee([E(100000)], [20000, null, null])).toMatchObject({ fee: 40000, expected: 100000 }));
  it("reports a gap when every family has an override", () => expect(computeFee([E(100000)], [20000]).covered).toBe(false));
  it("is zero with no families or a surplus budget", () => {
    expect(computeFee([E(100)], []).fee).toBe(0);
    expect(computeFee([E(100), E(500, "income")], [null]).fee).toBe(0);
  });
  const plan = [
    { label: "1", due_date: "2026-10-01", amount_cents: 30000 },
    { label: "2", due_date: "2026-12-01", amount_cents: 20000 },
  ];
  it("scales a plan exactly", () => expect(scaleInstalments(plan, 33333).map((i) => i.amount_cents)).toEqual([20000, 13333]));
  it("is not behind on the due date itself", () => expect(familyStatus(50000, 0, plan, "2026-10-01").state).toBe("on_track"));
  it("is behind the day after", () =>
    expect(familyStatus(50000, 10000, plan, "2026-10-02")).toMatchObject({
      state: "behind",
      behind: 20000,
      next: { amount_cents: 20000 },
    }));
  it("reduces the next payment by an early payment", () =>
    expect(familyStatus(50000, 35000, plan, "2026-11-01").next?.amount_cents).toBe(15000));
  it("shows credit when overpaid", () =>
    expect(familyStatus(50000, 51000, plan, "2027-01-01")).toMatchObject({ state: "paid", credit: 1000, owing: 0, next: null }));
  it("flags only changes above 10%", () => {
    expect(needsReapproval(1000, 1100)).toBe(false);
    expect(needsReapproval(1000, 1101)).toBe(true);
    expect(needsReapproval(1000, 899)).toBe(true);
  });
  it("splits a surplus by what was paid", () => {
    expect(splitSurplus(1000, [300, 100, 0])).toEqual([750, 250, 0]);
    expect(splitSurplus(-5, [1])).toEqual([0]);
  });
});

const T = (p: Partial<Txn>): Txn => ({
  id: "x",
  kind: "expense",
  category: "Other",
  description: "",
  amount_cents: 0,
  date: "2026-10-05",
  family_id: null,
  status: "posted",
  cash: true,
  cleared_on: null,
  group_id: null,
  ...p,
});
describe("ledger", () => {
  it("ignores void, pending and rejected", () =>
    expect(
      balance(1000, [
        T({ kind: "income", amount_cents: 500 }),
        T({ amount_cents: 100, status: "void" }),
        T({ amount_cents: 100, status: "pending" }),
        T({ amount_cents: 100, status: "rejected" }),
      ]),
    ).toBe(1500));
  it("reconciles with outstanding items", () => {
    const t = [
      T({ kind: "income", amount_cents: 5000, cleared_on: "2026-10-06" }),
      T({ amount_cents: 1200 }),
      T({ kind: "income", amount_cents: 700 }),
    ];
    expect(reconcile(0, t, "2026-10-31", 5000)).toMatchObject({ book: 4500, inTransit: 700, outstanding: 1200, difference: 0 });
    expect(reconcile(0, t, "2026-10-31", 4900).difference).toBe(-100);
  });
  it("treats items cleared after month end as outstanding", () =>
    expect(
      reconcile(0, [T({ kind: "income", amount_cents: 500, date: "2026-10-31", cleared_on: "2026-11-02" })], "2026-10-31", 0).difference,
    ).toBe(0));
  it("keeps non-cash credits out of the outstanding list", () =>
    expect(
      reconcile(0, [T({ amount_cents: 300, cash: false }), T({ kind: "income", amount_cents: 300, cash: false })], "2026-10-31", 0),
    ).toMatchObject({ difference: 0, items: [] }));
});
it("validates dates", () => {
  expect(isIsoDate("2026-02-30")).toBe(false);
  expect(monthEnd("2028-02")).toBe("2028-02-29");
});
it("neutralises spreadsheet formulas", () => {
  expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
  expect(csvCell("-12.50")).toBe("-12.50");
  expect(csvCell('a,"b')).toBe('"a,""b"');
});
