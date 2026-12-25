import type { Metadata } from "next";
import { ActionForm } from "@/components/client";
import { Field, Locked } from "@/components/ui";
import { bankInbox, type Suggested } from "@/server/book";
import { sampleCsv } from "@/server/sample";
import { pageBook } from "@/server/session";
import { money } from "@/lib/money";
import { niceDate } from "@/lib/dates";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, TEAM_FEES } from "@/lib/ledger";
import { clearInbox, confirmRow, confirmSure, importCsv, setRow } from "../../../../actions";
export const metadata: Metadata = { title: "Bank" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params,
    { book: b } = await pageBook(id),
    T = b.role === "treasurer" && !b.team.closed_on;
  if (!b.pass)
    return (
      <div className="grid gap-6">
        <h1>Bank</h1>
        <Locked team={id} what="Bank matching">
          <p>
            Upload the CSV from your bank and Dueline suggests which family sent each e-Transfer. You can keep recording payments by hand on
            the Ledger page for free.
          </p>
        </Locked>
      </div>
    );
  const { fresh, done } = await bankInbox(b),
    name = new Map(b.families.map((f) => [f.id, f.label])),
    sure = fresh.filter((r) => "confidence" in r.suggestion && r.suggestion.confidence === "high"),
    open = b.txns.filter((t) => t.status === "posted" && t.cash && !t.cleared_on),
    tx = new Map(b.txns.map((t) => [t.id, t]));
  const pick = (r: Suggested) =>
    r.suggestion.type === "family" ? `fam:${r.suggestion.family_id}` : r.suggestion.type === "existing" ? `txn:${r.suggestion.txn_id}` : "";
  const guess = (r: Suggested) =>
    r.suggestion.type === "family"
      ? name.get(r.suggestion.family_id)
      : r.suggestion.type === "existing"
        ? "Already recorded"
        : r.suggestion.type === "unsure"
          ? "Not sure"
          : "Needs a category";
  return (
    <div className="grid gap-6">
      <h1>Bank</h1>
      {T && (
        <section className="box p-5">
          <h2>Import from your bank</h2>
          <p className="mt-2 max-w-prose">
            In online banking, open the team account and download transactions as CSV. The file is read once and not kept. Importing the
            same dates again will not create doubles.
          </p>
          {b.team.is_sample && (
            <p className="mt-3">
              <a className="link" download="sample-bank.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(sampleCsv())}`}>
                Download a practice file
              </a>
              , then choose it below.
            </p>
          )}
          <ActionForm
            action={importCsv}
            submit="Import file"
            clear
            hidden={{ team: id }}
            className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end"
          >
            <div>
              <label className="label" htmlFor="file">
                CSV file
              </label>
              <input id="file" name="file" type="file" accept=".csv,text/csv,text/plain" required className="input mt-1" />
            </div>
            <div>
              <label className="label" htmlFor="dayFirst">
                Dates look like
              </label>
              <select id="dayFirst" name="dayFirst" className="input mt-1">
                <option value="">Not sure, or month first</option>
                <option value="yes">Day first (25/10/2026)</option>
              </select>
            </div>
          </ActionForm>
        </section>
      )}
      {fresh.length > 0 && (
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2>{fresh.length} to match</h2>
            {T && sure.length > 0 && (
              <ActionForm
                action={confirmSure}
                submit={`Confirm ${sure.length} clear ${sure.length === 1 ? "match" : "matches"}`}
                hidden={{ team: id, rows: sure.map((r) => r.id).join(",") }}
              />
            )}
          </div>
          <ul className="box mt-3 divide-y divide-rule">
            {fresh.map((r) => {
              const income = r.amount_cents > 0,
                high = "confidence" in r.suggestion && r.suggestion.confidence === "high",
                c = r.suggestion.type === "unsure" ? r.suggestion.candidates : [];
              return (
                <li key={r.id} className={`p-4 ${high ? "" : "border-l-[6px] border-l-tape"}`} data-testid="bank-row">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-semibold break-words">{r.description}</p>
                      <p className="text-slate">{niceDate(r.date)}</p>
                    </div>
                    <p className={`figure shrink-0 text-2xl ${income ? "text-signed" : ""}`}>
                      {income ? "+" : ""}
                      {money(r.amount_cents)}
                    </p>
                  </div>
                  <p className="mt-2">
                    <strong>{guess(r)}.</strong> {r.suggestion.reason}.
                  </p>
                  {T && (
                    <div className="mt-3 flex flex-wrap items-end gap-3">
                      <ActionForm
                        action={confirmRow}
                        submit="Confirm"
                        kind={high ? "primary" : "plain"}
                        label={`Confirm ${r.description}`}
                        hidden={{ team: id, row: r.id }}
                        className="match flex flex-1 basis-full flex-wrap items-end gap-3 sm:basis-0"
                      >
                        <div className="min-w-56 flex-1">
                          <label className="sr-only" htmlFor={`m${r.id}`}>
                            What is this?
                          </label>
                          <select id={`m${r.id}`} name="choice" defaultValue={pick(r)} required className="input">
                            <option value="" disabled>
                              Choose what this is
                            </option>
                            {c.length > 0 && (
                              <optgroup label="Possible">
                                {c.map((f) => (
                                  <option key={f} value={`fam:${f}`}>
                                    {name.get(f)}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {open.some(
                              (t) => t.kind === (income ? "income" : "expense") && t.amount_cents === Math.abs(r.amount_cents),
                            ) && (
                              <optgroup label="Already in the ledger">
                                {open
                                  .filter((t) => t.kind === (income ? "income" : "expense") && t.amount_cents === Math.abs(r.amount_cents))
                                  .map((t) => (
                                    <option key={t.id} value={`txn:${t.id}`}>
                                      {t.family_id ? name.get(t.family_id) : t.description}, {niceDate(t.date)}
                                    </option>
                                  ))}
                              </optgroup>
                            )}
                            {income && (
                              <optgroup label="Team fees from">
                                {b.active
                                  .filter((f) => !c.includes(f.id))
                                  .map((f) => (
                                    <option key={f.id} value={`fam:${f.id}`}>
                                      {f.label}
                                    </option>
                                  ))}
                              </optgroup>
                            )}
                            <optgroup label={income ? "Other income" : "New expense"}>
                              {(income ? INCOME_CATEGORIES.filter((x) => x !== TEAM_FEES) : EXPENSE_CATEGORIES).map((x) => (
                                <option key={x} value={`cat:${x}`}>
                                  {x}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                        </div>
                        {!income && (
                          <div className="match-name min-w-48 flex-1">
                            <Field
                              id={`d${r.id}`}
                              label="Name parents will see"
                              name="description"
                              defaultValue={r.description}
                              maxLength={160}
                            />
                          </div>
                        )}
                      </ActionForm>
                      <ActionForm
                        action={setRow}
                        submit="Set aside"
                        kind="text"
                        label={`Set aside ${r.description}`}
                        hidden={{ team: id, row: r.id, to: "ignored" }}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {T && (
            <div className="mt-2">
              <ActionForm action={clearInbox} submit="Remove all unmatched rows" kind="text" hidden={{ team: id }} />
            </div>
          )}
        </section>
      )}
      {fresh.length === 0 && done.length > 0 && <p className="box p-4">Every imported row is dealt with.</p>}
      {done.length > 0 && (
        <details className="box">
          <summary className="p-4 font-semibold">Finished rows ({done.length})</summary>
          <ul className="divide-y divide-rule border-t border-rule">
            {done.map((r) => {
              const t = r.transaction_id ? tx.get(r.transaction_id) : null;
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                  <span className="min-w-0">
                    <span className="break-words">{r.description}</span>
                    <span className="block text-slate">
                      {niceDate(r.date)}, {money(r.amount_cents)}.{" "}
                      {t ? `Matched to ${t.family_id ? name.get(t.family_id) : t.description}` : "Set aside"}
                    </span>
                  </span>
                  {T && (
                    <ActionForm
                      action={setRow}
                      submit="Undo"
                      kind="text"
                      label={`Undo ${r.description}`}
                      hidden={{ team: id, row: r.id, to: "new" }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}
