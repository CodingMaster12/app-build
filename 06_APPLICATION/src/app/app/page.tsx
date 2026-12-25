import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/client";
import { myAssociation, myTeams } from "@/server/book";
import { requireUser } from "@/server/session";
import { startSample } from "../actions";
export const metadata: Metadata = { title: "My teams" };
export default async function Page() {
  const u = await requireUser(),
    [teams, org] = await Promise.all([myTeams(u.id), myAssociation(u.id)]);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>My teams</h1>
        <Link className="btn btn-primary" href="/app/new">
          Start a team
        </Link>
      </div>
      {teams.length > 0 ? (
        <ul className="box mt-6 divide-y divide-rule">
          {teams.map((t) => (
            <li key={t.id}>
              <Link href={`/app/t/${t.id}`} className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-ice">
                <span>
                  <strong className="font-display text-xl font-semibold">{t.name}</strong>
                  <span className="block text-slate">
                    {t.sport}, {t.season}
                    {t.role === "signer" ? ". You are a signer" : ""}
                  </span>
                </span>
                {t.closed_on && <span className="tag text-slate">Closed</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 max-w-prose text-lg">
          Start your own team, or look around a finished example first. Setting up takes a roster of families and a rough budget.
        </p>
      )}
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {!teams.some((t) => t.is_sample) && (
          <section className="box p-5">
            <h2>Try the sample season</h2>
            <p className="mt-2 mb-4">
              A made-up team halfway through its year, with a bank file to practise matching. Nothing in it is real, and you can delete it
              any time.
            </p>
            <ActionForm action={startSample} submit="Open the sample season" kind="plain" />
          </section>
        )}
        <section className="box p-5">
          <h2>{org ? org.name : "Looking after several teams?"}</h2>
          <p className="mt-2 mb-4">
            {org
              ? "See which teams have approved budgets and reconciled months."
              : "Association treasurers can see every team’s totals in one place."}
          </p>
          <Link className="btn btn-plain" href="/app/association">
            {org ? "Open the overview" : "Set up an association"}
          </Link>
        </section>
      </div>
    </>
  );
}
