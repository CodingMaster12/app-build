import Link from "next/link";
import type { ReactNode } from "react";
import { money } from "@/lib/money";
import type { FamilyStatus } from "@/lib/fees";

export const Logo = ({ href = "/" }: { href?: string }) => (
  <Link href={href} className="inline-flex min-h-11 items-center gap-2 font-display text-2xl font-bold">
    <svg viewBox="0 0 32 32" className="size-6" aria-hidden>
      <path d="M21 0v32" stroke="#1a56b0" strokeWidth="5" />
      <circle cx="11" cy="16" r="8" fill="#0e2233" />
    </svg>
    Dueline
  </Link>
);
export function Field({ label, name, hint, ...p }: { label: string; name: string; hint?: string } & React.ComponentProps<"input">) {
  const id = p.id ?? name;
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {hint && (
        <p id={`${id}-h`} className="text-[.9375rem] text-slate">
          {hint}
        </p>
      )}
      <input {...p} id={id} name={name} aria-describedby={hint ? `${id}-h` : undefined} className="input mt-1" />
    </div>
  );
}
export function Select({
  label,
  name,
  children,
  ...p
}: { label: string; name: string; children: ReactNode } & React.ComponentProps<"select">) {
  const id = p.id ?? name;
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <select {...p} id={id} name={name} className="input mt-1">
        {children}
      </select>
    </div>
  );
}
export const Options = ({ of }: { of: readonly string[] }) => of.map((o) => <option key={o}>{o}</option>);
export function Cell({ label, children, note }: { label: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="border-rule p-4">
      <p className="cell-label">{label}</p>
      <p className="figure mt-1">{children}</p>
      {note && <p className="mt-1 text-[.9375rem] text-slate">{note}</p>}
    </div>
  );
}
export const Status = ({ s }: { s: FamilyStatus }) =>
  s.fee === 0 && s.paid === 0 ? (
    <span className="tag text-slate">No fee yet</span>
  ) : s.state === "paid" ? (
    <span className="tag text-signed">Paid in full</span>
  ) : s.state === "behind" ? (
    <span className="tag text-redline">Behind {money(s.behind)}</span>
  ) : (
    <span className="tag text-blueline">Up to date</span>
  );

/** The signature element: money collected, drawn as a puck moving up the ice. */
export function RinkBar({ paid, expected }: { paid: number; expected: number }) {
  const share = expected > 0 ? Math.min(1, paid / expected) : 0,
    pct = Math.floor(share * 100),
    x = 30 + share * 540;
  return (
    <figure>
      <svg viewBox="0 0 600 96" role="img" aria-label={`${pct}% of team fees collected`} className="block w-full">
        <defs>
          <clipPath id="ice">
            <rect x="2" y="2" width="596" height="92" rx="42" />
          </clipPath>
        </defs>
        <g clipPath="url(#ice)">
          <rect width="600" height="96" fill="#fff" />
          <rect width={x} height="96" fill="#dbe8f4" />
          <path d="M30 0v96M570 0v96" stroke="#c4222f" strokeWidth="2" />
          <path d="M225 0v96M375 0v96" stroke="#1a56b0" strokeWidth="7" />
          <path d="M300 0v96" stroke="#c4222f" strokeWidth="7" />
          <circle cx="300" cy="48" r="26" fill="none" stroke="#1a56b0" strokeWidth="2" />
        </g>
        <rect x="2" y="2" width="596" height="92" rx="42" fill="none" stroke="#0e2233" strokeWidth="3" />
        <circle cx={x} cy="48" r="14" fill="#0e2233" stroke="#fff" strokeWidth="3" />
      </svg>
      <figcaption className="mt-2 flex flex-wrap justify-between gap-x-4">
        <span>
          <strong>{money(paid)}</strong> collected of {money(expected)}
        </span>
        <span className="text-slate">{pct}%</span>
      </figcaption>
    </figure>
  );
}
export function Locked({ team, what, children }: { team: string; what: string; children: ReactNode }) {
  return (
    <section className="box p-6">
      <h2>{what} comes with the Season Pass</h2>
      <div className="mt-2 max-w-prose">{children}</div>
      <Link className="btn btn-primary mt-4" href={`/app/upgrade?team=${team}`}>
        See the Season Pass
      </Link>
    </section>
  );
}
export const Public = ({ children, user }: { children: ReactNode; user?: boolean }) => (
  <>
    <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-white focus:p-3">
      Skip to content
    </a>
    <header className="border-b border-rule bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 py-2">
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-x-5">
          <Link className="inline-flex min-h-11 items-center hover:underline" href="/calculator">
            Fee calculator
          </Link>
          <Link className="inline-flex min-h-11 items-center hover:underline" href="/pricing">
            Pricing
          </Link>
          <Link className="inline-flex min-h-11 items-center font-semibold text-blueline hover:underline" href={user ? "/app" : "/login"}>
            {user ? "My teams" : "Log in"}
          </Link>
        </nav>
      </div>
    </header>
    <main id="main">{children}</main>
    <footer className="mt-16 border-t border-rule bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap gap-x-6 gap-y-2 px-4 py-6 text-[.9375rem] text-slate">
        <span>Dueline keeps records. It never holds or moves your team’s money.</span>
        <Link className="link" href="/privacy">
          Privacy
        </Link>
        <Link className="link" href="/terms">
          Terms
        </Link>
      </div>
    </footer>
  </>
);
