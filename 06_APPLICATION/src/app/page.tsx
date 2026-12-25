import Link from "next/link";
import { Public, RinkBar } from "@/components/ui";
import { currentUser } from "@/server/session";
import { money } from "@/lib/money";

const rows: [string, number, number][] = [
  ["Practice ice", 480000, 240000],
  ["Tournaments", 435000, 145000],
  ["Referees", 60000, 21000],
  ["Socks, pucks, first aid", 85000, 60155],
];
export default async function Home() {
  const user = !!(await currentUser());
  return (
    <Public user={user}>
      <section className="mx-auto grid max-w-6xl gap-10 px-4 pt-12 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:pt-20">
        <div>
          <h1 className="text-5xl font-bold sm:text-6xl">Every team dollar, on one sheet.</h1>
          <p className="mt-5 max-w-prose text-xl">
            Dueline is the treasurer’s book for minor hockey and ringette teams. Post the budget, match e-Transfers to families, and give
            parents one page that answers “where did the money go?”
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link className="btn btn-primary" href={user ? "/app" : "/signup"}>
              {user ? "Go to my teams" : "Start a team, free"}
            </Link>
            <Link className="btn btn-plain" href="/calculator">
              Work out a team fee
            </Link>
          </div>
        </div>
        <div className="box" aria-label="Example of a team page, with invented numbers">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule p-4">
            <h2>Maple Creek U13 Herons</h2>
            <span className="cell-label">Example team</span>
          </div>
          <div className="p-4">
            <RinkBar paid={456000} expected={911200} />
            <p className="mt-3">15 of 17 families are up to date.</p>
          </div>
          <table className="sheet border-t border-rule">
            <thead>
              <tr>
                <th>Budget line</th>
                <th className="num">Planned</th>
                <th className="num">Spent</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([a, b, c]) => (
                <tr key={a}>
                  <td>{a}</td>
                  <td className="num">{money(b)}</td>
                  <td className="num">{money(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="mx-auto mt-20 max-w-6xl px-4">
        <h2 className="text-3xl">Three jobs that eat a treasurer’s evenings</h2>
        <div className="box mt-6 grid divide-y divide-rule md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="p-5">
            <h3>Who sent this $134?</h3>
            <p className="mt-2">
              Upload the CSV from your bank. Dueline suggests the family behind each e-Transfer, remembers a grandparent’s name, and says so
              when it is not sure. You confirm every match.
            </p>
          </div>
          <div className="p-5">
            <h3>Did everyone agree to this?</h3>
            <p className="mt-2">
              Families approve the budget or ask a question from a private link. No account, no app. If spending plans move by more than
              10%, they are asked again.
            </p>
          </div>
          <div className="p-5">
            <h3>Can you send the monthly report?</h3>
            <p className="mt-2">
              Type the closing balance from the statement. Dueline finds what is outstanding, shows any gap to the cent, and prints a
              one-page report.
            </p>
          </div>
        </div>
      </section>
      <section className="mx-auto mt-16 grid max-w-6xl gap-8 px-4 md:grid-cols-2">
        <div>
          <h2 className="text-3xl">Private where it matters</h2>
          <p className="mt-3 max-w-prose">
            Parents see totals and their own account. They never see who is behind. There is no place to enter a child’s name, birth date or
            photo, because dues do not need them.
          </p>
        </div>
        <div>
          <h2 className="text-3xl">Your bank stays your bank</h2>
          <p className="mt-3 max-w-prose">
            Dueline never asks for a bank login and never touches the money. Families keep paying the way they do now. Leave whenever you
            like and take every record with you.
          </p>
        </div>
      </section>
    </Public>
  );
}
