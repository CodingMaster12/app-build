import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import * as auth from "@/server/auth";
import * as B from "@/server/book";
import { createSample, sampleCsv } from "@/server/sample";
import { billingMode } from "@/server/plans";
import { db, one, q } from "@/server/db";
import { addDays, monthEnd, today } from "@/lib/dates";
import { plainMoney } from "@/lib/money";

process.env.DATA_DIR = "memory";
const now = today(),
  pw = "correct horse battery";
const user = async (n = "u") =>
  (await auth.signUp({ email: `${n}-${randomUUID()}@example.com`, name: n, password: pw, adult: true }, randomUUID())).user;
const team = async (u: string, pass = true) => {
  const id = await B.createTeam(u, {
    name: "Herons",
    sport: "Hockey",
    season: "2026-27",
    opening: "100",
    openingDate: addDays(now, -100),
    payTo: "t@example.com",
  });
  if (pass) await B.testCheckout(u, "season", id);
  return id;
};
const ready = async (pass = true) => {
  const u = await user(),
    t = await team(u.id, pass);
  await B.addFamilies(u.id, t, "Abara, a@example.com\nBouchard\nLee (blue)\nLee (red)\nNair");
  await B.addLine(u.id, t, { kind: "expense", category: "Tournaments", label: "T", amount: "1000" });
  await B.publishBudget(u.id, t, "");
  await B.setPlan(u.id, t, { count: "2", first: addDays(now, -10), every: "month", deposit: "" });
  const book = await B.getBook(u.id, t);
  return { u: u.id, t, book, fam: (l: string) => book.families.find((f) => f.label.startsWith(l))! };
};
beforeAll(async () => {
  await db();
});
afterAll(async () => {
  await (await db()).close();
});

describe("accounts", () => {
  it("signs in, keeps only hashes, signs out", async () => {
    const e = `${randomUUID()}@Example.com`;
    const s = await auth.signUp({ email: e, name: "A", password: pw, adult: true });
    expect((await auth.userForToken(s.token))?.email).toBe(e.toLowerCase());
    expect(await one("select 1 from sessions where token_hash = $1", [s.token])).toBeNull();
    expect((await one<{ pw_hash: string }>("select pw_hash from users where id = $1", [s.user.id]))!.pw_hash).not.toContain(pw);
    await auth.endSession(s.token);
    expect(await auth.userForToken(s.token)).toBeNull();
    await expect(auth.logIn({ email: e, password: pw })).resolves.toBeTruthy();
  });
  it("gives the same message for a wrong password and an unknown email", async () => {
    const u = await user();
    const a = await auth.logIn({ email: u.email, password: "nope nope nope" }).catch((e) => e.message),
      b = await auth.logIn({ email: "nobody@example.com", password: "nope nope nope" }).catch((e) => e.message);
    expect(a).toBe(b);
  });
  it("refuses minors, weak passwords and duplicates", async () => {
    await expect(auth.signUp({ email: "x@example.com", name: "x", password: pw, adult: false })).rejects.toThrow("18");
    await expect(auth.signUp({ email: "x@example.com", name: "x", password: "short", adult: true })).rejects.toThrow("10 characters");
    const u = await user();
    await expect(auth.signUp({ email: u.email.toUpperCase(), name: "x", password: pw, adult: true })).rejects.toThrow(
      "already has an account",
    );
  });
  it("recovers once, ends old sessions, issues a new code", async () => {
    const s = await auth.signUp({ email: `${randomUUID()}@example.com`, name: "A", password: pw, adult: true });
    const r = await auth.recover({ email: s.user.email, code: s.recoveryCode.toLowerCase(), password: "another long one" });
    expect(await auth.userForToken(s.token)).toBeNull();
    expect(r.recoveryCode).not.toBe(s.recoveryCode);
    await expect(auth.recover({ email: s.user.email, code: s.recoveryCode, password: "another long one" })).rejects.toThrow("do not match");
  });
  it("limits password guessing", async () => {
    const e = `${randomUUID()}@example.com`;
    const m: string[] = [];
    for (let i = 0; i < 11; i++) m.push(await auth.logIn({ email: e, password: "guess guess" }, randomUUID()).catch((x) => x.message));
    expect(m[9]).toContain("do not match");
    expect(m[10]).toContain("Too many");
  });
});

describe("access control", () => {
  it("hides a team from everyone else, for every operation", async () => {
    const { u, t, fam } = await ready(),
      other = (await user()).id,
      id = randomUUID();
    void u;
    const calls: [string, () => Promise<unknown>][] = [
      ["getBook", () => B.getBook(other, t)],
      ["updateTeam", () => B.updateTeam(other, t, { name: "x", season: "x", payTo: "", opening: "0", threshold: "" })],
      ["deleteTeam", () => B.deleteTeam(other, t, "Herons")],
      ["setClosed", () => B.setClosed(other, t, true)],
      ["rotateParentLink", () => B.rotateParentLink(other, t)],
      ["addFamilies", () => B.addFamilies(other, t, "X")],
      ["updateFamily", () => B.updateFamily(other, t, fam("Abara").id, { label: "x", contact: "", aliases: "", override: "" })],
      ["setArchived", () => B.setArchived(other, t, fam("Abara").id, true)],
      ["rotateFamilyLink", () => B.rotateFamilyLink(other, t, fam("Abara").id)],
      ["addLine", () => B.addLine(other, t, { kind: "expense", category: "Other", label: "", amount: "1" })],
      ["removeLine", () => B.removeLine(other, t, id)],
      ["publishBudget", () => B.publishBudget(other, t, "")],
      ["setPlan", () => B.setPlan(other, t, { count: "1", first: now, every: "month", deposit: "" })],
      [
        "recordIncome",
        () => B.recordIncome(other, t, { familyId: fam("Abara").id, category: "", description: "", amount: "1", date: now }),
      ],
      ["recordExpense", () => B.recordExpense(other, t, { category: "Other", description: "x", amount: "1", date: now, paidByFamily: "" })],
      ["decide", () => B.decide(other, t, id, true)],
      ["voidTxn", () => B.voidTxn(other, t, id, "x")],
      ["setCleared", () => B.setCleared(other, t, id, now)],
      ["addReceipt", () => B.addReceipt(other, t, id, new Uint8Array([1]))],
      ["listReceipts", () => B.listReceipts(other, t)],
      ["getReceipt", () => B.getReceipt(other, t, id)],
      ["importCsv", () => B.importCsv(other, t, "a", false)],
      ["confirmRow", () => B.confirmRow(other, t, id, { type: "existing", id })],
      ["confirmSure", () => B.confirmSure(other, t, [])],
      ["setRow", () => B.setRow(other, t, id, "ignored")],
      ["clearInbox", () => B.clearInbox(other, t)],
      ["saveReconciliation", () => B.saveReconciliation(other, t, { month: now.slice(0, 7), statement: "0", note: "" })],
      ["getActivity", () => B.getActivity(other, t)],
      ["createInvite", () => B.createInvite(other, t)],
      ["setMember", () => B.setMember(other, t, other, "treasurer")],
      ["linkAssociation", () => B.linkAssociation(other, t, "X")],
      ["testCheckout", () => B.testCheckout(other, "season", t)],
    ];
    for (const [name, call] of calls) await expect(call(), name).rejects.toThrow("could not find");
    await expect(B.getBook(other, "not-a-uuid")).rejects.toThrow("could not find");
  });
  it("stops one team's treasurer from using another team's ids", async () => {
    const a = await ready(),
      b = await ready();
    await expect(
      B.recordIncome(a.u, a.t, { familyId: b.fam("Abara").id, category: "", description: "", amount: "5", date: now }),
    ).rejects.toThrow("could not find");
    await expect(B.updateFamily(a.u, a.t, b.fam("Abara").id, { label: "zz", contact: "", aliases: "", override: "" })).rejects.toThrow(
      "could not find",
    );
    await B.recordExpense(b.u, b.t, { category: "Other", description: "x", amount: "5", date: now, paidByFamily: "" });
    const x = (await B.getBook(b.u, b.t)).txns[0]!;
    await expect(B.voidTxn(a.u, a.t, x.id, "x")).rejects.toThrow();
    expect((await B.getBook(b.u, b.t)).txns[0]!.status).toBe("posted");
  });
});

describe("budget and fees", () => {
  it("posts, votes, flags a large change and keeps the plan exact", async () => {
    const { u, t, book, fam } = await ready();
    expect(book.version!.fee_cents).toBe(20000);
    expect(book.plan.map((p) => p.amount_cents)).toEqual([10000, 10000]);
    await B.castVote(fam("Abara").token, 1, "approve", "");
    await expect(B.castVote(fam("Abara").token, 1, "question", "")).rejects.toThrow("question");
    await B.castVote(fam("Nair").token, 1, "question", "Why?");
    expect((await B.getBook(u, t)).votes).toHaveLength(2);
    await B.addLine(u, t, { kind: "expense", category: "Other", label: "More", amount: "333.33" });
    await B.publishBudget(u, t, "Added");
    const n = await B.getBook(u, t);
    expect(n.version).toMatchObject({ version: 2, reapproval: true, fee_cents: 26700 });
    expect(n.votes).toHaveLength(0);
    expect(n.plan.reduce((a, p) => a + p.amount_cents, 0)).toBe(26700);
    await expect(B.castVote(fam("Abara").token, 1, "approve", "")).rejects.toThrow("changed");
  });
  it("clamps month-end dates", async () => {
    const { u, t } = await ready();
    await B.setPlan(u, t, { count: "3", first: "2027-01-31", every: "month", deposit: "50" });
    expect((await B.getBook(u, t)).plan.map((p) => [p.due_date, p.amount_cents])).toEqual([
      ["2027-01-31", 5000],
      ["2027-02-28", 7500],
      ["2027-03-31", 7500],
    ]);
  });
  it("refuses a budget the fees cannot cover", async () => {
    const { u, t, book } = await ready();
    for (const f of book.families) await B.updateFamily(u, t, f.id, { label: f.label, contact: "", aliases: "", override: "10" });
    await expect(B.publishBudget(u, t, "")).rejects.toThrow("do not cover");
  });
  it("refuses duplicate family names", async () => {
    const { u, t } = await ready();
    await expect(B.addFamilies(u, t, "abara")).rejects.toThrow("already");
  });
});

describe("ledger, approvals and credits", () => {
  it("credits a family that paid for something without moving cash", async () => {
    const { u, t, fam } = await ready();
    await B.recordExpense(u, t, { category: "Other", description: "Pucks", amount: "80", date: now, paidByFamily: fam("Nair").id });
    let b = await B.getBook(u, t);
    expect(b.balance).toBe(10000);
    expect(b.status.get(fam("Nair").id)!.paid).toBe(8000);
    await B.voidTxn(u, t, b.txns.find((x) => x.kind === "expense")!.id, "Wrong");
    b = await B.getBook(u, t);
    expect(b.status.get(fam("Nair").id)!.paid).toBe(0);
    expect(b.txns.every((x) => x.status === "void")).toBe(true);
  });
  it("needs a different person to approve, once", async () => {
    const { u, t } = await ready(),
      s = (await user("signer")).id;
    const set = (threshold: string) => B.updateTeam(u, t, { name: "Herons", season: "S", payTo: "", opening: "100", threshold });
    await expect(set("200")).rejects.toThrow("second signer");
    const tok = await B.createInvite(u, t);
    await expect(B.acceptInvite(u, tok)).rejects.toThrow("already on this team");
    await B.acceptInvite(s, tok);
    await expect(B.acceptInvite((await user()).id, tok)).rejects.toThrow("expired");
    await set("200");
    const r = await B.recordExpense(u, t, { category: "Other", description: "Bus", amount: "200", date: now, paidByFamily: "" });
    expect(r.pending).toBe(true);
    expect((await B.getBook(u, t)).balance).toBe(10000);
    await expect(B.decide(u, t, r.id, true)).rejects.toThrow("Someone other");
    await B.decide(s, t, r.id, true);
    expect((await B.getBook(u, t)).balance).toBe(-10000);
    await expect(B.decide(s, t, r.id, false)).rejects.toThrow("already decided");
    await expect(B.recordExpense(s, t, { category: "Other", description: "x", amount: "1", date: now, paidByFamily: "" })).rejects.toThrow(
      "Only the treasurer",
    );
    await expect(B.setMember(u, t, u, "remove")).rejects.toThrow("needs a treasurer");
    await B.setMember(u, t, s, "remove");
    expect((await B.getBook(u, t)).team.approval_threshold_cents).toBeNull();
  });
  it("refuses future dates and bad amounts", async () => {
    const { u, t } = await ready();
    const e = (amount: string, date: string) =>
      B.recordExpense(u, t, { category: "Other", description: "x", amount, date, paidByFamily: "" });
    await expect(e("5", addDays(now, 2))).rejects.toThrow("future");
    await expect(e("-5", now)).rejects.toThrow("more than zero");
    await expect(e("abc", now)).rejects.toThrow("dollars");
    await expect(B.recordExpense(u, t, { category: "Yachts", description: "x", amount: "5", date: now, paidByFamily: "" })).rejects.toThrow(
      "category",
    );
  });
  it("checks receipt contents, not names", async () => {
    const { u, t } = await ready();
    const { id } = await B.recordExpense(u, t, { category: "Other", description: "x", amount: "5", date: now, paidByFamily: "" });
    await expect(B.addReceipt(u, t, id, new TextEncoder().encode("<script>alert(1)</script>"))).rejects.toThrow("JPEG");
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    await B.addReceipt(u, t, id, png);
    const [r] = await B.listReceipts(u, t);
    const g = await B.getReceipt(u, t, r!.id);
    expect(g.mime).toBe("image/png");
    expect([...g.data]).toEqual([...png]);
    await expect(B.getReceipt((await user()).id, t, r!.id)).rejects.toThrow("could not find");
    await expect(B.addReceipt(u, t, id, new Uint8Array(1_000_001))).rejects.toThrow("1 MB");
  });
});

describe("bank", () => {
  const csv = (...r: string[]) => ["Date,Description,Withdrawals,Deposits", ...r].join("\n");
  it("imports once, matches, learns a sender, undoes", async () => {
    const { u, t, fam } = await ready();
    const file = csv(
      `${addDays(now, -3)},E-TRANSFER ROHAN MEHTA,,100`,
      `${addDays(now, -2)},E-TRANSFER J LEE,,100`,
      `${addDays(now, -2)},E-TRANSFER A ABARA,,100`,
      `${addDays(now, -900)},OLD,,5`,
    );
    expect(await B.importCsv(u, t, file, false)).toMatchObject({ added: 3, duplicates: 0, outside: 1 });
    expect(await B.importCsv(u, t, file, false)).toMatchObject({ added: 0, duplicates: 3 });
    let inbox = await B.bankInbox(await B.getBook(u, t));
    expect(inbox.fresh.map((f) => f.suggestion.type)).toEqual(["unsure", "unsure", "family"]);
    expect(
      await B.confirmSure(
        u,
        t,
        inbox.fresh.map((f) => f.id),
      ),
    ).toBe(1);
    await B.confirmRow(u, t, inbox.fresh[0]!.id, { type: "family", id: fam("Nair").id });
    await expect(B.confirmRow(u, t, inbox.fresh[0]!.id, { type: "family", id: fam("Nair").id })).rejects.toThrow("already handled");
    expect((await B.getBook(u, t)).families.find((f) => f.label === "Nair")!.aliases).toEqual(["rohan mehta"]);
    await B.importCsv(u, t, csv(`${addDays(now, -1)},E-TRANSFER ROHAN MEHTA,,100`), false);
    inbox = await B.bankInbox(await B.getBook(u, t));
    expect(inbox.fresh.at(-1)!.suggestion).toMatchObject({ type: "family", family_id: fam("Nair").id, confidence: "high" });
    expect((await B.getBook(u, t)).balance).toBe(30000);
    await B.setRow(u, t, inbox.done[0]!.id, "new");
    expect((await B.getBook(u, t)).balance).toBe(20000);
  });
  it("does not duplicate an entry typed in by hand, and frees the row when voided", async () => {
    const { u, t, fam } = await ready();
    await B.recordIncome(u, t, { familyId: fam("Abara").id, category: "", description: "", amount: "100", date: addDays(now, -4) });
    await B.importCsv(u, t, csv(`${addDays(now, -3)},E-TRANSFER ABARA,,100`), false);
    const r = (await B.bankInbox(await B.getBook(u, t))).fresh[0]!;
    expect(r.suggestion.type).toBe("existing");
    await B.confirmSure(u, t, [r.id]);
    let b = await B.getBook(u, t);
    expect(b.balance).toBe(20000);
    expect(b.txns[0]!.cleared_on).toBe(addDays(now, -3));
    await expect(B.setCleared(u, t, b.txns[0]!.id, "")).rejects.toThrow("matched to a bank row");
    await B.voidTxn(u, t, b.txns[0]!.id, "x");
    b = await B.getBook(u, t);
    expect((await B.bankInbox(b)).fresh).toHaveLength(1);
  });
  it("only one of two simultaneous confirmations counts", async () => {
    const { u, t, fam } = await ready();
    await B.importCsv(u, t, csv(`${now},E-TRANSFER ABARA,,100`), false);
    const id = (await B.bankInbox(await B.getBook(u, t))).fresh[0]!.id;
    const r = await Promise.allSettled([1, 2, 3].map(() => B.confirmRow(u, t, id, { type: "family", id: fam("Abara").id })));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await B.getBook(u, t)).balance).toBe(20000);
  });
  it("reconciles, and asks for a note when the books are off", async () => {
    const { u, t } = await ready();
    const m = now.slice(0, 7);
    await expect(B.saveReconciliation(u, t, { month: m, statement: "90", note: "" })).rejects.toThrow("differ by $10.00");
    await B.saveReconciliation(u, t, { month: m, statement: "100", note: "" });
    expect((await B.getBook(u, t)).recs[0]).toMatchObject({ month: m, difference_cents: 0 });
    expect(monthEnd(m) >= now).toBe(true);
  });
});

describe("plans", () => {
  it("keeps paid features behind the pass but never export or viewing", async () => {
    const { u, t } = await ready(false);
    const no = "Season Pass";
    await expect(B.importCsv(u, t, "a", false)).rejects.toThrow(no);
    await expect(B.saveReconciliation(u, t, { month: now.slice(0, 7), statement: "1", note: "" })).rejects.toThrow(no);
    await expect(B.createInvite(u, t)).rejects.toThrow(no);
    await expect(B.setClosed(u, t, true)).rejects.toThrow(no);
    expect((await B.getBook(u, t)).pass).toBe(false);
    await q("update teams set plan_until = $2 where id = $1", [t, addDays(now, -1)]);
    expect((await B.getBook(u, t)).pass).toBe(false);
    await B.testCheckout(u, "season", t);
    expect((await B.getBook(u, t)).team.plan_until).toBe(addDays(now, 365));
  });
  it("limits free teams", async () => {
    const u = (await user()).id;
    await team(u, false);
    await team(u, false);
    await expect(team(u, false)).rejects.toThrow("free plan");
  });
  it("refuses a live payment key", () => {
    expect(() => billingMode({ STRIPE: "sk_live_x" })).toThrow("live");
    expect(billingMode({})).toBe("test");
  });
  it("freezes a closed season", async () => {
    const { u, t } = await ready();
    await B.setClosed(u, t, true);
    await expect(B.recordExpense(u, t, { category: "Other", description: "x", amount: "5", date: now, paidByFamily: "" })).rejects.toThrow(
      "closed",
    );
    await B.setClosed(u, t, false);
  });
});

describe("privacy", () => {
  it("shows families nothing about each other", async () => {
    const { u, t, book, fam } = await ready();
    await B.recordIncome(u, t, { familyId: fam("Abara").id, category: "", description: "private note", amount: "37", date: now });
    const page = JSON.stringify(await B.teamPage(book.team.parent_token));
    for (const f of book.families) {
      expect(page).not.toContain(f.label);
      expect(page).not.toContain(f.id);
      expect(page).not.toContain(f.token);
    }
    expect(page).not.toContain("private note");
    expect(page).not.toContain("a@example.com");
    const own = JSON.stringify(await B.familyPage(fam("Nair").token));
    expect(own).not.toContain("Abara");
    expect(own).not.toContain("3700");
    await B.rotateParentLink(u, t);
    expect(await B.teamPage(book.team.parent_token)).toBeNull();
    await B.rotateFamilyLink(u, t, fam("Nair").id);
    expect(await B.familyPage(fam("Nair").token)).toBeNull();
  });
  it("shows an association totals only, and only when linked", async () => {
    const { u, t } = await ready(false),
      a = (await user()).id;
    await B.createAssociation(a, "Maple Creek MHA");
    const org = (await B.myAssociation(a))!;
    await B.linkAssociation(u, t, org.join_code.toLowerCase());
    expect((await B.associationOverview(a))!.teams).toEqual([]);
    await B.testCheckout(a, "association", org.id);
    const o = JSON.stringify(await B.associationOverview(a));
    expect(o).toContain("Herons");
    for (const n of ["Abara", "Bouchard", "Nair", "a@example.com"]) expect(o).not.toContain(n);
    expect((await B.getBook(u, t)).pass).toBe(true);
    await B.linkAssociation(u, t, "");
    expect((await B.associationOverview(a))!.teams).toEqual([]);
    expect((await B.getBook(u, t)).pass).toBe(false);
  });
  it("deletes everything a team holds", async () => {
    const { u, t } = await ready();
    await B.importCsv(u, t, `Date,Description,Amount\n${now},A ABARA,5`, false);
    await B.confirmSure(
      u,
      t,
      (await B.bankInbox(await B.getBook(u, t))).fresh.map((f) => f.id),
    );
    const { id } = await B.recordExpense(u, t, { category: "Other", description: "x", amount: "5", date: now, paidByFamily: "" });
    await B.addReceipt(u, t, id, new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
    await expect(B.deleteTeam(u, t, "wrong")).rejects.toThrow("exactly");
    await expect(auth.deleteAccount(u, "wrong password")).rejects.toThrow("not right");
    await auth.deleteAccount(u, pw);
    for (const tb of ["families", "transactions", "bank_rows", "receipts", "activity", "budget_versions", "members"])
      expect(await one(`select 1 from ${tb} where team_id = $1`, [t]), tb).toBeNull();
    expect(await one("select 1 from users where id = $1", [u])).toBeNull();
  });
});

it("a new sample season has no unposted budget changes, and line order is not a change", async () => {
  const u = (await user()).id,
    b = await B.getBook(u, await createSample(u));
  expect(b.lines.map((l) => l.category)).toEqual(b.version!.lines.map((l) => l.category));
  expect(B.budgetChanged(b.version, b.lines, b.draft.fee)).toBe(false);
  expect(B.budgetChanged(b.version, [...b.lines].reverse(), b.draft.fee)).toBe(false);
  expect(B.budgetChanged(b.version, b.lines.slice(1), b.draft.fee)).toBe(true);
  expect(B.budgetChanged(b.version, b.lines, b.draft.fee + 1)).toBe(true);
  expect(B.budgetChanged(null, b.lines, b.draft.fee)).toBe(true);
});
it("sample season shows every kind of match", async () => {
  const u = (await user()).id,
    t = await createSample(u);
  await expect(createSample(u)).rejects.toThrow("already");
  expect(await B.importCsv(u, t, sampleCsv(), false)).toMatchObject({ added: 8, skipped: 0 });
  const b = await B.getBook(u, t);
  const { fresh } = await B.bankInbox(b);
  expect(fresh.map((f) => `${f.suggestion.type}`)).toEqual(["existing", "family", "family", "family", "unsure", "unsure", "none", "none"]);
  expect(plainMoney(b.version!.fee_cents)).toBe("536.00");
  expect([...b.status.values()].filter((s) => s.state === "behind")).toHaveLength(2);
});
