import type { Metadata } from "next";
import { ActionForm, Copy } from "@/components/client";
import { Field, Status } from "@/components/ui";
import { origin, pageBook } from "@/server/session";
import { money, plainMoney } from "@/lib/money";
import { niceDate } from "@/lib/dates";
import { reminder } from "@/lib/reminder";
import { addFamilies, archiveFamily, rotateFamilyLink, updateFamily } from "../../../../actions";
export const metadata: Metadata = { title: "Families" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params,
    { book: b } = await pageBook(id),
    site = await origin(),
    T = b.role === "treasurer" && !b.team.closed_on,
    gone = b.families.filter((f) => f.archived);
  const order = { behind: 0, on_track: 1, paid: 2 },
    list = [...b.active].sort((x, y) => order[b.status.get(x.id)!.state] - order[b.status.get(y.id)!.state]);
  return (
    <div className="grid gap-6">
      <h1>Families</h1>
      {list.length > 0 && (
        <ul className="box divide-y divide-rule">
          {list.map((f) => {
            const s = b.status.get(f.id)!,
              link = `${site}/f/${f.token}`,
              msg = reminder({ label: f.label, team: b.team.name, s, payTo: b.team.pay_to, link });
            return (
              <li key={f.id}>
                <details className="group">
                  <summary className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-ice">
                    <span>
                      <strong className="font-display text-xl font-semibold">{f.label}</strong>
                      <span className="block text-slate">
                        {money(s.paid)} of {money(s.fee)}
                        {s.next && s.state !== "behind" ? `. Next ${money(s.next.amount_cents)} by ${niceDate(s.next.due_date)}` : ""}
                      </span>
                    </span>
                    <Status s={s} />
                  </summary>
                  <div className="grid gap-5 border-t border-rule bg-ice p-4">
                    <div className="flex flex-wrap gap-2">
                      <Copy text={link} label="Copy private link" />
                      {s.owing > 0 && <Copy text={msg} label="Copy reminder" />}
                      {s.owing > 0 && f.contact.includes("@") && (
                        <a
                          className="btn btn-plain"
                          href={`mailto:${encodeURIComponent(f.contact)}?subject=${encodeURIComponent(`${b.team.name}: team fees`)}&body=${encodeURIComponent(msg)}`}
                        >
                          Open in email
                        </a>
                      )}
                      <a className="btn btn-plain" href={`/f/${f.token}`}>
                        See their page
                      </a>
                    </div>
                    {s.owing > 0 && (
                      <details>
                        <summary className="link inline-block">Read the reminder</summary>
                        <p className="mt-2 border border-rule bg-white p-3 whitespace-pre-line">{msg}</p>
                      </details>
                    )}
                    {T && (
                      <>
                        <ActionForm
                          action={updateFamily}
                          submit="Save changes"
                          kind="plain"
                          hidden={{ team: id, family: f.id }}
                          className="grid gap-4 sm:grid-cols-2"
                        >
                          <Field id={`l${f.id}`} label="Family name" name="label" defaultValue={f.label} required maxLength={60} />
                          <Field id={`c${f.id}`} label="Contact (optional)" name="contact" defaultValue={f.contact} maxLength={120} />
                          <Field
                            id={`a${f.id}`}
                            label="Names on their e-Transfers"
                            hint="Separate with commas. New ones are learned when you confirm a match."
                            name="aliases"
                            defaultValue={f.aliases.join(", ")}
                          />
                          <Field
                            id={`o${f.id}`}
                            label="Different fee (optional)"
                            hint="Leave empty for the standard fee."
                            name="override"
                            inputMode="decimal"
                            defaultValue={f.fee_override_cents === null ? "" : plainMoney(f.fee_override_cents)}
                          />
                        </ActionForm>
                        <div className="flex flex-wrap gap-x-5">
                          <ActionForm
                            action={rotateFamilyLink}
                            submit="Replace private link"
                            kind="text"
                            hidden={{ team: id, family: f.id }}
                          />
                          <ActionForm
                            action={archiveFamily}
                            submit="Remove from team"
                            kind="text"
                            hidden={{ team: id, family: f.id, archived: "yes" }}
                          />
                        </div>
                      </>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
      {T && (
        <section className="box p-5">
          <h2>Add families</h2>
          <p className="mt-2 max-w-prose">
            One per line. Add an email after a comma if you want one. <strong>Use family names, not children’s names.</strong>
          </p>
          <ActionForm action={addFamilies} submit="Add families" clear hidden={{ team: id }} className="mt-4 grid gap-4">
            <div>
              <label className="label" htmlFor="families">
                Families
              </label>
              <textarea
                id="families"
                name="families"
                rows={6}
                required
                className="input mt-1"
                placeholder={"Abara, abara@example.com\nBouchard\nLee (blue)"}
              />
            </div>
          </ActionForm>
        </section>
      )}
      {gone.length > 0 && (
        <section className="box p-5">
          <h2>Removed families</h2>
          <p className="mt-1">Their payments stay in the ledger.</p>
          <ul className="mt-2 divide-y divide-rule">
            {gone.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {f.label}, paid {money(b.status.get(f.id)!.paid)}
                </span>
                {T && (
                  <ActionForm
                    action={archiveFamily}
                    submit="Put back"
                    kind="text"
                    label={`Put back ${f.label}`}
                    hidden={{ team: id, family: f.id, archived: "no" }}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
