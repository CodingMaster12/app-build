import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Cell, Logo, RinkBar } from "@/components/ui";
import { PrintButton } from "@/components/client";
import { teamPage } from "@/server/book";
import { money } from "@/lib/money";
import { niceDate, niceMonth, today } from "@/lib/dates";
export const metadata: Metadata = { title: "Team finances", robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const t = await teamPage((await params).token);
  if (!t) notFound();
  const spent = t.spending.reduce((a, s) => a + s.amount_cents, 0),
    planned = t.budget?.lines.filter((l) => l.kind === "expense").reduce((a, l) => a + l.amount_cents, 0) ?? 0;
  const cats = (k: "income" | "expense") => {
    const m = new Map<string, { plan: number; items: string[] }>();
    for (const l of t.budget?.lines.filter((x) => x.kind === k) ?? []) {
      const c = m.get(l.category) ?? { plan: 0, items: [] };
      c.plan += l.amount_cents;
      c.items.push(l.label);
      m.set(l.category, c);
    }
    for (const key of Object.keys(t.actual)) {
      const [kk, c] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
      if (kk === k && !m.has(c)) m.set(c, { plan: k === "income" && c === "Team fees" ? (t.collected?.expected ?? 0) : 0, items: [] });
    }
    return [...m];
  };
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="cell-label">
            {t.sport}, {t.season}
            {t.closed ? ". Season closed" : ""}
          </p>
          <h1 className="mt-1">{t.name}: team finances</h1>
          <p className="mt-1 text-slate">As of {niceDate(today())}. Kept by the team treasurer.</p>
        </div>
        <div className="no-print">
          <PrintButton />
        </div>
      </header>
      <main className="mt-6 grid gap-6">
        {!t.budget && <p className="notice">The budget has not been posted yet. Check back soon.</p>}
        {t.collected && t.collected.expected > 0 && (
          <section className="box p-5">
            <RinkBar {...t.collected} />
            {t.progress && (
              <p className="mt-3">
                {t.progress.upToDate} of {t.progress.families} families are up to date with their payments.
              </p>
            )}
          </section>
        )}
        <section className="box grid divide-y divide-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Cell label="In the team account, per the books">{money(t.balance)}</Cell>
          <Cell label="Spent so far" note={planned ? `of ${money(planned)} planned` : undefined}>
            {money(spent)}
          </Cell>
          <Cell label="Fee per family" note={t.budget ? `Budget version ${t.budget.version}` : undefined}>
            {t.budget ? money(t.budget.fee) : "Not set"}
          </Cell>
        </section>
        {t.budget?.note && (
          <p className="notice">
            <strong>Treasurer’s note:</strong> {t.budget.note}
          </p>
        )}
        {(["expense", "income"] as const).map((k) => {
          const c = cats(k);
          return (
            c.length > 0 && (
              <section key={k} className="box">
                <h2 className="border-b border-rule p-4">{k === "expense" ? "Where the money goes" : "Where the money comes from"}</h2>
                <table className="sheet">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th className="num">Planned</th>
                      <th className="num">{k === "expense" ? "Spent" : "Received"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.map(([n, x]) => {
                      const a = t.actual[`${k}:${n}`] ?? 0;
                      return (
                        <tr key={n}>
                          <td>
                            {n}
                            {x.items.length > 0 && <span className="block text-[.9375rem] text-slate">{x.items.join(", ")}</span>}
                            {k === "expense" && a > x.plan && (
                              <span className="block text-[.9375rem] font-medium text-redline">Over plan by {money(a - x.plan)}</span>
                            )}
                          </td>
                          <td className="num">{money(x.plan)}</td>
                          <td className="num">{money(a)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
            )
          );
        })}
        <section className="box">
          <h2 className="border-b border-rule p-4">Every expense</h2>
          {t.spending.length ? (
            <table className="sheet">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Paid for</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {t.spending.map((s, i) => (
                  <tr key={i}>
                    <td className="whitespace-nowrap">{niceDate(s.date)}</td>
                    <td>
                      {s.description}
                      <span className="block text-[.9375rem] text-slate">{s.category}</span>
                    </td>
                    <td className="num">{money(s.amount_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-4">Nothing has been spent yet.</p>
          )}
        </section>
        <section className="box p-5">
          <h2>How this is checked</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              {t.checks.reconciled
                ? t.checks.reconciled.matches
                  ? `The books matched the bank statement for ${niceMonth(t.checks.reconciled.month)}.`
                  : `The books were compared with the bank for ${niceMonth(t.checks.reconciled.month)}, and the treasurer noted a difference.`
                : "The books have not been compared with a bank statement yet."}
            </li>
            <li>
              {t.checks.limit
                ? `Expenses of ${money(t.checks.limit)} or more go to a second person for approval.`
                : "Expenses do not go through second-person approval in Dueline."}
            </li>
            <li>Entries can be voided but not erased.</li>
          </ul>
        </section>
      </main>
      <footer className="no-print mt-10 border-t border-rule pt-4 text-slate">
        <Logo />
        <p>Your family’s own balance is on the private link your treasurer sent you.</p>
      </footer>
    </div>
  );
}
