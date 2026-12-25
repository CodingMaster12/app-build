import type { Metadata } from "next";
import { Public } from "@/components/ui";
export const metadata: Metadata = { title: "Privacy" };
const S: [string, string][] = [
  [
    "What we keep",
    "Treasurers and signers: name, email and a scrambled password. Teams: budgets, payments, expenses, receipts and an activity log. Families: a label chosen by the treasurer, an optional contact, sender names used for matching, and payments. Families can also leave a vote and a question.",
  ],
  [
    "What we do not want",
    "Children’s names, birth dates, photos, schools, jersey numbers or health details. Treasurers are asked not to enter them. Accounts are for adults aged 18 and over.",
  ],
  [
    "Bank files",
    "The file you upload is read and then discarded. We keep the date, description and amount of each row, and hide long numbers such as account numbers.",
  ],
  [
    "Who can see it",
    "The team’s treasurer and signers see the team’s books. Anyone with the team page link sees totals and the expense list. Anyone with a family’s private link sees that family’s account. Linked associations see team totals only. The treasurer can replace any link.",
  ],
  ["Cookies and tracking", "One cookie keeps you logged in. There are no ads, no analytics and no third-party trackers."],
  [
    "Your choices",
    "Families can ask their treasurer to correct or remove their details. Treasurers can download records, delete a team or delete their account at any time. Deletion takes effect in the live database at once; backups kept by the hosting provider expire on its schedule.",
  ],
  [
    "Where it is stored",
    "With the hosting and database providers named at launch. Data may be stored outside Canada and be subject to the laws of that place.",
  ],
];
export default function Page() {
  const c = process.env.CONTACT_EMAIL;
  return (
    <Public>
      <article className="mx-auto max-w-3xl px-4 pt-10">
        <h1>Privacy</h1>
        <p className="notice mt-4">Draft. This text needs legal review before Dueline is offered to the public.</p>
        {S.map(([h, t]) => (
          <section key={h} className="mt-8">
            <h2>{h}</h2>
            <p className="mt-2">{t}</p>
          </section>
        ))}
        <section className="mt-8">
          <h2>Questions and complaints</h2>
          <p className="mt-2">
            {c ? (
              <>
                Write to the person responsible for privacy at{" "}
                <a className="link" href={`mailto:${c}`}>
                  {c}
                </a>
                .{" "}
              </>
            ) : (
              "A contact address will be published here before launch. "
            )}
            You can also contact the Office of the Privacy Commissioner of Canada.
          </p>
        </section>
      </article>
    </Public>
  );
}
