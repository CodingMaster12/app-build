import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui";
import { requireUser } from "@/server/session";
import { logOut } from "../actions";
export const metadata: Metadata = { robots: { index: false } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-white focus:p-3">
        Skip to content
      </a>
      <header className="no-print border-b border-rule bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 py-2">
          <Logo href="/app" />
          <nav aria-label="Account" className="flex items-center gap-x-5">
            <Link className="inline-flex min-h-11 items-center hover:underline" href="/app">
              Teams
            </Link>
            <Link className="inline-flex min-h-11 items-center hover:underline" href="/app/account">
              {u.name}
            </Link>
            <form action={logOut}>
              <button className="min-h-11 cursor-pointer hover:underline">Log out</button>
            </form>
          </nav>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-8">
        {children}
      </main>
    </>
  );
}
