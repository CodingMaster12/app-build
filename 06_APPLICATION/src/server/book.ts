import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { one, q, tx, type Q } from "./db";
import { newToken, sha } from "./auth";
import { NotFound, UserError } from "./errors";
import { ASSOCIATION_TEAM_LIMIT, FREE_TEAM_LIMIT, PAID, PRICES, billingMode, type Feature } from "./plans";
import { MAX_CENTS, allocate, money, parseMoney } from "@/lib/money";
import { addDays, isIsoDate, isMonth, monthEnd, today } from "@/lib/dates";
import { computeFee, familyStatus, needsReapproval, scaleInstalments, budgetTotals, type BudgetLine, type Instalment } from "@/lib/fees";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, TEAM_FEES, balance, familyPaid, reconcile, type Txn } from "@/lib/ledger";
import { parseBankCsv } from "@/lib/bankcsv";
import { normalize, senderName, suggest, type Suggestion } from "@/lib/match";

export type Role = "treasurer" | "signer";
export type Team = {
  id: string;
  name: string;
  sport: string;
  season: string;
  opening_cents: number;
  opening_date: string;
  association_id: string | null;
  approval_threshold_cents: number | null;
  parent_token: string;
  pay_to: string;
  plan_until: string | null;
  is_sample: boolean;
  closed_on: string | null;
  association_name: string | null;
  association_until: string | null;
};
export type Family = {
  id: string;
  label: string;
  contact: string;
  aliases: string[];
  fee_override_cents: number | null;
  token: string;
  archived: boolean;
};
export type Line = BudgetLine & { id: string };
export type Version = {
  id: string;
  version: number;
  lines: BudgetLine[];
  fee_cents: number;
  expense_cents: number;
  income_cents: number;
  reapproval: boolean;
  note: string;
  published_at: Date;
};
export type BankRowRec = {
  id: string;
  import_id: string;
  date: string;
  description: string;
  amount_cents: number;
  status: "new" | "matched" | "ignored";
  transaction_id: string | null;
  created_txn: boolean;
};
export type LedgerTxn = Txn & { created_by: string | null; decided_by: string | null; void_reason: string; receipts: number };

const uuid = (s: unknown) => {
  const r = z.uuid().safeParse(s);
  if (!r.success) throw new NotFound();
  return r.data;
};
const text = (v: string | undefined, name: string, max = 120, required = true) => {
  const s = (v ?? "").replace(/[\u0000-\u001f]/g, " ").trim();
  if (required && !s) throw new UserError(`Enter ${name}.`);
  if (s.length > max) throw new UserError(`Keep ${name} under ${max} characters.`);
  return s;
};
export const cents = (v: string, name = "an amount", opts: { min?: number } = {}) => {
  const c = parseMoney(v ?? "");
  if (c === null) throw new UserError(`Enter ${name} in dollars, like 125.50.`);
  if (c < (opts.min ?? 1))
    throw new UserError(`${name[0]!.toUpperCase() + name.slice(1)} must be ${opts.min === 0 ? "zero or more" : "more than zero"}.`);
  return c;
};
const date = (v: string, name = "a date") => {
  if (!isIsoDate(v) || v < "2000-01-01" || v > "2100-01-01") throw new UserError(`Enter ${name}.`);
  return v;
};
const category = (kind: string, c: string) => {
  if (!(kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).includes(c as never))
    throw new UserError("Choose a category from the list.");
  return c;
};

const TEAM_SQL = `select t.id, t.name, t.sport, t.season, t.opening_cents, t.opening_date, t.association_id, t.approval_threshold_cents, t.parent_token, t.pay_to, t.plan_until, t.is_sample, t.closed_on, a.name association_name, a.plan_until association_until from teams t left join associations a on a.id = t.association_id`;
export const hasPass = (t: Team) => t.is_sample || [t.plan_until, t.association_until].some((d) => !!d && d >= today());
export function requirePass(t: Team, f: Feature) {
  if (!hasPass(t)) throw new UserError(`${PAID[f]} is part of the Season Pass.`);
}

/** Every team read and write goes through here. */
export async function access(userId: string, teamId: string, need?: { treasurer?: boolean; open?: boolean }) {
  const id = uuid(teamId);
  const m = await one<{ role: Role }>("select role from members where team_id = $1 and user_id = $2", [id, userId]);
  const team = m && (await one<Team>(`${TEAM_SQL} where t.id = $1`, [id]));
  if (!m || !team) throw new NotFound();
  if (need?.treasurer && m.role !== "treasurer")
    throw new UserError("Only the treasurer can change this. You can view the books and approve expenses.");
  if (need?.open && team.closed_on) throw new UserError("This season is closed. Reopen it in Settings to make changes.");
  return { team, role: m.role };
}
const edit = (u: string, t: string) => access(u, t, { treasurer: true, open: true });
const log = (c: Q, teamId: string, userId: string | null, action: string, detail = "") =>
  c.query("insert into activity(team_id, user_id, action, detail) values ($1,$2,$3,$4)", [teamId, userId, action, detail.slice(0, 300)]);
const conn: Q = { query: q };

// ---------- Teams ----------
export const myTeams = (userId: string) =>
  q<{ id: string; name: string; season: string; sport: string; role: Role; is_sample: boolean; closed_on: string | null }>(
    "select t.id, t.name, t.season, t.sport, t.is_sample, t.closed_on, m.role from members m join teams t on t.id = m.team_id where m.user_id = $1 order by t.is_sample, t.created_at desc",
    [userId],
  );

export async function createTeam(
  userId: string,
  i: { name: string; sport: string; season: string; opening: string; openingDate: string; payTo: string },
) {
  const name = text(i.name, "a team name", 80),
    sport = text(i.sport, "a sport", 40),
    season = text(i.season, "a season", 40),
    od = date(i.openingDate, "the season start date");
  const opening = parseMoney(i.opening || "0");
  if (opening === null) throw new UserError("Enter the opening bank balance in dollars, like 0 or 412.50.");
  const payTo = text(i.payTo, "the e-Transfer address", 120, false);
  return tx(async (t) => {
    await t.query("select id from users where id = $1 for update", [userId]);
    const [n] = await t.query<{ n: number }>(
      "select count(*)::int n from members m join teams t on t.id = m.team_id left join associations a on a.id = t.association_id where m.user_id = $1 and m.role = 'treasurer' and not t.is_sample and t.closed_on is null and coalesce(t.plan_until, '2000-01-01') < $2::date and coalesce(a.plan_until, '2000-01-01') < $2::date",
      [userId, today()],
    );
    if (n!.n >= FREE_TEAM_LIMIT)
      throw new UserError(`The free plan covers ${FREE_TEAM_LIMIT} open teams. Close one, or add a Season Pass to one of them.`);
    const [team] = await t.query<{ id: string }>(
      "insert into teams(name, sport, season, opening_cents, opening_date, pay_to, parent_token) values ($1,$2,$3,$4,$5,$6,$7) returning id",
      [name, sport, season, opening, od, payTo, newToken()],
    );
    await t.query("insert into members values ($1,$2,'treasurer')", [team!.id, userId]);
    await log(t, team!.id, userId, "Created the team", `Opening balance ${money(opening)}`);
    return team!.id;
  });
}
export async function updateTeam(
  userId: string,
  teamId: string,
  i: { name: string; season: string; payTo: string; opening: string; threshold: string },
) {
  const { team } = await edit(userId, teamId);
  const opening = parseMoney(i.opening || "0");
  if (opening === null) throw new UserError("Enter the opening bank balance in dollars, like 0 or 412.50.");
  let threshold: number | null = i.threshold.trim() ? cents(i.threshold, "an approval limit") : null;
  if (threshold !== null && threshold !== team.approval_threshold_cents) {
    requirePass(team, "approvals");
    if ((await one<{ n: number }>("select count(*)::int n from members where team_id = $1", [team.id]))!.n < 2)
      throw new UserError("Invite a second signer first. Someone else has to approve the expense.");
  }
  if (!hasPass(team)) threshold = null;
  const [name, season, payTo] = [
    text(i.name, "a team name", 80),
    text(i.season, "a season", 40),
    text(i.payTo, "the e-Transfer address", 120, false),
  ];
  await tx(async (t) => {
    await t.query("update teams set name=$2, season=$3, pay_to=$4, opening_cents=$5, approval_threshold_cents=$6 where id=$1", [
      team.id,
      name,
      season,
      payTo,
      opening,
      threshold,
    ]);
    if (opening !== team.opening_cents)
      await log(t, team.id, userId, "Changed the opening balance", `${money(team.opening_cents)} to ${money(opening)}`);
    if (threshold !== team.approval_threshold_cents)
      await log(
        t,
        team.id,
        userId,
        "Changed the approval limit",
        threshold ? `Expenses of ${money(threshold)} or more need a second signer` : "Second-signer approval is off",
      );
    if (payTo !== team.pay_to) await log(t, team.id, userId, "Changed the e-Transfer address shown to families", payTo);
  });
}
export async function deleteTeam(userId: string, teamId: string, typed: string) {
  const { team } = await access(userId, teamId, { treasurer: true });
  if (typed.trim() !== team.name) throw new UserError(`Type the team name exactly to delete it: ${team.name}`);
  await q("delete from teams where id = $1", [team.id]);
}
export async function setClosed(userId: string, teamId: string, closed: boolean) {
  const { team } = await access(userId, teamId, { treasurer: true });
  if (closed) requirePass(team, "close");
  await tx(async (t) => {
    await t.query("update teams set closed_on = $2 where id = $1", [team.id, closed ? today() : null]);
    await log(t, team.id, userId, closed ? "Closed the season" : "Reopened the season");
  });
}
export async function rotateParentLink(userId: string, teamId: string) {
  const { team } = await access(userId, teamId, { treasurer: true });
  await tx(async (t) => {
    await t.query("update teams set parent_token = $2 where id = $1", [team.id, newToken()]);
    await log(t, team.id, userId, "Replaced the team page link");
  });
}

// ---------- The whole book ----------
const loadTxns = (teamId: string) =>
  q<LedgerTxn>(
    "select t.id, kind, category, description, amount_cents, date, family_id, status, cash, cleared_on, group_id, created_by, decided_by, void_reason, (select count(*)::int from receipts r where r.transaction_id = t.id) receipts from transactions t where team_id = $1 order by date desc, created_at desc, id",
    [teamId],
  );
const loadVersion = (teamId: string) =>
  one<Version>(
    "select id, version, lines, fee_cents, expense_cents, income_cents, reapproval, note, published_at from budget_versions where team_id = $1 order by version desc limit 1",
    [teamId],
  );
const loadPlan = (teamId: string) =>
  q<Instalment & { id: string }>("select id, label, due_date, amount_cents from instalments where team_id = $1 order by due_date, id", [
    teamId,
  ]);
const loadFamilies = (teamId: string) =>
  q<Family>(
    "select id, label, contact, aliases, fee_override_cents, token, archived from families where team_id = $1 order by lower(label), created_at",
    [teamId],
  );

export async function getBook(userId: string, teamId: string) {
  const { team, role } = await access(userId, teamId);
  const [families, lines, version, plan, txns, people, votes, recs] = await Promise.all([
    loadFamilies(team.id),
    q<Line>("select id, kind, category, label, amount_cents from budget_lines where team_id = $1 order by seq", [team.id]),
    loadVersion(team.id),
    loadPlan(team.id),
    loadTxns(team.id),
    q<{ user_id: string; name: string; role: Role }>(
      "select m.user_id, u.name, m.role from members m join users u on u.id = m.user_id where m.team_id = $1 order by m.role desc, u.name",
      [team.id],
    ),
    q<{ family_id: string; vote: "approve" | "question"; comment: string }>(
      "select v.family_id, v.vote, v.comment from budget_votes v where v.version_id = (select id from budget_versions where team_id = $1 order by version desc limit 1)",
      [team.id],
    ),
    q<{ month: string; statement_cents: number; book_cents: number; difference_cents: number; note: string; done_at: Date }>(
      "select month, statement_cents, book_cents, difference_cents, note, done_at from reconciliations where team_id = $1 order by month desc",
      [team.id],
    ),
  ]);
  const active = families.filter((f) => !f.archived),
    now = today();
  const status = new Map(
    families.map((f) => [
      f.id,
      familyStatus(
        f.archived ? familyPaid(txns, f.id) : (f.fee_override_cents ?? version?.fee_cents ?? 0),
        familyPaid(txns, f.id),
        plan,
        now,
      ),
    ]),
  );
  return {
    team,
    role,
    pass: hasPass(team),
    families,
    active,
    lines,
    version,
    plan,
    txns,
    people,
    votes,
    recs,
    status,
    today: now,
    balance: balance(team.opening_cents, txns),
    draft: {
      ...computeFee(
        lines,
        active.map((f) => f.fee_override_cents),
      ),
      ...budgetTotals(lines),
    },
  };
}
export type Book = Awaited<ReturnType<typeof getBook>>;

// ---------- Families ----------
export async function addFamilies(userId: string, teamId: string, raw: string) {
  const { team } = await edit(userId, teamId);
  const rows = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [label, ...rest] = l.split(/[,\t]/);
      return { label: text(label, "a family name", 60), contact: text(rest.join(",").trim(), "the contact", 120, false) };
    });
  if (!rows.length) throw new UserError("Enter at least one family, one per line.");
  return tx(async (t) => {
    await t.query("select id from teams where id = $1 for update", [team.id]);
    const have = await t.query<{ label: string }>("select label from families where team_id = $1 and not archived", [team.id]);
    if (have.length + rows.length > 60) throw new UserError("A team can have up to 60 families.");
    const names = new Set(have.map((h) => h.label.toLowerCase()));
    for (const r of rows) {
      if (names.has(r.label.toLowerCase()))
        throw new UserError(`"${r.label}" is on the list already. Add something to tell them apart, like "${r.label} (blue)".`);
      names.add(r.label.toLowerCase());
      await t.query("insert into families(team_id, label, contact, token) values ($1,$2,$3,$4)", [team.id, r.label, r.contact, newToken()]);
    }
    await log(t, team.id, userId, "Added families", String(rows.length));
    return rows.length;
  });
}
export async function updateFamily(
  userId: string,
  teamId: string,
  familyId: string,
  i: { label: string; contact: string; aliases: string; override: string },
) {
  const { team } = await edit(userId, teamId);
  const aliases = [
    ...new Set(
      i.aliases
        .split(/[,\n]/)
        .map((a) => a.trim())
        .filter(Boolean),
    ),
  ]
    .slice(0, 10)
    .map((a) => text(a, "a sender name", 60));
  const label = text(i.label, "a family name", 60);
  if (
    await one("select 1 from families where team_id = $1 and id <> $2 and lower(label) = lower($3) and not archived", [
      team.id,
      uuid(familyId),
      label,
    ])
  )
    throw new UserError("Another family has that name. Add something to tell them apart.");
  const o = i.override.trim() ? cents(i.override, "a different fee", { min: 0 }) : null;
  const r = await one<{ old: number | null }>(
    "with p as (select fee_override_cents old from families where id = $1 and team_id = $2) update families set label=$3, contact=$4, aliases=$5, fee_override_cents=$6 where id = $1 and team_id = $2 returning (select old from p) old",
    [familyId, team.id, label, text(i.contact, "the contact", 120, false), aliases, o],
  );
  if (!r) throw new NotFound();
  if (r.old !== o) await log(conn, team.id, userId, "Changed a family's fee", `${label}: ${o === null ? "standard fee" : money(o)}`);
}
export async function setArchived(userId: string, teamId: string, familyId: string, archived: boolean) {
  const { team } = await edit(userId, teamId);
  const f = await one<{ label: string }>("update families set archived = $3 where id = $1 and team_id = $2 returning label", [
    uuid(familyId),
    team.id,
    archived,
  ]);
  if (!f) throw new NotFound();
  await log(conn, team.id, userId, archived ? "Removed a family" : "Restored a family", f.label);
}
export async function rotateFamilyLink(userId: string, teamId: string, familyId: string) {
  const { team } = await access(userId, teamId, { treasurer: true });
  if (!(await one("update families set token = $3 where id = $1 and team_id = $2 returning id", [uuid(familyId), team.id, newToken()])))
    throw new NotFound();
}

// ---------- Budget ----------
export async function addLine(userId: string, teamId: string, i: { kind: string; category: string; label: string; amount: string }) {
  const { team } = await edit(userId, teamId);
  const kind = i.kind === "income" ? "income" : "expense";
  if (kind === "income" && i.category === TEAM_FEES) throw new UserError("Team fees are worked out for you. Only add other income here.");
  const cat = category(kind, i.category);
  if ((await one<{ n: number }>("select count(*)::int n from budget_lines where team_id = $1", [team.id]))!.n >= 100)
    throw new UserError("A budget can have up to 100 lines.");
  await q("insert into budget_lines(team_id, kind, category, label, amount_cents) values ($1,$2,$3,$4,$5)", [
    team.id,
    kind,
    cat,
    text(i.label || cat, "a description", 80),
    cents(i.amount),
  ]);
}
export async function removeLine(userId: string, teamId: string, lineId: string) {
  const { team } = await edit(userId, teamId);
  await q("delete from budget_lines where id = $1 and team_id = $2", [uuid(lineId), team.id]);
}

export async function publishBudget(userId: string, teamId: string, note: string) {
  const { team } = await edit(userId, teamId);
  const n = text(note, "the note", 300, false);
  return tx(async (t) => {
    await t.query("select id from teams where id = $1 for update", [team.id]);
    const lines = await t.query<BudgetLine>(
      "select kind, category, label, amount_cents from budget_lines where team_id = $1 order by seq",
      [team.id],
    );
    const fams = await t.query<{ o: number | null }>("select fee_override_cents o from families where team_id = $1 and not archived", [
      team.id,
    ]);
    if (!lines.some((l) => l.kind === "expense")) throw new UserError("Add at least one expense before posting the budget.");
    if (!fams.length) throw new UserError("Add families first, so the fee can be worked out.");
    const { fee, covered } = computeFee(
        lines,
        fams.map((f) => f.o),
      ),
      tot = budgetTotals(lines);
    if (!covered)
      throw new UserError(
        "The different fees you set do not cover the budget. Raise one, or remove it so the family pays the standard fee.",
      );
    const [last] = await t.query<{ version: number; expense_cents: number; fee_cents: number }>(
      "select version, expense_cents, fee_cents from budget_versions where team_id = $1 order by version desc limit 1",
      [team.id],
    );
    const v = (last?.version ?? 0) + 1;
    await t.query(
      "insert into budget_versions(team_id, version, lines, fee_cents, expense_cents, income_cents, reapproval, note) values ($1,$2,$3,$4,$5,$6,$7,$8)",
      [team.id, v, JSON.stringify(lines), fee, tot.expense, tot.income, last ? needsReapproval(last.expense_cents, tot.expense) : false, n],
    );
    // Keep the payment plan adding up to the new fee.
    const plan = await t.query<Instalment & { id: string }>(
      "select id, label, due_date, amount_cents from instalments where team_id = $1 order by due_date, id",
      [team.id],
    );
    for (const p of scaleInstalments(plan, fee)) {
      if (p.amount_cents > 0) await t.query("update instalments set amount_cents = $2 where id = $1", [p.id, p.amount_cents]);
      else await t.query("delete from instalments where id = $1", [p.id]);
    }
    await log(t, team.id, userId, `Posted budget version ${v}`, `${money(tot.expense)} in expenses, ${money(fee)} per family`);
    return v;
  });
}
export async function setPlan(userId: string, teamId: string, i: { count: string; first: string; every: string; deposit: string }) {
  const { team } = await edit(userId, teamId);
  const v = await loadVersion(team.id);
  if (!v) throw new UserError("Post the budget first. The payment plan divides the posted fee.");
  if (v.fee_cents <= 0) throw new UserError("The posted fee is zero, so there is nothing to split.");
  const n = Number(i.count);
  if (!Number.isInteger(n) || n < 1 || n > 12) throw new UserError("Choose 1 to 12 payments.");
  const first = date(i.first, "the first due date"),
    deposit = i.deposit.trim() ? cents(i.deposit, "a deposit") : null;
  if (deposit !== null && (n === 1 || deposit >= v.fee_cents))
    throw new UserError("The deposit must be less than the fee, with at least one payment after it.");
  if (v.fee_cents < n) throw new UserError("The fee is too small to split that many ways.");
  const amounts =
    deposit === null ? allocate(v.fee_cents, Array(n).fill(1)) : [deposit, ...allocate(v.fee_cents - deposit, Array(n - 1).fill(1))];
  const due = (k: number) => {
    if (i.every === "14") return addDays(first, 14 * k);
    const [y, m, d] = first.split("-").map(Number);
    const end = monthEnd(new Date(Date.UTC(y!, m! - 1 + k, 1)).toISOString().slice(0, 7));
    return end.slice(0, 8) + String(Math.min(d!, Number(end.slice(8)))).padStart(2, "0");
  };
  await tx(async (t) => {
    await t.query("delete from instalments where team_id = $1", [team.id]);
    for (const [k, a] of amounts.entries())
      await t.query("insert into instalments(team_id, label, due_date, amount_cents) values ($1,$2,$3,$4)", [
        team.id,
        k === 0 && deposit !== null ? "Deposit" : `Payment ${k + 1}`,
        due(k),
        a,
      ]);
    await log(t, team.id, userId, "Set the payment plan", `${n} payments from ${first}`);
  });
}

// ---------- Ledger ----------
async function familyIn(c: Q, teamId: string, id: string) {
  const [f] = await c.query<Family>("select id, label, aliases from families where id = $1 and team_id = $2", [uuid(id), teamId]);
  if (!f) throw new NotFound();
  return f;
}
const insertTxn = async (
  c: Q,
  t: {
    team: string;
    kind: "income" | "expense";
    category: string;
    description: string;
    amount: number;
    date: string;
    family?: string | null;
    status?: string;
    cash?: boolean;
    cleared?: string | null;
    group?: string | null;
    by: string;
  },
) =>
  (
    await c.query<{ id: string }>(
      "insert into transactions(team_id, kind, category, description, amount_cents, date, family_id, status, cash, cleared_on, group_id, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id",
      [
        t.team,
        t.kind,
        t.category,
        t.description,
        t.amount,
        t.date,
        t.family ?? null,
        t.status ?? "posted",
        t.cash ?? true,
        t.cleared ?? null,
        t.group ?? null,
        t.by,
      ],
    )
  )[0]!.id;
const notFuture = (d: string) => {
  if (d > today()) throw new UserError("That date is in the future. Record money once it has moved.");
  return d;
};

export async function recordIncome(
  userId: string,
  teamId: string,
  i: { familyId: string; category: string; description: string; amount: string; date: string },
) {
  const { team } = await edit(userId, teamId);
  const amount = cents(i.amount),
    d = notFuture(date(i.date));
  await tx(async (t) => {
    const f = i.familyId ? await familyIn(t, team.id, i.familyId) : null;
    const cat = f ? TEAM_FEES : category("income", i.category);
    if (!f && cat === TEAM_FEES) throw new UserError("Choose which family paid these team fees.");
    await insertTxn(t, {
      team: team.id,
      kind: "income",
      category: cat,
      description: text(i.description, "the description", 160, false),
      amount,
      date: d,
      family: f?.id,
      by: userId,
    });
    await log(t, team.id, userId, "Recorded money in", `${money(amount)} ${f ? `from ${f.label}` : cat}`);
  });
}
export async function recordExpense(
  userId: string,
  teamId: string,
  i: { category: string; description: string; amount: string; date: string; paidByFamily: string },
) {
  const { team } = await edit(userId, teamId);
  const amount = cents(i.amount),
    d = notFuture(date(i.date)),
    cat = category("expense", i.category),
    desc = text(i.description, "what this paid for", 160);
  const pending = hasPass(team) && team.approval_threshold_cents !== null && amount >= team.approval_threshold_cents;
  return tx(async (t) => {
    const f = i.paidByFamily ? await familyIn(t, team.id, i.paidByFamily) : null;
    const group = f ? randomUUID() : null,
      status = pending ? "pending" : "posted";
    const id = await insertTxn(t, {
      team: team.id,
      kind: "expense",
      category: cat,
      description: desc,
      amount,
      date: d,
      status,
      cash: !f,
      group,
      by: userId,
    });
    if (f)
      await insertTxn(t, {
        team: team.id,
        kind: "income",
        category: TEAM_FEES,
        description: `Credit: paid ${desc}`.slice(0, 160),
        amount,
        date: d,
        family: f.id,
        status,
        cash: false,
        group,
        by: userId,
      });
    await log(t, team.id, userId, pending ? "Asked for approval" : "Recorded an expense", `${money(amount)} ${desc}`);
    return { id, pending };
  });
}
export async function decide(userId: string, teamId: string, txnId: string, approve: boolean) {
  const { team } = await access(userId, teamId, { open: true });
  await tx(async (t) => {
    const [x] = await t.query<LedgerTxn>(
      "select * from transactions where id = $1 and team_id = $2 and status = 'pending' and kind = 'expense' for update",
      [uuid(txnId), team.id],
    );
    if (!x) throw new UserError("This expense was already decided. Refresh to see it.");
    if (approve && x.created_by === userId) throw new UserError("Someone other than the person who entered it has to approve this.");
    await t.query(
      "update transactions set status = $3, decided_by = $4 where team_id = $1 and (id = $2 or (group_id is not null and group_id = $5))",
      [team.id, x.id, approve ? "posted" : "rejected", userId, x.group_id],
    );
    await log(t, team.id, userId, approve ? "Approved an expense" : "Declined an expense", `${money(x.amount_cents)} ${x.description}`);
  });
}
export async function voidTxn(userId: string, teamId: string, txnId: string, reason: string) {
  const { team } = await edit(userId, teamId);
  const why = text(reason, "a reason", 160);
  await tx(async (t) => {
    const [x] = await t.query<LedgerTxn>(
      "select * from transactions where id = $1 and team_id = $2 and status in ('posted','pending') for update",
      [uuid(txnId), team.id],
    );
    if (!x) throw new UserError("This entry is already void. Refresh to see it.");
    await t.query(
      "update transactions set status = 'void', void_reason = $3, cleared_on = null where team_id = $1 and (id = $2 or (group_id is not null and group_id = $4))",
      [team.id, x.id, why, x.group_id],
    );
    await t.query(
      "update bank_rows set status = 'new', transaction_id = null, created_txn = false where team_id = $1 and transaction_id = $2",
      [team.id, x.id],
    );
    await log(t, team.id, userId, "Voided an entry", `${money(x.amount_cents)} ${x.description || x.category}: ${why}`);
  });
}
export async function setCleared(userId: string, teamId: string, txnId: string, on: string) {
  const { team } = await edit(userId, teamId);
  requirePass(team, "reconcile");
  const d = on ? notFuture(date(on, "the date it appeared at the bank")) : null;
  if (await one("select 1 from bank_rows where team_id = $1 and transaction_id = $2", [team.id, uuid(txnId)]))
    throw new UserError("This entry is matched to a bank row. Undo the match on the Bank page instead.");
  if (
    !(await one(
      "update transactions set cleared_on = $3 where id = $1 and team_id = $2 and status = 'posted' and cash and ($3::date is null or date <= $3::date) returning id",
      [txnId, team.id, d],
    ))
  )
    throw new UserError("The bank date cannot be before the entry's date.");
}

// ---------- Receipts ----------
const MAX_RECEIPT = 1_000_000;
export function sniff(b: Uint8Array): string | null {
  const at = (o: number, ...x: number[]) => x.every((v, i) => b[o + i] === v);
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (at(0, 0x25, 0x50, 0x44, 0x46)) return "application/pdf";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}
export async function addReceipt(userId: string, teamId: string, txnId: string, bytes: Uint8Array) {
  const { team } = await edit(userId, teamId);
  requirePass(team, "receipts");
  if (!bytes.length) throw new UserError("Choose a photo or PDF of the receipt.");
  if (bytes.length > MAX_RECEIPT) throw new UserError("That file is over 1 MB. Take a smaller photo or export a smaller PDF.");
  const mime = sniff(bytes);
  if (!mime) throw new UserError("Use a JPEG, PNG, WebP or PDF file.");
  await tx(async (t) => {
    const [x] = await t.query<{ description: string }>(
      "select description from transactions where id = $1 and team_id = $2 and kind = 'expense' for update",
      [uuid(txnId), team.id],
    );
    if (!x) throw new NotFound();
    if ((await t.query("select 1 from receipts where transaction_id = $1", [txnId])).length >= 3)
      throw new UserError("An expense can have up to 3 receipts.");
    await t.query("insert into receipts(team_id, transaction_id, mime, data) values ($1,$2,$3,$4)", [
      team.id,
      txnId,
      mime,
      Buffer.from(bytes),
    ]);
    await log(t, team.id, userId, "Added a receipt", x.description);
  });
}
export async function listReceipts(userId: string, teamId: string) {
  const { team } = await access(userId, teamId);
  return q<{ id: string; transaction_id: string }>("select id, transaction_id from receipts where team_id = $1 order by created_at", [
    team.id,
  ]);
}
export async function getReceipt(userId: string, teamId: string, id: string) {
  const { team } = await access(userId, teamId);
  const r = await one<{ mime: string; data: Uint8Array }>("select mime, data from receipts where id = $1 and team_id = $2", [
    uuid(id),
    team.id,
  ]);
  if (!r) throw new NotFound();
  return r;
}

// ---------- Bank ----------
export async function importCsv(userId: string, teamId: string, csv: string, dayFirst: boolean) {
  const { team } = await edit(userId, teamId);
  requirePass(team, "bank");
  if (csv.length > 1_000_000) throw new UserError("That file is over 1 MB. Export a shorter date range.");
  const r = parseBankCsv(csv, { dayFirst });
  if (!r.ok) throw new UserError(r.error);
  const rows = r.rows.filter((x) => x.date >= team.opening_date && x.date <= addDays(today(), 1));
  const id = randomUUID();
  const added = await tx(async (t) => {
    let n = 0;
    for (const x of rows)
      n += (
        await t.query(
          "insert into bank_rows(team_id, import_id, date, description, amount_cents, fingerprint) values ($1,$2,$3,$4,$5,$6) on conflict (team_id, fingerprint) do nothing returning id",
          [team.id, id, x.date, x.description, x.amount_cents, sha(x.fingerprint)],
        )
      ).length;
    if (n) await log(t, team.id, userId, "Imported bank rows", `${n} new`);
    return n;
  });
  return { added, duplicates: rows.length - added, outside: r.rows.length - rows.length, skipped: r.skipped, dateNote: r.dateNote };
}
export type Suggested = BankRowRec & { suggestion: Suggestion };
export async function bankInbox(book: Book): Promise<{ fresh: Suggested[]; done: BankRowRec[] }> {
  const rows = await q<BankRowRec>(
    "select id, import_id, date, description, amount_cents, status, transaction_id, created_txn from bank_rows where team_id = $1 order by date, seq",
    [book.team.id],
  );
  const fams = book.active.map((f) => {
    const s = book.status.get(f.id)!;
    return {
      id: f.id,
      label: f.label,
      aliases: f.aliases,
      owing: s.owing,
      expected: [
        ...scaleInstalments(book.plan, s.fee).map((i) => i.amount_cents),
        ...(s.next ? [s.next.amount_cents] : []),
        ...(s.behind ? [s.behind] : []),
      ],
    };
  });
  const open = book.txns.filter((t) => t.status === "posted" && t.cash && !t.cleared_on);
  const used = new Set<string>();
  const fresh = rows
    .filter((r) => r.status === "new")
    .map((r) => {
      const suggestion = suggest(
        r,
        fams,
        open.filter((o) => !used.has(o.id)),
      );
      if (suggestion.type === "existing") used.add(suggestion.txn_id);
      return { ...r, suggestion };
    });
  return { fresh, done: rows.filter((r) => r.status !== "new").reverse() };
}
type Choice =
  { type: "family"; id: string } | { type: "existing"; id: string } | { type: "category"; category: string; description?: string };
async function applyRow(t: Q, team: Team, userId: string, rowId: string, c: Choice) {
  const [row] = await t.query<BankRowRec>("select * from bank_rows where id = $1 and team_id = $2 and status = 'new' for update", [
    uuid(rowId),
    team.id,
  ]);
  if (!row) throw new UserError("This bank row was already handled. Refresh to see it.");
  const kind = row.amount_cents > 0 ? "income" : "expense",
    amount = Math.abs(row.amount_cents);
  let id: string,
    created = true;
  if (c.type === "family") {
    if (kind !== "income") throw new UserError("Money going out cannot be a family's payment. Choose an expense category.");
    const f = await familyIn(t, team.id, c.id);
    id = await insertTxn(t, {
      team: team.id,
      kind,
      category: TEAM_FEES,
      description: "e-Transfer",
      amount,
      date: row.date,
      family: f.id,
      cleared: row.date,
      by: userId,
    });
    const s = senderName(row.description);
    if (s.includes(" ") && s.length <= 60 && f.aliases.length < 10 && !f.aliases.some((a) => normalize(a) === s))
      await t.query(
        "update families set aliases = array_append(aliases, $2) where id = $1 and not exists (select 1 from families where team_id = $3 and $2 = any(aliases))",
        [f.id, s, team.id],
      );
  } else if (c.type === "existing") {
    const [x] = await t.query<{ id: string }>(
      "update transactions set cleared_on = $3 where id = $1 and team_id = $2 and status = 'posted' and cash and cleared_on is null and kind = $4 and amount_cents = $5 returning id",
      [uuid(c.id), team.id, row.date, kind, amount],
    );
    if (!x) throw new UserError("That ledger entry has a different amount or is already matched. Choose another.");
    id = x.id;
    created = false;
  } else {
    const cat = category(kind, c.category);
    if (cat === TEAM_FEES) throw new UserError("Choose which family paid these team fees.");
    id = await insertTxn(t, {
      team: team.id,
      kind,
      category: cat,
      description: text(c.description || row.description, "a description", 160),
      amount,
      date: row.date,
      cleared: row.date,
      by: userId,
    });
    if (kind === "expense" && team.approval_threshold_cents !== null && amount >= team.approval_threshold_cents)
      await log(t, team.id, userId, "Paid without second-signer approval", `${money(amount)} ${row.description}`);
  }
  await t.query("update bank_rows set status = 'matched', transaction_id = $2, created_txn = $3 where id = $1", [row.id, id, created]);
  await log(t, team.id, userId, "Matched a bank row", `${money(row.amount_cents)} ${row.description}`);
}
export async function confirmRow(userId: string, teamId: string, rowId: string, c: Choice) {
  const { team } = await edit(userId, teamId);
  requirePass(team, "bank");
  await tx((t) => applyRow(t, team, userId, rowId, c));
}
/** Confirms only the rows we are highly confident about, and only those the person was shown. */
export async function confirmSure(userId: string, teamId: string, shown: string[]) {
  const { team } = await edit(userId, teamId);
  requirePass(team, "bank");
  const { fresh } = await bankInbox(await getBook(userId, team.id));
  const ids = new Set(shown);
  const sure = fresh.filter((r) => ids.has(r.id) && "confidence" in r.suggestion && r.suggestion.confidence === "high");
  await tx(async (t) => {
    for (const r of sure)
      await applyRow(
        t,
        team,
        userId,
        r.id,
        r.suggestion.type === "family"
          ? { type: "family", id: r.suggestion.family_id }
          : { type: "existing", id: (r.suggestion as { txn_id: string }).txn_id },
      );
  });
  return sure.length;
}
export async function setRow(userId: string, teamId: string, rowId: string, to: "ignored" | "new") {
  const { team } = await edit(userId, teamId);
  requirePass(team, "bank");
  await tx(async (t) => {
    const [r] = await t.query<BankRowRec>("select * from bank_rows where id = $1 and team_id = $2 for update", [uuid(rowId), team.id]);
    if (!r) throw new NotFound();
    if (to === "ignored") {
      if (r.status !== "new") throw new UserError("Undo the match first.");
      await t.query("update bank_rows set status = 'ignored' where id = $1", [r.id]);
      await log(t, team.id, userId, "Set aside a bank row", `${money(r.amount_cents)} ${r.description}`);
      return;
    }
    if (r.transaction_id)
      await t.query(
        r.created_txn
          ? "update transactions set status = 'void', void_reason = 'Bank match undone', cleared_on = null where id = $1"
          : "update transactions set cleared_on = null where id = $1",
        [r.transaction_id],
      );
    await t.query("update bank_rows set status = 'new', transaction_id = null, created_txn = false where id = $1", [r.id]);
    await log(t, team.id, userId, "Undid a bank match", `${money(r.amount_cents)} ${r.description}`);
  });
}
export async function clearInbox(userId: string, teamId: string) {
  const { team } = await edit(userId, teamId);
  requirePass(team, "bank");
  return (await q("delete from bank_rows where team_id = $1 and status = 'new' returning id", [team.id])).length;
}

export async function saveReconciliation(userId: string, teamId: string, i: { month: string; statement: string; note: string }) {
  const { team } = await edit(userId, teamId);
  requirePass(team, "reconcile");
  if (!isMonth(i.month) || i.month > today().slice(0, 7)) throw new UserError("Choose a month that has started.");
  const s = parseMoney(i.statement);
  if (s === null) throw new UserError("Enter the closing balance from your bank statement, like 2310.45.");
  const r = reconcile(team.opening_cents, await loadTxns(team.id), monthEnd(i.month), s);
  const note = text(i.note, "the note", 300, false);
  if (r.difference !== 0 && !note)
    throw new UserError(
      `The books and the bank differ by ${money(Math.abs(r.difference))}. Find the missing entry, or add a note explaining it.`,
    );
  await tx(async (t) => {
    await t.query(
      "insert into reconciliations(team_id, month, statement_cents, book_cents, difference_cents, note, done_by) values ($1,$2,$3,$4,$5,$6,$7) on conflict (team_id, month) do update set statement_cents=$3, book_cents=$4, difference_cents=$5, note=$6, done_by=$7, done_at=now()",
      [team.id, i.month, s, r.book, r.difference, note, userId],
    );
    await log(
      t,
      team.id,
      userId,
      `Reconciled ${i.month}`,
      r.difference ? `Difference of ${money(r.difference)}: ${note}` : "Books match the bank",
    );
  });
}
export const getActivity = async (userId: string, teamId: string, limit = 100) => {
  const { team } = await access(userId, teamId);
  return q<{ id: number; action: string; detail: string; at: Date; name: string | null }>(
    "select a.id, a.action, a.detail, a.at, u.name from activity a left join users u on u.id = a.user_id where a.team_id = $1 order by a.id desc limit $2",
    [team.id, limit],
  );
};

// ---------- People ----------
export async function createInvite(userId: string, teamId: string) {
  const { team } = await edit(userId, teamId);
  requirePass(team, "approvals");
  const t = newToken();
  await q("insert into invites(token_hash, team_id, expires_at) values ($1,$2, now() + interval '7 days')", [sha(t), team.id]);
  await log(conn, team.id, userId, "Created a signer invitation");
  return t;
}
export const inviteInfo = (token: string) =>
  one<{ name: string; team_id: string }>(
    "select t.name, i.team_id from invites i join teams t on t.id = i.team_id where i.token_hash = $1 and i.expires_at > now()",
    [sha(token)],
  );
export async function acceptInvite(userId: string, token: string) {
  return tx(async (t) => {
    const [i] = await t.query<{ team_id: string }>("delete from invites where token_hash = $1 and expires_at > now() returning team_id", [
      sha(token),
    ]);
    if (!i) throw new UserError("This invitation has expired or was used. Ask the treasurer for a new one.");
    if ((await t.query("select 1 from members where team_id = $1 and user_id = $2", [i.team_id, userId])).length)
      throw new UserError("You are already on this team. The invitation is for a second person.");
    await t.query("insert into members values ($1,$2,'signer')", [i.team_id, userId]);
    await log(t, i.team_id, userId, "Joined as a signer");
    return i.team_id;
  });
}
export async function setMember(userId: string, teamId: string, memberId: string, to: Role | "remove") {
  const { team } = await access(userId, teamId, { treasurer: true });
  await tx(async (t) => {
    const all = await t.query<{ user_id: string; role: Role }>("select user_id, role from members where team_id = $1 for update", [
      team.id,
    ]);
    const m = all.find((x) => x.user_id === uuid(memberId));
    if (!m) throw new NotFound();
    if (m.role === "treasurer" && to !== "treasurer" && all.filter((x) => x.role === "treasurer").length === 1)
      throw new UserError("A team needs a treasurer. Make someone else treasurer first.");
    if (to === "remove") {
      await t.query("delete from members where team_id = $1 and user_id = $2", [team.id, memberId]);
      if (all.length <= 2 && team.approval_threshold_cents !== null) {
        await t.query("update teams set approval_threshold_cents = null where id = $1", [team.id]);
        await log(t, team.id, userId, "Changed the approval limit", "Turned off because only one person is left");
      }
    } else await t.query("update members set role = $3 where team_id = $1 and user_id = $2", [team.id, memberId, to]);
    await log(t, team.id, userId, to === "remove" ? "Removed a team member" : `Made a member ${to}`);
  });
}

// ---------- Pages for families: no account, no other family's details ----------
export async function teamPage(token: string) {
  const team = await one<Team>(`${TEAM_SQL} where t.parent_token = $1`, [token]);
  if (!team) return null;
  const [families, version, plan, txns, rec, two] = await Promise.all([
    loadFamilies(team.id),
    loadVersion(team.id),
    loadPlan(team.id),
    loadTxns(team.id),
    one<{ month: string; difference_cents: number }>(
      "select month, difference_cents from reconciliations where team_id = $1 order by month desc limit 1",
      [team.id],
    ),
    one<{ n: number }>("select count(*)::int n from members where team_id = $1", [team.id]),
  ]);
  const active = families.filter((f) => !f.archived),
    now = today();
  const st = active.map((f) => familyStatus(f.fee_override_cents ?? version?.fee_cents ?? 0, familyPaid(txns, f.id), plan, now));
  const posted = txns.filter((t) => t.status === "posted");
  return {
    name: team.name,
    sport: team.sport,
    season: team.season,
    closed: !!team.closed_on,
    balance: balance(team.opening_cents, txns),
    opening: team.opening_cents,
    budget: version && {
      version: version.version,
      lines: version.lines,
      fee: version.fee_cents,
      note: version.note,
      published: version.published_at,
    },
    spending: posted
      .filter((t) => t.kind === "expense")
      .map((t) => ({ date: t.date, category: t.category, description: t.description, amount_cents: t.amount_cents })),
    actual: Object.fromEntries(
      [...new Set(posted.map((t) => `${t.kind}:${t.category}`))].map((k) => [
        k,
        posted.filter((t) => `${t.kind}:${t.category}` === k).reduce((a, t) => a + t.amount_cents, 0),
      ]),
    ) as Record<string, number>,
    // With very few families a count could point at one of them, so it is left out.
    progress: active.length >= 5 && version ? { upToDate: st.filter((s) => s.state !== "behind").length, families: active.length } : null,
    collected: version ? { paid: st.reduce((a, s) => a + Math.min(s.paid, s.fee), 0), expected: st.reduce((a, s) => a + s.fee, 0) } : null,
    checks: {
      reconciled: rec && { month: rec.month, matches: rec.difference_cents === 0 },
      twoPeople: two!.n > 1,
      limit: hasPass(team) ? team.approval_threshold_cents : null,
    },
  };
}
export async function familyPage(token: string) {
  const f = await one<Family & { team_id: string }>(
    "select id, team_id, label, fee_override_cents, token from families where token = $1 and not archived",
    [token],
  );
  if (!f) return null;
  const team = (await one<Team>(`${TEAM_SQL} where t.id = $1`, [f.team_id]))!;
  const [version, plan, payments, vote] = await Promise.all([
    loadVersion(team.id),
    loadPlan(team.id),
    q<Txn>(
      "select id, kind, category, description, amount_cents, date, family_id, status, cash from transactions where family_id = $1 and status = 'posted' order by date desc",
      [f.id],
    ),
    one<{ vote: "approve" | "question"; comment: string }>(
      "select vote, comment from budget_votes where family_id = $1 and version_id = (select id from budget_versions where team_id = $2 order by version desc limit 1)",
      [f.id, team.id],
    ),
  ]);
  const fee = f.fee_override_cents ?? version?.fee_cents ?? 0;
  return {
    label: f.label,
    team: { name: team.name, season: team.season, pay_to: team.pay_to, page: team.parent_token, closed: !!team.closed_on },
    version: version && { version: version.version, expense: version.expense_cents, reapproval: version.reapproval, note: version.note },
    vote,
    status: familyStatus(fee, familyPaid(payments, f.id), plan, today()),
    plan: scaleInstalments(plan, fee),
    payments: payments.map((p) => ({ date: p.date, amount_cents: p.amount_cents, description: p.description })),
  };
}
export async function castVote(token: string, version: number, vote: string, comment: string) {
  if (vote !== "approve" && vote !== "question") throw new UserError("Choose one of the two answers.");
  const c = text(comment, "your question", 500, vote === "question");
  const f = await one<{ id: string; team_id: string }>(
    "select f.id, f.team_id from families f join teams t on t.id = f.team_id where f.token = $1 and not f.archived and t.closed_on is null",
    [token],
  );
  if (!f) throw new NotFound();
  const v = await loadVersion(f.team_id);
  if (!v || v.version !== version)
    throw new UserError("The budget changed since you opened this page. Refresh, look it over, and answer again.");
  await q(
    "insert into budget_votes(version_id, family_id, vote, comment) values ($1,$2,$3,$4) on conflict (version_id, family_id) do update set vote=$3, comment=$4, voted_at=now()",
    [v.id, f.id, vote, vote === "question" ? c : ""],
  );
}

// ---------- Associations ----------
export type Association = { id: string; name: string; join_code: string; plan_until: string | null };
export const myAssociation = (userId: string) =>
  one<Association>("select id, name, join_code, plan_until from associations where owner_id = $1 order by created_at limit 1", [userId]);
export async function createAssociation(userId: string, name: string) {
  const n = text(name, "the association's name", 100);
  if (await myAssociation(userId)) throw new UserError("You already have an association.");
  const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const code = Array.from({ length: 10 }, () => A[randomInt(A.length)]).join("");
  await q("insert into associations(name, owner_id, join_code) values ($1,$2,$3)", [n, userId, code]);
}
export async function linkAssociation(userId: string, teamId: string, code: string) {
  const { team } = await edit(userId, teamId);
  if (!code.trim()) {
    await q("update teams set association_id = null where id = $1", [team.id]);
    await log(conn, team.id, userId, "Left the association");
    return;
  }
  if (team.is_sample) throw new UserError("The sample team cannot join an association.");
  await tx(async (t) => {
    const [a] = await t.query<{ id: string; name: string }>("select id, name from associations where join_code = $1 for update", [
      code.toUpperCase().replace(/[^A-Z0-9]/g, ""),
    ]);
    if (!a) throw new UserError("No association uses that code. Check it with your association treasurer.");
    if ((await t.query("select 1 from teams where association_id = $1 and id <> $2", [a.id, team.id])).length >= ASSOCIATION_TEAM_LIMIT)
      throw new UserError(`That association already has ${ASSOCIATION_TEAM_LIMIT} teams, which is the plan's limit.`);
    await t.query("update teams set association_id = $2 where id = $1", [team.id, a.id]);
    await log(t, team.id, userId, "Joined an association", a.name);
  });
}
/** Totals only. Family names and balances are never loaded into this result. */
export async function associationOverview(userId: string) {
  const a = await myAssociation(userId);
  if (!a) return null;
  const active = !!a.plan_until && a.plan_until >= today();
  if (!active) return { association: a, active, teams: [] };
  const teams = await q<Team>(`${TEAM_SQL} where t.association_id = $1 order by t.name`, [a.id]);
  return {
    association: a,
    active,
    teams: await Promise.all(
      teams.map(async (t) => {
        const [v, txns, rec, votes] = await Promise.all([
          loadVersion(t.id),
          loadTxns(t.id),
          one<{ month: string; difference_cents: number }>(
            "select month, difference_cents from reconciliations where team_id = $1 order by month desc limit 1",
            [t.id],
          ),
          one<{ yes: number; ask: number; n: number }>(
            "select (select count(*)::int from families where team_id = $1 and not archived) n, count(*) filter (where vote = 'approve')::int yes, count(*) filter (where vote = 'question')::int ask from budget_votes b join families f on f.id = b.family_id and not f.archived where version_id = (select id from budget_versions where team_id = $1 order by version desc limit 1)",
            [t.id],
          ),
        ]);
        const ex = txns.filter((x) => x.kind === "expense" && x.status === "posted");
        return {
          id: t.id,
          name: t.name,
          season: t.season,
          closed: !!t.closed_on,
          balance: balance(t.opening_cents, txns),
          budget: v && { version: v.version, expense: v.expense_cents },
          votes: votes!,
          spent: ex.reduce((s, x) => s + x.amount_cents, 0),
          noReceipt: ex.filter((x) => !x.receipts).length,
          pending: txns.filter((x) => x.kind === "expense" && x.status === "pending").length,
          rec,
        };
      }),
    ),
  };
}

// ---------- Test checkout ----------
export async function testCheckout(userId: string, plan: "season" | "association", targetId: string) {
  if (billingMode() !== "test") throw new UserError("Checkout is turned off.");
  const now = today(),
    next = (from: string | null) => addDays(from && from >= now ? from : now, 365);
  if (plan === "season") {
    const { team } = await access(userId, targetId, { treasurer: true });
    if (team.is_sample) throw new UserError("The sample team already has every feature.");
    await tx(async (t) => {
      await t.query("update teams set plan_until = $2 where id = $1", [team.id, next(team.plan_until)]);
      await t.query("insert into orders(user_id, plan, team_id, amount_cents, mode) values ($1,'season',$2,$3,'test')", [
        userId,
        team.id,
        PRICES.season,
      ]);
      await log(t, team.id, userId, "Added a Season Pass", "Test mode, nothing charged");
    });
  } else {
    const a = await myAssociation(userId);
    if (!a || a.id !== targetId) throw new NotFound();
    await tx(async (t) => {
      await t.query("update associations set plan_until = $2 where id = $1", [a.id, next(a.plan_until)]);
      await t.query("insert into orders(user_id, plan, association_id, amount_cents, mode) values ($1,'association',$2,$3,'test')", [
        userId,
        a.id,
        PRICES.association,
      ]);
    });
  }
}
export { MAX_CENTS };

type BudgetPart = Pick<Line, "kind" | "category" | "label" | "amount_cents">;
/** True when the draft differs from what families last saw. Line order does not count as a change. */
export function budgetChanged(posted: { lines: BudgetPart[]; fee_cents: number } | null | undefined, lines: BudgetPart[], fee: number) {
  const key = (x: BudgetPart[]) => JSON.stringify(x.map((l) => [l.kind, l.category, l.label, l.amount_cents].join("|")).sort());
  return !posted || key(posted.lines) !== key(lines) || posted.fee_cents !== fee;
}
