import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, ReceiptForm } from "@/components/client";
import { Field, Options, Select } from "@/components/ui";
import { listReceipts } from "@/server/book";
import { pageBook } from "@/server/session";
import { money } from "@/lib/money";
import { niceDate } from "@/lib/dates";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, TEAM_FEES } from "@/lib/ledger";
import { addReceipt, recordExpense, recordIncome, voidTxn } from "../../../../actions";
export const metadata: Metadata = { title: "Ledger" };
const F = [
  ["", "Everything"],
  ["in", "Money in"],
  ["out", "Money out"],
  ["receipt", "Missing receipts"],
] as const;
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ show?: string }>;
}) {
  const { id } = await params,
    show = (await searchParams).show ?? "",
    { book: b, user } = await pageBook(id),
    T = b.role === "treasurer" && !b.team.closed_on,
    rec = await listReceipts(user.id, id),
    name = new Map(b.families.map((f) => [f.id, f.label]));
  const rows = b.txns.filter((t) =>
    show === "in"
      ? t.kind === "income"
      : show === "out"
        ? t.kind === "expense"
        : show === "receipt"
          ? t.kind === "expense" && t.status === "posted" && !t.receipts
          : true,
  );
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1>Ledger</h1>
        <p>
          Balance <strong className="figure ml-1">{money(b.balance)}</strong>
        </p>
      </div>
      {T && (
        <div className="grid items-start gap-4 md:grid-cols-2">
          <details className="box">
            <summary className="p-4 font-semibold text-blueline">Record money in</summary>
            <ActionForm
              action={recordIncome}
              submit="Record money in"
              clear
              hidden={{ team: id }}
              className="grid gap-4 border-t border-rule p-4"
            >
              <Select id="in-from" label="From" name="from" required defaultValue="">
                <option value="" disabled>
                  Choose a family or source
                </option>
                <optgroup label="Team fees from">
                  {b.active.map((f) => (
                    <option key={f.id} value={`fam:${f.id}`}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Other">
                  {INCOME_CATEGORIES.filter((c) => c !== TEAM_FEES).map((c) => (
                    <option key={c} value={`cat:${c}`}>
                      {c}
                    </option>
                  ))}
                </optgroup>
              </Select>
              <Field id="in-amount" label="Amount" name="amount" inputMode="decimal" required />
              <Field id="in-date" label="Date" name="date" type="date" max={b.today} defaultValue={b.today} required />
              <Field id="in-desc" label="Details (optional)" name="description" maxLength={160} />
            </ActionForm>
          </details>
          <details className="box">
            <summary className="p-4 font-semibold text-blueline">Record an expense</summary>
            <ActionForm
              action={recordExpense}
              submit="Record expense"
              clear
              hidden={{ team: id }}
              className="grid gap-4 border-t border-rule p-4"
            >
              <Select id="ex-cat" label="Category" name="category">
                <Options of={EXPENSE_CATEGORIES} />
              </Select>
              <Field
                id="ex-desc"
                label="What it paid for"
                hint="Parents see this, so leave out personal details."
                name="description"
                required
                maxLength={160}
              />
              <Field id="ex-amount" label="Amount" name="amount" inputMode="decimal" required />
              <Field id="ex-date" label="Date" name="date" type="date" max={b.today} defaultValue={b.today} required />
              <Select id="ex-fam" label="Who paid" name="paidByFamily">
                <option value="">The team account</option>
                {b.active.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}, credit their fees
                  </option>
                ))}
              </Select>
            </ActionForm>
          </details>
        </div>
      )}
      <nav aria-label="Filter" className="flex flex-wrap gap-2">
        {F.map(([k, l]) => (
          <Link
            key={k}
            href={k ? `?show=${k}` : `/app/t/${id}/ledger`}
            aria-current={show === k ? "true" : undefined}
            className={`btn ${show === k ? "border-ink bg-ink text-white" : "btn-plain"}`}
          >
            {l}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="box p-5">
          {b.txns.length
            ? "No entries match this filter."
            : T
              ? "No entries yet. Record one above, or import a file on the Bank page."
              : "No entries yet."}
        </p>
      ) : (
        <ul className="box divide-y divide-rule">
          {rows.map((t) => {
            const off = t.status === "void" || t.status === "rejected";
            return (
              <li key={t.id} className="p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className={`font-semibold ${off ? "text-slate line-through" : ""}`}>
                      {t.family_id ? name.get(t.family_id) : t.description || t.category}
                    </p>
                    <p className="text-slate">
                      {niceDate(t.date)}, {t.category}
                      {t.family_id && t.description ? `, ${t.description}` : ""}
                    </p>
                    {t.status === "pending" && <span className="tag mt-1 bg-tape text-ink">Waiting for approval</span>}
                    {t.status === "void" && <p className="text-slate">Voided: {t.void_reason}</p>}
                    {t.status === "rejected" && <p className="text-slate">Declined</p>}
                    {t.status === "posted" && !t.cash && <p className="text-slate">Paid by a family, no change to the bank</p>}
                  </div>
                  <p className={`figure shrink-0 text-2xl ${off ? "text-slate line-through" : t.kind === "income" ? "text-signed" : ""}`}>
                    {t.kind === "income" ? "+" : "−"}
                    {money(t.amount_cents)}
                  </p>
                </div>
                <div className="flex flex-wrap items-start gap-x-5">
                  {rec
                    .filter((r) => r.transaction_id === t.id)
                    .map((r, i) => (
                      <a
                        key={r.id}
                        className="btn-text inline-flex items-center"
                        href={`/app/t/${id}/receipt/${r.id}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Receipt {i + 1}
                      </a>
                    ))}
                  {T && b.pass && t.kind === "expense" && !off && t.receipts < 3 && (
                    <ReceiptForm action={addReceipt} team={id} txn={t.id} />
                  )}
                  {T && !off && (t.kind === "expense" || !t.group_id) && (
                    <details>
                      <summary className="btn-text inline-flex items-center">Void</summary>
                      <ActionForm
                        action={voidTxn}
                        submit="Void this entry"
                        kind="danger"
                        hidden={{ team: id, txn: t.id }}
                        className="grid gap-3 py-2"
                      >
                        <Field id={`v${t.id}`} label="Reason" name="reason" required maxLength={160} />
                      </ActionForm>
                    </details>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
