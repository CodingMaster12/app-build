import "server-only";
import { randomUUID } from "node:crypto";
import { one, tx } from "./db";
import { newToken } from "./auth";
import { UserError } from "./errors";
import { addDays, monthEnd, today } from "@/lib/dates";
import { allocate, plainMoney } from "@/lib/money";
import { computeFee, budgetTotals, type BudgetLine } from "@/lib/fees";

const NAMES = [
  "Abara",
  "Bouchard",
  "Chen",
  "Desrosiers",
  "Eklund",
  "Fontaine",
  "Gill",
  "Hartley",
  "Ibrahim",
  "Jansen",
  "Kowalski",
  "Lee (blue)",
  "Lee (white)",
  "Moreau",
  "Nair",
  "Okafor",
  "Petrov",
];
const LINES: BudgetLine[] = [
  { kind: "expense", category: "Ice or facility rental", label: "Extra practice ice, 20 hours", amount_cents: 480000 },
  { kind: "expense", category: "Tournaments", label: "Three tournaments", amount_cents: 435000 },
  { kind: "expense", category: "Officials", label: "Exhibition game referees", amount_cents: 60000 },
  { kind: "expense", category: "Uniforms and equipment", label: "Socks, pucks, first-aid kit", amount_cents: 85000 },
  { kind: "expense", category: "Team events", label: "Season wind-up", amount_cents: 70000 },
  { kind: "income", category: "Fundraising", label: "Bottle drive", amount_cents: 120000 },
  { kind: "income", category: "Sponsorship", label: "Local sponsor", amount_cents: 100000 },
];
/** Invented people and numbers. The first payment was due 62 days ago so the season always looks mid-way. */
export async function createSample(userId: string) {
  if (await one("select 1 from members m join teams t on t.id = m.team_id where m.user_id = $1 and t.is_sample", [userId]))
    throw new UserError("You already have a sample team. Delete it in its Settings to start a new one.");
  const now = today(),
    start = addDays(now, -95),
    { fee } = computeFee(
      LINES,
      NAMES.map(() => null),
    ),
    tot = budgetTotals(LINES),
    parts = allocate(fee, [1, 1, 1, 1]);
  const due = [0, 1, 2, 3].map((k) => addDays(now, -62 + 32 * k));
  return tx(async (t) => {
    const [team] = await t.query<{ id: string }>(
      "insert into teams(name, sport, season, opening_cents, opening_date, pay_to, parent_token, is_sample) values ('Maple Creek U13 Herons (sample)','Hockey','Sample season',35000,$1,'treasurer@example.com',$2,true) returning id",
      [start, newToken()],
    );
    const id = team!.id;
    await t.query("insert into members values ($1,$2,'treasurer')", [id, userId]);
    const fams: string[] = [];
    for (const n of NAMES)
      fams.push(
        (
          await t.query<{ id: string }>("insert into families(team_id, label, token) values ($1,$2,$3) returning id", [
            id,
            `${n}`,
            newToken(),
          ])
        )[0]!.id,
      );
    for (const l of LINES)
      await t.query("insert into budget_lines(team_id, kind, category, label, amount_cents) values ($1,$2,$3,$4,$5)", [
        id,
        l.kind,
        l.category,
        l.label,
        l.amount_cents,
      ]);
    const [v] = await t.query<{ id: string }>(
      "insert into budget_versions(team_id, version, lines, fee_cents, expense_cents, income_cents, note) values ($1,1,$2,$3,$4,$5,'Third tournament depends on the sponsor.') returning id",
      [id, JSON.stringify(LINES), fee, tot.expense, tot.income],
    );
    for (const [k, f] of fams.entries())
      if (k < 14)
        await t.query("insert into budget_votes(version_id, family_id, vote, comment) values ($1,$2,$3,$4)", [
          v!.id,
          f,
          k === 5 ? "question" : "approve",
          k === 5 ? "Is the wind-up open to siblings?" : "",
        ]);
    for (const k of [0, 1, 2, 3])
      await t.query("insert into instalments(team_id, label, due_date, amount_cents) values ($1,$2,$3,$4)", [
        id,
        `Payment ${k + 1}`,
        due[k],
        parts[k],
      ]);
    const add = (
      kind: string,
      cat: string,
      desc: string,
      c: number,
      date: string,
      fam: string | null = null,
      cleared = true,
      cash = true,
      group: string | null = null,
    ) =>
      t.query(
        "insert into transactions(team_id, kind, category, description, amount_cents, date, family_id, cleared_on, cash, group_id, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
        [id, kind, cat, desc, c, date, fam, cleared && cash ? date : null, cash, group, userId],
      );
    for (const [k, f] of fams.entries())
      for (const p of [0, 1])
        if (!(p === 1 && (k === 6 || k === 14))) await add("income", "Team fees", "e-Transfer", parts[p]!, addDays(due[p]!, -(k % 6)), f);
    await add("income", "Fundraising", "Bottle drive", 131250, addDays(now, -60));
    await add("expense", "Ice or facility rental", "Practice ice, first block", 240000, addDays(now, -70));
    await add("expense", "Tournaments", "Riverbend tournament entry", 145000, addDays(now, -58));
    await add("expense", "Officials", "Referees, two exhibition games", 21000, addDays(now, -40));
    await add("expense", "Uniforms and equipment", "Team socks", 51680, addDays(now, -35), null, false);
    const g = randomUUID();
    await add("expense", "Uniforms and equipment", "Practice pucks", 8475, addDays(now, -50), null, true, false, g);
    await add("income", "Team fees", "Credit: paid Practice pucks", 8475, addDays(now, -50), fams[2], true, false, g);
    await t.query(
      "insert into activity(team_id, user_id, action, detail) values ($1,$2,'Created the sample team','All names and amounts are invented')",
      [id, userId],
    );
    return id;
  });
}
/** A bank file that shows each kind of match: clear, learned, unsure, duplicate and expense. */
export function sampleCsv() {
  const now = today(),
    { fee } = computeFee(
      LINES,
      NAMES.map(() => null),
    ),
    p = plainMoney(allocate(fee, [1, 1, 1, 1])[2]!);
  const r = [
    ["Date", "Description", "Withdrawals", "Deposits"],
    [addDays(now, -34), "CHEQUE 0014", "516.80", ""],
    [addDays(now, -6), "INTERAC E-TRANSFER RECEIVED A ABARA", "", p],
    [addDays(now, -6), "INTERAC E-TRANSFER RECEIVED LUC BOUCHARD", "", p],
    [addDays(now, -5), "INTERAC E-TRANSFER RECEIVED WEI CHEN", "", p],
    [addDays(now, -5), "INTERAC E-TRANSFER RECEIVED J LEE", "", p],
    [addDays(now, -4), "INTERAC E-TRANSFER RECEIVED ROHAN MEHTA", "", p],
    [addDays(now, -3), "MAPLE CREEK ARENA", "600.00", ""],
    [addDays(now, -2), "MONTHLY ACCOUNT FEE", "4.95", ""],
  ];
  return r.map((x) => x.join(",")).join("\n");
}
export const lastMonth = () => {
  const d = addDays(today().slice(0, 8) + "01", -1);
  return { month: d.slice(0, 7), end: monthEnd(d.slice(0, 7)) };
};
