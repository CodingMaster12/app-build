import type { Metadata } from "next";
import { Public } from "@/components/ui";
export const metadata: Metadata = { title: "Terms" };
const S: [string, string][] = [
  [
    "What Dueline does",
    "It records what you enter and helps you check it against your bank statement. It does not hold, send or receive money, and it is not accounting, legal or tax advice.",
  ],
  [
    "Your part",
    "You must be 18 or older and have your team’s permission to keep its records. Follow your association’s rules. Enter only details that you need, and no children’s personal details.",
  ],
  ["Suggestions can be wrong", "Matches are suggestions. Check each one before you confirm it."],
  ["Paying", "This version runs in test mode. Nothing is charged."],
  ["Leaving", "You can download your records and delete your account at any time."],
  ["No guarantee", "The service is provided as it is. Keep your own copies of important records."],
];
export default function Page() {
  return (
    <Public>
      <article className="mx-auto max-w-3xl px-4 pt-10">
        <h1>Terms</h1>
        <p className="notice mt-4">Draft. This text needs legal review before Dueline is offered to the public.</p>
        {S.map(([h, t]) => (
          <section key={h} className="mt-8">
            <h2>{h}</h2>
            <p className="mt-2">{t}</p>
          </section>
        ))}
      </article>
    </Public>
  );
}
