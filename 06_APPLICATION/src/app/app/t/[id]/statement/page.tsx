import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, PrintButton } from "@/components/client";
import { Field, Locked } from "@/components/ui";
import { lastMonth } from "@/server/sample";
import { pageBook } from "@/server/session";
import { money, plainMoney } from "@/lib/money";
import { addDays, isMonth, monthEnd, niceDate, niceMonth } from "@/lib/dates";
import { balance, byCategory, reconcile } from "@/lib/ledger";
import { saveReconciliation, setCleared } from "../../../../actions";
export const metadata: Metadata = { title: "Statements" };
const Lines = ({ h, x }: { h: string; x: Map<string, number> }) => (
  <>
    <tr>
      <th colSpan={2} scope="colgroup" className="!text-ink !font-semibold">
        {h}
      </th>
    </tr>
    {[...x].map(([k, v]) => (
      <tr key={k}>
        <td className="!pl-6">{k}</td>
        <td className="num">{money(v)}</td>
      </tr>
    ))}
    <tr>
      <td className="!pl-6">Total</td>
      <td className="num font-semibold">{money([...x.values()].reduce((a, c) => a + c, 0))}</td>
    </tr>
  </>
);
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const { id } = await params,
    { book: b } = await pageBook(id),
    T = b.role === "treasurer" && !b.team.closed_on,
    q = (await searchParams).month;
  if (!b.pass)
    return (
      <div className="grid gap-6">
        <h1>Statements</h1>
        <Locked team={id} what="Monthly reconciliation">
          <p>
            Compare the books with your bank statement and print a one-page report for your association. The page for parents stays free.
          </p>
        </Locked>
      </div>
    );
  const cur = b.today.slice(0, 7),
    first = b.team.opening_date.slice(0, 7),
    months: string[] = [];
  for (let m = cur; m >= first && months.length < 24; m = addDays(m + "-01", -1).slice(0, 7)) months.push(m);
  const m = q && isMonth(q) && months.includes(q) ? q : months.includes(lastMonth().month) ? lastMonth().month : cur,
    end = monthEnd(m),
    start = m + "-01",
    rec = b.recs.find((r) => r.month === m);
  const open = balance(b.team.opening_cents, b.txns, addDays(start, -1)),
    close = balance(b.team.opening_cents, b.txns, end),
    inc = byCategory(b.txns, "income", start, end),
    exp = byCategory(b.txns, "expense", start, end),
    r = reconcile(b.team.opening_cents, b.txns, end, rec?.statement_cents ?? 0),
    stale = rec && (rec.book_cents !== r.book || rec.difference_cents !== r.difference),
    list = b.txns.filter((t) => t.status === "posted" && t.date >= start && t.date <= end).reverse(),
    name = new Map(b.families.map((f) => [f.id, f.label]));
  return (
    <div className="grid gap-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <h1>Statements</h1>
        <PrintButton />
      </div>
      <nav aria-label="Month" className="no-print flex flex-wrap gap-2">
        {months.map((x) => (
          <Link
            key={x}
            href={`?month=${x}`}
            aria-current={x === m ? "true" : undefined}
            className={`btn ${x === m ? "border-ink bg-ink text-white" : "btn-plain"}`}
          >
            {niceMonth(x)}
            {b.recs.some((y) => y.month === x) ? <span aria-label="reconciled">✓</span> : null}
          </Link>
        ))}
      </nav>
      <article className="box">
        <header className="border-b border-rule p-5">
          <h2>
            {b.team.name}: {niceMonth(m)}
          </h2>
          <p className="text-slate">
            {b.team.association_name ? `${b.team.association_name}. ` : ""}
            {niceDate(start)} to {niceDate(end)}
          </p>
        </header>
        <table className="sheet">
          <tbody>
            <tr>
              <td>Opening balance</td>
              <td className="num">{money(open)}</td>
            </tr>
            <Lines h="Money in" x={inc} />
            <Lines h="Money out" x={exp} />
            <tr>
              <td className="font-semibold">Closing balance in the books</td>
              <td className="num font-semibold">{money(close)}</td>
            </tr>
          </tbody>
        </table>
        <section className="border-t-2 border-ink p-5">
          <h3>Bank reconciliation</h3>
          {rec ? (
            <>
              <table className="mt-2 max-w-lg">
                <tbody>
                  {[
                    ["Bank statement balance", rec.statement_cents],
                    ["Plus deposits not at the bank yet", r.inTransit],
                    ["Less payments not at the bank yet", -r.outstanding],
                    ["Adjusted bank balance", r.adjusted],
                    ["Balance in the books", r.book],
                  ].map(([l, v]) => (
                    <tr key={l}>
                      <td className="py-1">{l}</td>
                      <td className="py-1 text-right">{money(v as number)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className={`mt-3 font-semibold ${r.difference ? "text-redline" : "text-signed"}`}>
                {r.difference ? `Difference of ${money(Math.abs(r.difference))}` : "The books match the bank."}
              </p>
              {rec.note && <p className="mt-1">Note: {rec.note}</p>}
              {stale && <p className="no-print notice mt-3">Entries changed after this month was saved. Save it again to confirm.</p>}
            </>
          ) : (
            <p className="mt-2">Not reconciled yet.</p>
          )}
          {r.items.length > 0 && (
            <div className="mt-4">
              <p className="font-semibold">Not seen at the bank by {niceDate(end)}</p>
              <ul className="mt-1 divide-y divide-rule">
                {r.items.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      {niceDate(t.date)}, {t.family_id ? name.get(t.family_id) : t.description || t.category},{" "}
                      {t.kind === "expense" ? "−" : ""}
                      {money(t.amount_cents)}
                    </span>
                    {T && !t.cleared_on && (
                      <ActionForm
                        action={setCleared}
                        submit="Mark seen"
                        kind="text"
                        label={`Mark ${t.description} as seen at the bank`}
                        hidden={{ team: id, txn: t.id }}
                        className="no-print flex items-end gap-2"
                      >
                        <div>
                          <label className="sr-only" htmlFor={`k${t.id}`}>
                            Date at the bank
                          </label>
                          <input
                            id={`k${t.id}`}
                            className="input"
                            type="date"
                            name="on"
                            min={t.date}
                            max={b.today}
                            defaultValue={end < b.today ? end : b.today}
                            required
                          />
                        </div>
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
        {T && (
          <ActionForm
            key={m}
            action={saveReconciliation}
            submit={rec ? "Save again" : "Check against the bank"}
            hidden={{ team: id, month: m }}
            className="no-print grid gap-4 border-t border-rule bg-ice p-5 sm:grid-cols-2 sm:items-end"
          >
            <Field
              label={`Bank balance on ${niceDate(end)}`}
              hint="The closing balance on the statement."
              name="statement"
              inputMode="decimal"
              required
              defaultValue={rec ? plainMoney(rec.statement_cents) : ""}
            />
            <Field label="Note" hint="Needed only if there is a difference." name="note" maxLength={300} defaultValue={rec?.note} />
          </ActionForm>
        )}
        <section className="border-t border-rule">
          <h3 className="p-5 pb-2">Entries this month</h3>
          {list.length ? (
            <table className="sheet">
              <tbody>
                {list.map((t) => (
                  <tr key={t.id}>
                    <td className="whitespace-nowrap">{niceDate(t.date)}</td>
                    <td>{t.family_id ? `Team fees${t.cash ? "" : " (credit)"}` : t.description || t.category}</td>
                    <td className="num">
                      {t.kind === "expense" ? "−" : ""}
                      {money(t.amount_cents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-5 pb-5">No entries.</p>
          )}
        </section>
        <footer className="hidden grid-cols-2 gap-10 p-5 pt-16 print:grid">
          <p className="border-t border-ink pt-1">Treasurer, date</p>
          <p className="border-t border-ink pt-1">Second signer, date</p>
        </footer>
      </article>
      <p className="no-print">
        <Link className="link" href={`/app/t/${id}/close`}>
          Finish the season and share what is left
        </Link>
      </p>
    </div>
  );
}
