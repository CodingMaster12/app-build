"use client";
import Link from "next/link";
import { useState } from "react";
import { allocate, money, parseMoney } from "@/lib/money";
import { computeFee } from "@/lib/fees";
const COSTS = [
  "Extra ice or gym time",
  "Tournaments",
  "Referees",
  "Uniforms and equipment",
  "Coaching or clinics",
  "Team events",
  "Anything else",
];
export function Calculator() {
  const [v, set] = useState<Record<string, string>>({});
  const [n, setN] = useState("17"),
    [p, setP] = useState("4");
  const read = (k: string) => (v[k]?.trim() ? parseMoney(v[k]!) : 0);
  const bad = (k: string) => {
    const c = read(k);
    return c === null || c < 0;
  };
  const keys = [...COSTS, "raise"],
    fam = Number(n),
    pay = Number(p),
    okN = Number.isInteger(fam) && fam >= 1 && fam <= 60,
    valid = okN && !keys.some(bad);
  const total = valid ? COSTS.reduce((a, k) => a + read(k)!, 0) : 0,
    raise = valid ? read("raise")! : 0;
  const { fee } = valid
    ? computeFee(
        [
          { kind: "expense", category: "", label: "", amount_cents: total },
          { kind: "income", category: "", label: "", amount_cents: raise },
        ],
        Array(fam).fill(null),
      )
    : { fee: 0 };
  const parts = allocate(fee, Array(pay).fill(1));
  const input = (k: string, label: string) => (
    <div key={k}>
      <label className="label" htmlFor={k}>
        {label}
      </label>
      <input
        id={k}
        className="input mt-1"
        inputMode="decimal"
        placeholder="0.00"
        value={v[k] ?? ""}
        aria-invalid={bad(k)}
        aria-describedby={bad(k) ? `${k}-e` : undefined}
        onChange={(e) => set({ ...v, [k]: e.target.value })}
      />
      {bad(k) && (
        <p id={`${k}-e`} className="mt-1 text-redline">
          Use dollars, like 1250 or 1250.50.
        </p>
      )}
    </div>
  );
  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="box grid gap-4 p-5 sm:grid-cols-2">
        {COSTS.map((c) => input(c, c))}
        {input("raise", "Fundraising and sponsors")}
        <div>
          <label className="label" htmlFor="n">
            Families paying
          </label>
          <input id="n" className="input mt-1" type="number" min={1} max={60} value={n} onChange={(e) => setN(e.target.value)} />
          {!okN && <p className="mt-1 text-redline">Enter 1 to 60.</p>}
        </div>
        <div>
          <label className="label" htmlFor="p">
            Number of payments
          </label>
          <select id="p" className="input mt-1" value={p} onChange={(e) => setP(e.target.value)}>
            {[1, 2, 3, 4, 5, 6].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="box h-fit lg:sticky lg:top-4" aria-live="polite">
        <div className="border-b border-rule p-5">
          <p className="cell-label">Fee per family</p>
          <p className="figure mt-1 text-5xl" data-testid="fee">
            {valid ? money(fee) : "—"}
          </p>
          <p className="mt-2 text-slate">Rounded up to a whole dollar so the team is never short.</p>
        </div>
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 p-5">
          <dt>Total costs</dt>
          <dd className="text-right">{money(total)}</dd>
          <dt>Less money raised</dt>
          <dd className="text-right">{money(raise)}</dd>
          <dt>Collected from families</dt>
          <dd className="text-right">{money(fee * (valid ? fam : 0))}</dd>
          {pay > 1 && fee > 0 && (
            <>
              <dt>Each payment</dt>
              <dd className="text-right">{[...new Set(parts)].map(money).join(" or ")}</dd>
            </>
          )}
        </dl>
        <div className="border-t border-rule p-5">
          <p>Want families to approve this and see where it goes?</p>
          <Link className="btn btn-primary mt-3 w-full" href="/signup">
            Start a team, free
          </Link>
        </div>
      </div>
    </div>
  );
}
