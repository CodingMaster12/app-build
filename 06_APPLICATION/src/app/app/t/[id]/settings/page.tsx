import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/client";
import { Field } from "@/components/ui";
import { getActivity } from "@/server/book";
import { pageBook } from "@/server/session";
import { plainMoney } from "@/lib/money";
import { niceDate } from "@/lib/dates";
import { createInvite, deleteTeam, linkAssociation, rotateParentLink, setClosed, setMember, updateTeam } from "../../../../actions";
export const metadata: Metadata = { title: "Settings" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params,
    { book: b, user } = await pageBook(id),
    act = await getActivity(user.id, id, 200),
    T = b.role === "treasurer",
    E = T && !b.team.closed_on,
    t = b.team;
  return (
    <div className="grid gap-6">
      <h1>Settings</h1>
      <section className="box p-5">
        <h2>Plan</h2>
        <p className="mt-2">
          {t.is_sample
            ? "The sample team has every feature."
            : b.pass
              ? t.plan_until && t.plan_until >= b.today
                ? `Season Pass until ${niceDate(t.plan_until)}.`
                : `Season Pass through ${t.association_name}.`
              : "Free plan."}
        </p>
        {!b.pass && T && (
          <Link className="btn btn-primary mt-3" href={`/app/upgrade?team=${id}`}>
            See the Season Pass
          </Link>
        )}
      </section>
      {t.closed_on && T && (
        <section className="notice">
          <p className="mb-3">This season closed on {niceDate(t.closed_on)}. Reopen it to change anything.</p>
          <ActionForm action={setClosed} submit="Reopen the season" kind="plain" hidden={{ team: id, closed: "no" }} />
        </section>
      )}
      {E && (
        <section className="box p-5">
          <h2>Team details</h2>
          <ActionForm action={updateTeam} submit="Save details" hidden={{ team: id }} className="mt-4 grid items-end gap-4 sm:grid-cols-2">
            <Field label="Team name" name="name" defaultValue={t.name} required maxLength={80} />
            <Field label="Season" name="season" defaultValue={t.season} required maxLength={40} />
            <Field label="e-Transfer address for fees" name="payTo" defaultValue={t.pay_to} maxLength={120} />
            <Field
              label={`Bank balance on ${niceDate(t.opening_date)}`}
              name="opening"
              inputMode="decimal"
              defaultValue={plainMoney(t.opening_cents)}
              required
            />
            {b.pass && (
              <Field
                label="Second signer needed from"
                hint={
                  b.people.length > 1
                    ? "Expenses of this amount or more wait for approval. Empty turns it off."
                    : "Invite a second signer first."
                }
                name="threshold"
                inputMode="decimal"
                defaultValue={t.approval_threshold_cents ? plainMoney(t.approval_threshold_cents) : ""}
                disabled={b.people.length < 2}
              />
            )}
          </ActionForm>
        </section>
      )}
      <section className="box p-5">
        <h2>People</h2>
        <ul className="mt-2 divide-y divide-rule">
          {b.people.map((p) => (
            <li key={p.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {p.name}
                <span className="block text-slate">
                  {p.role === "treasurer" ? "Treasurer" : "Signer: views the books and approves expenses"}
                </span>
              </span>
              {T && p.user_id !== user.id && (
                <span className="flex flex-wrap gap-x-4">
                  <ActionForm
                    action={setMember}
                    submit={p.role === "signer" ? "Make treasurer" : "Make signer"}
                    kind="text"
                    label={`Change role of ${p.name}`}
                    hidden={{ team: id, member: p.user_id, to: p.role === "signer" ? "treasurer" : "signer" }}
                  />
                  <ActionForm
                    action={setMember}
                    submit="Remove"
                    kind="text"
                    label={`Remove ${p.name}`}
                    hidden={{ team: id, member: p.user_id, to: "remove" }}
                  />
                </span>
              )}
            </li>
          ))}
        </ul>
        {E &&
          (b.pass ? (
            <div className="mt-3">
              <ActionForm action={createInvite} submit="Invite a second signer" kind="plain" hidden={{ team: id }} />
            </div>
          ) : (
            <p className="mt-2 text-slate">Second signers come with the Season Pass.</p>
          ))}
      </section>
      {E && (
        <section className="box p-5">
          <h2>Association</h2>
          {t.association_name ? (
            <>
              <p className="mt-2 mb-3">
                Linked to {t.association_name}. It sees your totals, budget approval and reconciliation. It does not see families.
              </p>
              <ActionForm action={linkAssociation} submit="Leave the association" kind="plain" hidden={{ team: id, code: "" }} />
            </>
          ) : (
            <>
              <p className="mt-2">If your association uses Dueline, enter its code. It will see your totals, never your families.</p>
              <ActionForm
                action={linkAssociation}
                submit="Link team"
                kind="plain"
                hidden={{ team: id }}
                className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
              >
                <Field label="Association code" name="code" required />
              </ActionForm>
            </>
          )}
        </section>
      )}
      <section className="box p-5">
        <h2>Your records</h2>
        <p className="mt-2 mb-3">Download everything as spreadsheets, on any plan.</p>
        <div className="flex flex-wrap gap-2">
          <a className="btn btn-plain" href={`/app/t/${id}/export?what=ledger`}>
            Download ledger
          </a>
          <a className="btn btn-plain" href={`/app/t/${id}/export?what=families`}>
            Download families
          </a>
          <a className="btn btn-plain" href={`/app/t/${id}/export?what=budget`}>
            Download budget
          </a>
        </div>
      </section>
      {T && (
        <section className="box p-5">
          <h2>Page for parents</h2>
          <p className="mt-2 mb-3">If the link reached the wrong people, replace it. You will need to send the new one out.</p>
          <ActionForm action={rotateParentLink} submit="Replace the link" kind="plain" hidden={{ team: id }} />
        </section>
      )}
      <section id="activity" className="box">
        <h2 className="border-b border-rule p-5">Activity</h2>
        <ul className="max-h-[32rem] divide-y divide-rule overflow-y-auto" tabIndex={0} aria-label="Activity list">
          {act.map((a) => (
            <li key={a.id} className="px-5 py-3">
              {a.action}
              {a.detail && `: ${a.detail}`}
              <span className="block text-slate">
                {a.name ?? "Former member"},{" "}
                {a.at.toLocaleString("en-CA", { timeZone: "America/Toronto", dateStyle: "medium", timeStyle: "short" })}
              </span>
            </li>
          ))}
        </ul>
      </section>
      {T && (
        <section className="box p-5">
          <h2>Delete this team</h2>
          <p className="mt-2 mb-4">Removes every record, receipt and family link. It cannot be undone.</p>
          <ActionForm action={deleteTeam} submit="Delete team" kind="danger" hidden={{ team: id }} className="grid gap-4">
            <Field label={`Type “${t.name}” to confirm`} name="typed" autoComplete="off" required />
          </ActionForm>
        </section>
      )}
    </div>
  );
}
