import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { VoteForm } from "./vote";
import { Copy } from "@/components/client";
import { Cell, Logo, Status } from "@/components/ui";
import { familyPage } from "@/server/book";
import { money } from "@/lib/money";
import { niceDate, today } from "@/lib/dates";
export const metadata: Metadata = { title: "Your family’s account", robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const f = await familyPage(token);
  if (!f) notFound();
  const { status: s } = f;
  const now = today();
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <header>
        <p className="cell-label">
          {f.team.name}, {f.team.season}
        </p>
        <h1 className="mt-1">{f.label}</h1>
        <p className="mt-1 text-slate">This page is private to your family. Please do not share the link.</p>
      </header>
      <main className="mt-6 grid gap-6">
        {f.version && !f.team.closed && (
          <section className={`box p-5 ${f.vote ? "" : "border-l-[6px] border-l-tape"}`}>
            <h2>
              {f.vote
                ? "Your answer on the budget"
                : f.version.reapproval
                  ? "The budget changed. Do you approve?"
                  : "Do you approve the budget?"}
            </h2>
            <p className="mt-2">
              The team plans to spend {money(f.version.expense)} this season.{" "}
              <Link className="link" href={`/p/${f.team.page}`}>
                Read the full budget
              </Link>
            </p>
            {f.version.note && (
              <p className="mt-2">
                <strong>Treasurer’s note:</strong> {f.version.note}
              </p>
            )}
            <VoteForm token={token} version={f.version.version} current={f.vote} />
          </section>
        )}
        <section className="box">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule p-4">
            <h2>Your account</h2>
            <Status s={s} />
          </div>
          <div className="grid grid-cols-2 divide-x divide-rule">
            <Cell label="Paid so far" note={`of ${money(s.fee)}`}>
              {money(s.paid)}
            </Cell>
            <Cell
              label={s.credit ? "Credit" : "Still to pay"}
              note={
                s.behind
                  ? `${money(s.behind)} from an earlier date`
                  : s.next
                    ? `Next: ${money(s.next.amount_cents)} by ${niceDate(s.next.due_date)}`
                    : undefined
              }
            >
              {money(s.credit || s.owing)}
            </Cell>
          </div>
          {s.owing > 0 && f.team.pay_to && (
            <div className="border-t border-rule p-4">
              <p>
                Send an e-Transfer to
                <strong className="block break-words">{f.team.pay_to}</strong>
                Put “{f.label}” in the message.
              </p>
              <div className="mt-2">
                <Copy text={f.team.pay_to} label="Copy address" />
              </div>
            </div>
          )}
        </section>
        {f.plan.length > 0 && (
          <section className="box">
            <h2 className="border-b border-rule p-4">Payment dates</h2>
            <table className="sheet">
              <tbody>
                {f.plan.map((p, i) => {
                  const done = s.paid >= f.plan.slice(0, i + 1).reduce((a, x) => a + x.amount_cents, 0);
                  return (
                    <tr key={p.id}>
                      <td>{niceDate(p.due_date)}</td>
                      <td className={done ? "font-semibold text-signed" : p.due_date < now ? "font-semibold text-redline" : "text-slate"}>
                        {done ? "Paid" : p.due_date < now ? "Past due" : "Upcoming"}
                      </td>
                      <td className="num">{money(p.amount_cents)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}
        <section className="box">
          <h2 className="border-b border-rule p-4">Payments we have received</h2>
          {f.payments.length ? (
            <table className="sheet">
              <tbody>
                {f.payments.map((p, i) => (
                  <tr key={i}>
                    <td>{niceDate(p.date)}</td>
                    <td>{p.description || "Payment"}</td>
                    <td className="num">{money(p.amount_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-4">None yet. After you pay, it can take a few days to show here.</p>
          )}
          <p className="border-t border-rule p-4 text-slate">Something missing or wrong? Message your treasurer. They can fix it.</p>
        </section>
      </main>
      <footer className="mt-10 border-t border-rule pt-4 text-slate">
        <Logo />
      </footer>
    </div>
  );
}
