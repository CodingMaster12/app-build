import type { Metadata } from "next";
import Link from "next/link";
import { Public } from "@/components/ui";
import { currentUser } from "@/server/session";
export const metadata: Metadata = {
  title: "Pricing",
  description: "Free for budgets and dues. $39 a season for bank matching and monthly reports. $349 for an association of up to 20 teams.",
};
const R: [string, boolean, boolean][] = [
  ["Budget, family approval and payment plan", true, true],
  ["Ledger and family accounts", true, true],
  ["Team page and private family links", true, true],
  ["Reminder wording and full data download", true, true],
  ["Bank CSV import and e-Transfer matching", false, true],
  ["Receipts", false, true],
  ["Second-signer approval for large expenses", false, true],
  ["Monthly reconciliation and season close", false, true],
];
export default async function Pricing() {
  const user = !!(await currentUser());
  return (
    <Public user={user}>
      <div className="mx-auto max-w-5xl px-4 pt-10">
        <h1>Pricing</h1>
        <p className="mt-3 max-w-prose text-lg">
          Run a season free. Pay when you need to prove it to the bank statement. Prices are in Canadian dollars, before tax.
        </p>
        <p className="notice mt-6">
          <strong>Checkout is in test mode.</strong> No card is asked for and nothing is charged.
        </p>
        <div className="box mt-6 overflow-x-auto">
          <table className="sheet">
            <thead>
              <tr>
                <th className="w-1/2">
                  <span className="sr-only">Feature</span>
                </th>
                <th>
                  <span className="block font-display text-2xl font-semibold text-ink">Free</span>$0
                </th>
                <th>
                  <span className="block font-display text-2xl font-semibold text-ink">Season Pass</span>$39 per team, 12 months
                </th>
              </tr>
            </thead>
            <tbody>
              {R.map(([f, a, b]) => (
                <tr key={f}>
                  <td>{f}</td>
                  {[a, b].map((x, i) => (
                    <td key={i} className={x ? "font-semibold text-signed" : "text-slate"}>
                      {x ? "Included" : "Not included"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link className="btn btn-primary" href={user ? "/app" : "/signup"}>
            {user ? "Go to my teams" : "Start free"}
          </Link>
        </div>
        <section className="box mt-10 p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2>Association</h2>
            <p>
              <strong>$349</strong> for 12 months, up to 20 teams
            </p>
          </div>
          <p className="mt-3 max-w-prose">
            Every linked team gets the Season Pass. The association treasurer sees which budgets are approved, which months are reconciled
            and which expenses lack a receipt. Family names and balances stay with the team.
          </p>
          <Link className="btn btn-plain mt-4" href="/app/association">
            Set up an association
          </Link>
        </section>
        <section className="mt-10 max-w-prose">
          <h2>Good to know</h2>
          <p className="mt-2">
            A pass is a single payment. It does not renew by itself. When it ends, your records stay readable and downloadable.
          </p>
        </section>
      </div>
    </Public>
  );
}
