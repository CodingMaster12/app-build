import type { Metadata } from "next";
import { ActionForm, PrintButton } from "@/components/client";
import { Locked } from "@/components/ui";
import { pageBook } from "@/server/session";
import { money } from "@/lib/money";
import { splitSurplus } from "@/lib/fees";
import { setClosed } from "../../../../actions";
export const metadata: Metadata = { title: "Finish the season" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params,
    { book: b } = await pageBook(id);
  if (!b.pass)
    return (
      <Locked team={id} what="Season close">
        <p>Work out a fair share of any money left over and lock the books.</p>
      </Locked>
    );
  const paid = b.active.map((f) => b.status.get(f.id)!.paid),
    split = splitSurplus(b.balance, paid),
    open = b.txns.filter((t) => t.status === "posted" && t.cash && !t.cleared_on).length,
    wait = b.txns.filter((t) => t.status === "pending").length,
    owe = b.active.filter((f) => b.status.get(f.id)!.owing > 0).length;
  const checks: [boolean, string][] = [
    [!wait, wait ? "Expenses are still waiting for approval" : "No expenses are waiting for approval"],
    [
      !open,
      open ? `${open} ${open === 1 ? "entry has" : "entries have"} not been seen at the bank` : "Every entry has been seen at the bank",
    ],
    [!owe, owe ? `${owe} ${owe === 1 ? "family still owes" : "families still owe"} fees` : "Every family has paid"],
    [b.balance >= 0, b.balance < 0 ? "The team has spent more than it has" : "The team is not in debt"],
  ];
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Finish the season</h1>
        <div className="no-print">
          <PrintButton />
        </div>
      </div>
      <section className="box p-5">
        <h2>Before you close</h2>
        <ul className="mt-2 space-y-1">
          {checks.map(([ok, l]) => (
            <li key={l}>
              <strong className={ok ? "text-signed" : "text-redline"}>{ok ? "Done" : "To do"}:</strong> {l}
            </li>
          ))}
        </ul>
      </section>
      <section className="box">
        <div className="p-5">
          <h2>What is left: {money(b.balance)}</h2>
          <p className="mt-2 max-w-prose">
            Shared in proportion to what each family paid. <strong>Check your association’s rules first.</strong> Some do not let teams
            return leftover money, and fundraised or sponsor money may have its own rules.
          </p>
        </div>
        {b.balance > 0 && (
          <table className="sheet border-t border-rule">
            <thead>
              <tr>
                <th>Family</th>
                <th className="num">Paid</th>
                <th className="num">Still owes</th>
                <th className="num">Share</th>
              </tr>
            </thead>
            <tbody>
              {b.active.map((f, i) => (
                <tr key={f.id}>
                  <td>{f.label}</td>
                  <td className="num">{money(paid[i]!)}</td>
                  <td className="num">{money(b.status.get(f.id)!.owing)}</td>
                  <td className="num font-semibold">{money(split[i]!)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {b.role === "treasurer" && (
        <section className="no-print box p-5">
          <h2>{b.team.closed_on ? "This season is closed" : "Close the season"}</h2>
          <p className="mt-2 mb-4">
            {b.team.closed_on
              ? "Reopen it if you need to fix something."
              : "Closing locks the records. Everyone can still read them, and you can reopen."}
          </p>
          <ActionForm
            action={setClosed}
            submit={b.team.closed_on ? "Reopen the season" : "Close the season"}
            kind="plain"
            hidden={{ team: id, closed: b.team.closed_on ? "no" : "yes" }}
          />
        </section>
      )}
    </div>
  );
}
