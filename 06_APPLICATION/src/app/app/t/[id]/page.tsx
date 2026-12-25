import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Copy } from "@/components/client";
import { Cell, RinkBar } from "@/components/ui";
import { bankInbox, getActivity } from "@/server/book";
import { lastMonth } from "@/server/sample";
import { origin, pageBook } from "@/server/session";
import { money } from "@/lib/money";
import { niceDate, niceMonth } from "@/lib/dates";
import { pendingTotal } from "@/lib/ledger";
import { decide } from "../../../actions";
export const metadata: Metadata = { title: "Overview" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params,
    { book: b, user } = await pageBook(id),
    base = `/app/t/${id}`,
    st = b.active.map((f) => b.status.get(f.id)!);
  const [act, inbox, site] = await Promise.all([getActivity(user.id, id, 6), b.pass ? bankInbox(b) : null, origin()]);
  const paid = st.reduce((a, s) => a + Math.min(s.paid, s.fee), 0),
    expected = st.reduce((a, s) => a + s.fee, 0),
    behind = st.filter((s) => s.state === "behind"),
    pending = b.txns.filter((t) => t.status === "pending" && t.kind === "expense"),
    qs = b.votes.filter((v) => v.vote === "question" && b.active.some((f) => f.id === v.family_id)),
    lm = lastMonth();
  const T = b.role === "treasurer" && !b.team.closed_on;
  const todo: [string, string, string][] = [];
  if (T) {
    if (!b.active.length) todo.push(["Add your families", "Paste a list, one per line.", "/families"]);
    else if (!b.version) todo.push(["Post the budget", "List the costs and Dueline works out the fee.", "/budget"]);
    else if (!b.plan.length && b.version.fee_cents > 0)
      todo.push(["Set payment dates", "Split the fee into smaller payments.", "/budget#plan"]);
    if (inbox?.fresh.length)
      todo.push([
        `Match ${inbox.fresh.length} bank ${inbox.fresh.length === 1 ? "row" : "rows"}`,
        "Imported and waiting for you to confirm.",
        "/bank",
      ]);
    if (qs.length)
      todo.push([
        `Answer ${qs.length} budget ${qs.length === 1 ? "question" : "questions"}`,
        "Families asked before approving.",
        "/budget#answers",
      ]);
    if (behind.length)
      todo.push([
        `Remind ${behind.length} ${behind.length === 1 ? "family" : "families"}`,
        `${money(behind.reduce((a, s) => a + s.behind, 0))} is past its date. A message is ready to copy.`,
        "/families",
      ]);
    if (b.pass && b.team.opening_date <= lm.end && !b.recs.some((r) => r.month === lm.month) && b.txns.length)
      todo.push([`Reconcile ${niceMonth(lm.month)}`, "Compare the books with the bank statement.", `/statement?month=${lm.month}`]);
  }
  return (
    <div className="grid gap-6">
      <h1>Overview</h1>
      {pending.length > 0 && (
        <section className="box border-l-[6px] border-l-tape p-5">
          <h2>Waiting for approval</h2>
          <ul className="mt-2 divide-y divide-rule">
            {pending.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span>
                  <strong>{money(t.amount_cents)}</strong> for {t.description}
                  <span className="block text-slate">
                    {t.category}, {niceDate(t.date)}
                  </span>
                </span>
                {t.created_by === user.id ? (
                  <span className="text-slate">Someone else needs to approve this</span>
                ) : (
                  <span className="flex gap-2">
                    <ActionForm
                      action={decide}
                      submit="Approve"
                      hidden={{ team: id, txn: t.id, approve: "yes" }}
                      label={`Approve ${t.description}`}
                    />
                    <ActionForm
                      action={decide}
                      submit="Decline"
                      kind="plain"
                      hidden={{ team: id, txn: t.id, approve: "no" }}
                      label={`Decline ${t.description}`}
                    />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {expected > 0 && (
        <section className="box p-5">
          <RinkBar paid={paid} expected={expected} />
        </section>
      )}
      <section className="box grid divide-y divide-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Cell label="Balance in the books" note={pendingTotal(b.txns) ? `${money(pendingTotal(b.txns))} awaiting approval` : undefined}>
          {money(b.balance)}
        </Cell>
        <Cell label="Families up to date">{b.active.length ? `${b.active.length - behind.length} of ${b.active.length}` : "None yet"}</Cell>
        <Cell label="Approved the budget">
          {b.version
            ? `${b.votes.filter((v) => v.vote === "approve" && b.active.some((f) => f.id === v.family_id)).length} of ${b.active.length}`
            : "Not posted"}
        </Cell>
      </section>
      {todo.length > 0 ? (
        <section className="box">
          <h2 className="border-b border-rule p-4">Next for you</h2>
          <ul className="divide-y divide-rule">
            {todo.map(([a, c, h]) => (
              <li key={a}>
                <Link href={base + h} className="block p-4 hover:bg-ice">
                  <strong className="text-blueline underline underline-offset-3">{a}</strong>
                  <span className="block text-slate">{c}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        T && <p className="box p-4">Nothing needs you right now.</p>
      )}
      <section className="box p-5">
        <h2>Page for parents</h2>
        <p className="mt-2">Shows the budget, every expense and overall progress. No family is named. Anyone with the link can open it.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Copy text={`${site}/p/${b.team.parent_token}`} label="Copy team page link" />
          <Link className="btn btn-plain" href={`/p/${b.team.parent_token}`}>
            See what parents see
          </Link>
        </div>
      </section>
      <section className="box">
        <h2 className="border-b border-rule p-4">Recent activity</h2>
        <ul className="divide-y divide-rule">
          {act.map((a) => (
            <li key={a.id} className="p-4">
              {a.action}
              {a.detail && `: ${a.detail}`}
              <span className="block text-slate">
                {a.name ?? "Former member"},{" "}
                {a.at.toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric" })}
              </span>
            </li>
          ))}
        </ul>
        <p className="border-t border-rule p-4">
          <Link className="link" href={`${base}/settings#activity`}>
            See all activity
          </Link>
        </p>
      </section>
    </div>
  );
}
