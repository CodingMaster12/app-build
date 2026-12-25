"use server";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import * as auth from "@/server/auth";
import * as B from "@/server/book";
import { createSample } from "@/server/sample";
import { UserError } from "@/server/errors";
import { clearSession, clientIp, readSession, requireUser, setSession } from "@/server/session";

export type State = { ok?: string; error?: string; code?: string; link?: string };
const s = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v : "";
};
const safeNext = (n: string) => (/^\/(app|join)(\/[\w-]+)*$/.test(n) ? n : "/app");

async function run(fn: () => Promise<State | void>): Promise<State> {
  try {
    const r = await fn();
    revalidatePath("/", "layout");
    return r ?? { ok: "Saved." };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof UserError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong on our side and nothing was saved. Try again in a moment." };
  }
}
const mine = (fn: (userId: string, teamId: string, f: FormData) => Promise<State | void>) => async (f: FormData) =>
  run(async () => fn((await requireUser()).id, s(f, "team"), f));

// Accounts
export async function signUp(_: State, f: FormData) {
  return run(async () => {
    const r = await auth.signUp(
      { email: s(f, "email"), name: s(f, "name"), password: s(f, "password"), adult: s(f, "adult") === "yes" },
      await clientIp(),
    );
    await setSession(r.token);
    return { code: r.recoveryCode, link: safeNext(s(f, "next")) };
  });
}
export async function logIn(_: State, f: FormData) {
  return run(async () => {
    const r = await auth.logIn({ email: s(f, "email"), password: s(f, "password") }, await clientIp());
    await setSession(r.token);
    redirect(safeNext(s(f, "next")));
  });
}
export async function recover(_: State, f: FormData) {
  return run(async () => {
    const r = await auth.recover({ email: s(f, "email"), code: s(f, "code"), password: s(f, "password") }, await clientIp());
    await setSession(r.token);
    return { code: r.recoveryCode, link: "/app" };
  });
}
export async function logOut() {
  const t = await readSession();
  if (t) await auth.endSession(t);
  await clearSession();
  redirect("/");
}
export async function deleteAccount(_: State, f: FormData) {
  return run(async () => {
    const u = await requireUser();
    await auth.deleteAccount(u.id, s(f, "password"));
    await clearSession();
    redirect("/");
  });
}

// Teams
export async function createTeam(_: State, f: FormData) {
  return run(async () => {
    const u = await requireUser();
    const id = await B.createTeam(u.id, {
      name: s(f, "name"),
      sport: s(f, "sport"),
      season: s(f, "season"),
      opening: s(f, "opening"),
      openingDate: s(f, "openingDate"),
      payTo: s(f, "payTo"),
    });
    redirect(`/app/t/${id}/families`);
  });
}
export async function startSample(_: State, __: FormData) {
  void __;
  return run(async () => {
    const u = await requireUser();
    redirect(`/app/t/${await createSample(u.id)}`);
  });
}
export async function updateTeam(_: State, f: FormData) {
  return mine((u, t) =>
    B.updateTeam(u, t, {
      name: s(f, "name"),
      season: s(f, "season"),
      payTo: s(f, "payTo"),
      opening: s(f, "opening"),
      threshold: s(f, "threshold"),
    }),
  )(f);
}
export async function deleteTeam(_: State, f: FormData) {
  return mine(async (u, t) => {
    await B.deleteTeam(u, t, s(f, "typed"));
    redirect("/app");
  })(f);
}
export async function setClosed(_: State, f: FormData) {
  return mine((u, t) => B.setClosed(u, t, s(f, "closed") === "yes"))(f);
}
export async function rotateParentLink(_: State, f: FormData) {
  return mine(async (u, t) => {
    await B.rotateParentLink(u, t);
    return { ok: "New link made. The old one no longer works." };
  })(f);
}

// Families
export async function addFamilies(_: State, f: FormData) {
  return mine(async (u, t) => {
    const n = await B.addFamilies(u, t, s(f, "families"));
    return { ok: `Added ${n} ${n === 1 ? "family" : "families"}.` };
  })(f);
}
export async function updateFamily(_: State, f: FormData) {
  return mine((u, t) =>
    B.updateFamily(u, t, s(f, "family"), {
      label: s(f, "label"),
      contact: s(f, "contact"),
      aliases: s(f, "aliases"),
      override: s(f, "override"),
    }),
  )(f);
}
export async function archiveFamily(_: State, f: FormData) {
  return mine((u, t) => B.setArchived(u, t, s(f, "family"), s(f, "archived") === "yes"))(f);
}
export async function rotateFamilyLink(_: State, f: FormData) {
  return mine(async (u, t) => {
    await B.rotateFamilyLink(u, t, s(f, "family"));
    return { ok: "New link made. The old one no longer works." };
  })(f);
}

// Budget
export async function addLine(_: State, f: FormData) {
  return mine(async (u, t) => {
    await B.addLine(u, t, { kind: s(f, "kind"), category: s(f, "category"), label: s(f, "label"), amount: s(f, "amount") });
    return { ok: "Line added." };
  })(f);
}
export async function removeLine(_: State, f: FormData) {
  return mine((u, t) => B.removeLine(u, t, s(f, "line")))(f);
}
export async function publishBudget(_: State, f: FormData) {
  return mine(async (u, t) => ({ ok: `Budget version ${await B.publishBudget(u, t, s(f, "note"))} is posted.` }))(f);
}
export async function setPlan(_: State, f: FormData) {
  return mine(async (u, t) => {
    await B.setPlan(u, t, { count: s(f, "count"), first: s(f, "first"), every: s(f, "every"), deposit: s(f, "deposit") });
    return { ok: "Payment plan set." };
  })(f);
}

// Ledger
export async function recordIncome(_: State, f: FormData) {
  return mine(async (u, t) => {
    const [k, v] = [s(f, "from").slice(0, 3), s(f, "from").slice(4)];
    await B.recordIncome(u, t, {
      familyId: k === "fam" ? v : "",
      category: k === "cat" ? v : "",
      description: s(f, "description"),
      amount: s(f, "amount"),
      date: s(f, "date"),
    });
    return { ok: "Recorded." };
  })(f);
}
export async function recordExpense(_: State, f: FormData) {
  return mine(async (u, t) => {
    const r = await B.recordExpense(u, t, {
      category: s(f, "category"),
      description: s(f, "description"),
      amount: s(f, "amount"),
      date: s(f, "date"),
      paidByFamily: s(f, "paidByFamily"),
    });
    return { ok: r.pending ? "Waiting for a second signer to approve." : "Recorded." };
  })(f);
}
export async function decide(_: State, f: FormData) {
  return mine((u, t) => B.decide(u, t, s(f, "txn"), s(f, "approve") === "yes"))(f);
}
export async function voidTxn(_: State, f: FormData) {
  return mine((u, t) => B.voidTxn(u, t, s(f, "txn"), s(f, "reason")))(f);
}
export async function setCleared(_: State, f: FormData) {
  return mine((u, t) => B.setCleared(u, t, s(f, "txn"), s(f, "on")))(f);
}
export async function addReceipt(_: State, f: FormData) {
  return mine(async (u, t) => {
    const file = f.get("file");
    if (!(file instanceof File)) throw new UserError("Choose a photo or PDF of the receipt.");
    if (file.size > 1_000_000) throw new UserError("That file is over 1 MB. Take a smaller photo or export a smaller PDF.");
    await B.addReceipt(u, t, s(f, "txn"), new Uint8Array(await file.arrayBuffer()));
    return { ok: "Receipt added." };
  })(f);
}

// Bank
export async function importCsv(_: State, f: FormData) {
  return mine(async (u, t) => {
    const file = f.get("file");
    if (!(file instanceof File) || !file.size) throw new UserError("Choose the CSV file you downloaded from your bank.");
    if (file.size > 1_000_000) throw new UserError("That file is over 1 MB. Export a shorter date range.");
    const buf = await file.arrayBuffer();
    let csv: string;
    try {
      csv = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    } catch {
      csv = new TextDecoder("windows-1252").decode(buf);
    }
    const r = await B.importCsv(u, t, csv, s(f, "dayFirst") === "yes"),
      n = (x: number, a: string) => (x ? ` ${x} ${a}` : "");
    return {
      ok: `${r.added} new ${r.added === 1 ? "row" : "rows"}.${n(r.duplicates, "already imported.")}${n(r.outside, "outside this season.")}${n(r.skipped, "could not be read.")}${r.dateNote ? ` ${r.dateNote}` : ""}`,
    };
  })(f);
}
export async function confirmRow(_: State, f: FormData) {
  return mine(async (u, t) => {
    const c = s(f, "choice"),
      v = c.slice(4);
    if (!v) throw new UserError("Choose what this is first.");
    await B.confirmRow(
      u,
      t,
      s(f, "row"),
      c.startsWith("fam:")
        ? { type: "family", id: v }
        : c.startsWith("txn:")
          ? { type: "existing", id: v }
          : { type: "category", category: v, description: s(f, "description") },
    );
  })(f);
}
export async function confirmSure(_: State, f: FormData) {
  return mine(async (u, t) => {
    const n = await B.confirmSure(u, t, s(f, "rows").split(","));
    return { ok: `${n} matched.` };
  })(f);
}
export async function setRow(_: State, f: FormData) {
  return mine((u, t) => B.setRow(u, t, s(f, "row"), s(f, "to") === "ignored" ? "ignored" : "new"))(f);
}
export async function clearInbox(_: State, f: FormData) {
  return mine(async (u, t) => ({ ok: `${await B.clearInbox(u, t)} unmatched rows removed.` }))(f);
}
export async function saveReconciliation(_: State, f: FormData) {
  return mine(async (u, t) => {
    await B.saveReconciliation(u, t, { month: s(f, "month"), statement: s(f, "statement"), note: s(f, "note") });
    return { ok: "Month saved." };
  })(f);
}

// People and plans
export async function createInvite(_: State, f: FormData) {
  return mine(async (u, t) => ({
    ok: "Send this link to one person. It works once, for 7 days.",
    link: `/join/${await B.createInvite(u, t)}`,
  }))(f);
}
export async function acceptInvite(_: State, f: FormData) {
  return run(async () => {
    const u = await requireUser();
    redirect(`/app/t/${await B.acceptInvite(u.id, s(f, "token"))}`);
  });
}
export async function setMember(_: State, f: FormData) {
  return mine((u, t) =>
    B.setMember(u, t, s(f, "member"), s(f, "to") === "remove" ? "remove" : s(f, "to") === "treasurer" ? "treasurer" : "signer"),
  )(f);
}
export async function createAssociation(_: State, f: FormData) {
  return run(async () => {
    await B.createAssociation((await requireUser()).id, s(f, "name"));
  });
}
export async function linkAssociation(_: State, f: FormData) {
  return mine((u, t) => B.linkAssociation(u, t, s(f, "code")))(f);
}
export async function testCheckout(_: State, f: FormData) {
  return run(async () => {
    const u = await requireUser(),
      plan = s(f, "plan") === "association" ? "association" : "season";
    await B.testCheckout(u.id, plan, s(f, "target"));
    redirect(plan === "season" ? `/app/t/${s(f, "target")}` : "/app/association");
  });
}

// Families, by private link
export async function castVote(_: State, f: FormData) {
  return run(async () => {
    const token = s(f, "token");
    await auth.rateLimit(`vote:${token}`, 20, 60);
    await B.castVote(token, Number(s(f, "version")), s(f, "vote"), s(f, "comment"));
    return { ok: "Thanks. Your answer is recorded, and you can change it until the budget changes." };
  });
}
