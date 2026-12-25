import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Copy } from "@/components/client";
import { Field } from "@/components/ui";
import { associationOverview } from "@/server/book";
import { requireUser } from "@/server/session";
import { money } from "@/lib/money";
import { niceDate, niceMonth } from "@/lib/dates";
import { createAssociation } from "../../actions";
export const metadata: Metadata = { title: "Association" };
export default async function Page() {
  const u = await requireUser(),
    o = await associationOverview(u.id);
  if (!o)
    return (
      <div className="max-w-xl">
        <h1>Set up your association</h1>
        <p className="mt-2">
          You get a code to share with team treasurers. Each one chooses to link their team. You see totals and progress, never family names
          or balances.
        </p>
        <ActionForm action={createAssociation} submit="Create association" className="box mt-6 grid gap-4 p-5">
          <Field label="Association name" name="name" required maxLength={100} />
        </ActionForm>
      </div>
    );
  const a = o.association;
  return (
    <>
      <h1>{a.name}</h1>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span>
          Team code: <strong className="font-display text-xl tracking-wide">{a.join_code}</strong>
        </span>
        <Copy text={a.join_code} label="Copy code" />
      </div>
      {!o.active ? (
        <section className="box mt-6 p-6">
          <h2>Turn on the overview</h2>
          <p className="mt-2 max-w-prose">
            The Association plan gives up to 20 linked teams the Season Pass and shows their progress here. Teams can link with the code
            now.
          </p>
          <Link className="btn btn-primary mt-4" href="/app/upgrade?plan=association">
            See the Association plan
          </Link>
        </section>
      ) : (
        <>
          <p className="mt-2 text-slate">
            Plan runs to {niceDate(a.plan_until!)}. {o.teams.length} of 20 teams linked.
          </p>
          {o.teams.length === 0 ? (
            <p className="box mt-6 p-5">No teams yet. Send treasurers the code. They enter it in their team’s Settings.</p>
          ) : (
            <div className="box mt-6 overflow-x-auto" tabIndex={0} role="region" aria-label="Teams">
              <table className="sheet min-w-[52rem]">
                <thead>
                  <tr>
                    <th>Team</th>
                    <th>Budget</th>
                    <th>Family approval</th>
                    <th className="num">Spent</th>
                    <th className="num">Balance</th>
                    <th>Last reconciled</th>
                    <th className="num">No receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {o.teams.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <strong>{t.name}</strong>
                        <span className="block text-slate">
                          {t.season}
                          {t.closed ? ". Closed" : ""}
                        </span>
                      </td>
                      <td>
                        {t.budget ? (
                          `Version ${t.budget.version}, ${money(t.budget.expense)}`
                        ) : (
                          <span className="font-semibold text-redline">Not posted</span>
                        )}
                      </td>
                      <td>
                        {t.votes.yes} of {t.votes.n}
                        {t.votes.ask > 0 && <span className="block text-slate">{t.votes.ask} with questions</span>}
                      </td>
                      <td className="num">{money(t.spent)}</td>
                      <td className={`num ${t.balance < 0 ? "font-semibold text-redline" : ""}`}>{money(t.balance)}</td>
                      <td>
                        {t.rec ? (
                          <>
                            {niceMonth(t.rec.month)}
                            {t.rec.difference_cents !== 0 && (
                              <span className="block font-semibold text-redline">Off by {money(Math.abs(t.rec.difference_cents))}</span>
                            )}
                          </>
                        ) : (
                          <span className="font-semibold text-redline">Never</span>
                        )}
                      </td>
                      <td className="num">{t.noReceipt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}
