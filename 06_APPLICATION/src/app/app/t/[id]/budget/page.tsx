import type { Metadata } from "next";
import { ActionForm } from "@/components/client";
import { Cell, Field, Options, Select } from "@/components/ui";
import { pageBook } from "@/server/session";
import { money } from "@/lib/money";
import { niceDate } from "@/lib/dates";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, TEAM_FEES } from "@/lib/ledger";
import { addLine, publishBudget, removeLine, setPlan } from "../../../../actions";
export const metadata: Metadata = { title: "Budget" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params,
    { book: b } = await pageBook(id),
    T = b.role === "treasurer" && !b.team.closed_on,
    v = b.version;
  const key = (l: { kind: string; category: string; label: string; amount_cents: number }) =>
    [l.kind, l.category, l.label, l.amount_cents].join("|");
  const changed = !v || JSON.stringify(v.lines.map(key)) !== JSON.stringify(b.lines.map(key)) || v.fee_cents !== b.draft.fee;
  const name = new Map(b.families.map((f) => [f.id, f.label])),
    votes = b.votes.filter((x) => b.active.some((f) => f.id === x.family_id));
  return (
    <div className="grid gap-6">
      <h1>Budget</h1>
      <section className="box grid divide-y divide-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Cell label="Planned costs">{money(b.draft.expense)}</Cell>
        <Cell label="Fundraising and other income">{money(b.draft.income)}</Cell>
        <Cell
          label="Fee per family"
          note={
            v && v.fee_cents !== b.draft.fee ? `Posted fee is ${money(v.fee_cents)}` : `${b.active.length} families, rounded up to a dollar`
          }
        >
          {b.active.length ? money(b.draft.fee) : "Add families"}
        </Cell>
      </section>
      {(["expense", "income"] as const).map((k) => (
        <section key={k} className="box">
          <h2 className="border-b border-rule p-4">{k === "expense" ? "Costs" : "Income besides team fees"}</h2>
          {b.lines.some((l) => l.kind === k) ? (
            <table className="sheet">
              <thead>
                <tr>
                  <th>Line</th>
                  <th className="num">Amount</th>
                  {T && (
                    <th>
                      <span className="sr-only">Remove</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {b.lines
                  .filter((l) => l.kind === k)
                  .map((l) => (
                    <tr key={l.id}>
                      <td>
                        {l.label}
                        {l.label !== l.category && <span className="block text-[.9375rem] text-slate">{l.category}</span>}
                      </td>
                      <td className="num">{money(l.amount_cents)}</td>
                      {T && (
                        <td className="w-24 !py-0 text-right">
                          <ActionForm
                            action={removeLine}
                            submit="Remove"
                            kind="text"
                            label={`Remove ${l.label}`}
                            hidden={{ team: id, line: l.id }}
                          />
                        </td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
          ) : (
            <p className="p-4 text-slate">{k === "expense" ? "No costs yet." : "None planned."}</p>
          )}
          {T && (
            <ActionForm
              action={addLine}
              submit="Add line"
              kind="plain"
              clear
              hidden={{ team: id, kind: k }}
              className="grid items-end gap-3 border-t border-rule bg-ice p-4 sm:grid-cols-[1fr_1fr_8rem_auto]"
            >
              <Select id={`${k}-cat`} label="Category" name="category">
                <Options of={k === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES.filter((c) => c !== TEAM_FEES)} />
              </Select>
              <Field id={`${k}-label`} label="Details (optional)" name="label" maxLength={80} />
              <Field id={`${k}-amount`} label="Amount" name="amount" inputMode="decimal" required />
            </ActionForm>
          )}
        </section>
      ))}
      {T && (
        <section className={`box p-5 ${changed ? "border-l-[6px] border-l-tape" : ""}`}>
          <h2>
            {!v
              ? "Post it for families to approve"
              : changed
                ? "You have changes families have not seen"
                : `Version ${v.version} is posted`}
          </h2>
          <p className="mt-2 max-w-prose">
            {changed
              ? "Posting makes a numbered version. Families answer again on the new one, and the payment plan is adjusted to the new fee."
              : `Posted ${v!.published_at.toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "long", day: "numeric" })}. Change a line above to prepare a new version.`}
          </p>
          {changed && (
            <ActionForm
              action={publishBudget}
              submit={v ? `Post version ${v.version + 1}` : "Post the budget"}
              hidden={{ team: id }}
              className="mt-4 grid gap-4"
            >
              <Field label="Note to families (optional)" name="note" maxLength={300} />
            </ActionForm>
          )}
        </section>
      )}
      {v && (
        <section id="answers" className="box p-5">
          <h2>What families said about version {v.version}</h2>
          <p className="mt-2">
            {votes.filter((x) => x.vote === "approve").length} approve, {votes.filter((x) => x.vote === "question").length} asked a
            question, {b.active.length - votes.length} have not answered.
          </p>
          {votes.some((x) => x.comment) && (
            <ul className="mt-3 divide-y divide-rule">
              {votes
                .filter((x) => x.comment)
                .map((x) => (
                  <li key={x.family_id} className="py-3">
                    <strong>{name.get(x.family_id)}:</strong> {x.comment}
                  </li>
                ))}
            </ul>
          )}
          <p className="mt-3 text-slate">
            Your association may set its own approval rule. Dueline counts answers and does not decide for you.
          </p>
        </section>
      )}
      {v && v.fee_cents > 0 && (
        <section id="plan" className="box">
          <h2 className="border-b border-rule p-4">Payment dates</h2>
          {b.plan.length > 0 && (
            <table className="sheet">
              <tbody>
                {b.plan.map((p) => (
                  <tr key={p.id}>
                    <td>{p.label}</td>
                    <td>{niceDate(p.due_date)}</td>
                    <td className="num">{money(p.amount_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {T && (
            <ActionForm
              action={setPlan}
              submit={b.plan.length ? "Replace payment dates" : "Set payment dates"}
              kind="plain"
              hidden={{ team: id }}
              className="grid items-end gap-4 border-t border-rule bg-ice p-4 sm:grid-cols-2"
            >
              <Select label="Number of payments" name="count" defaultValue={String(b.plan.length || 4)}>
                <Options of={Array.from({ length: 12 }, (_, i) => String(i + 1))} />
              </Select>
              <Select label="How often" name="every">
                <option value="month">Every month</option>
                <option value="14">Every two weeks</option>
              </Select>
              <Field label="First payment due" name="first" type="date" required />
              <Field label="First payment amount (optional)" name="deposit" inputMode="decimal" />
            </ActionForm>
          )}
        </section>
      )}
    </div>
  );
}
