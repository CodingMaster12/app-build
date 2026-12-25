import type { Metadata } from "next";
import { Public } from "@/components/ui";
import { currentUser } from "@/server/session";
import { Calculator } from "./calculator";
export const metadata: Metadata = {
  title: "Team fee calculator for hockey and ringette",
  description:
    "Enter your team’s costs, fundraising and number of families. Get the fee per family and a payment schedule. Free, no account.",
  alternates: { canonical: "/calculator" },
};
export default async function Page() {
  return (
    <Public user={!!(await currentUser())}>
      <div className="mx-auto max-w-5xl px-4 pt-10">
        <h1>Team fee calculator</h1>
        <p className="mt-3 max-w-prose text-lg">
          Enter what the season will cost and what you expect to raise. Nothing you type here is saved or sent anywhere.
        </p>
        <Calculator />
      </div>
    </Public>
  );
}
