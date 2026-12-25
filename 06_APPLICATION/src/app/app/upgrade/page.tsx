import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/client";
import { myAssociation } from "@/server/book";
import { PRICES, billingMode } from "@/server/plans";
import { money } from "@/lib/money";
import { pageBook, requireUser } from "@/server/session";
import { testCheckout } from "../../actions";
export const metadata: Metadata = { title: "Checkout" };
export default async function Page({ searchParams }: { searchParams: Promise<{ team?: string; plan?: string }> }) {
  const q = await searchParams,
    u = await requireUser(),
    org = q.plan === "association";
  let name: string, target: string;
  if (org) {
    const a = await myAssociation(u.id);
    if (!a) notFound();
    name = a.name;
    target = a.id;
  } else {
    if (typeof q.team !== "string") notFound();
    const { book } = await pageBook(q.team);
    name = book.team.name;
    target = book.team.id;
  }
  return (
    <div className="mx-auto max-w-xl">
      <h1>{org ? "Association plan" : "Season Pass"}</h1>
      <div className="box mt-6">
        <div className="flex items-baseline justify-between gap-4 border-b border-rule p-5">
          <span>{name}, 12 months</span>
          <strong className="figure">{money(org ? PRICES.association : PRICES.season)}</strong>
        </div>
        <div className="p-5">
          {!org && (
            <p className="mb-4">
              Adds bank matching, receipts, second-signer approval, monthly reconciliation and season close for this team.
            </p>
          )}
          <p className="notice mb-4 bg-ice">
            <strong>Test mode.</strong> This is a rehearsal of checkout. No card is asked for and nothing is charged.
          </p>
          {billingMode() === "test" ? (
            <ActionForm action={testCheckout} submit="Complete test checkout" hidden={{ plan: org ? "association" : "season", target }} />
          ) : (
            <p>Checkout is turned off right now.</p>
          )}
        </div>
      </div>
    </div>
  );
}
