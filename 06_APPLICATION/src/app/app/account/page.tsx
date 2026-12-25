import type { Metadata } from "next";
import { ActionForm } from "@/components/client";
import { Field } from "@/components/ui";
import { requireUser } from "@/server/session";
import { deleteAccount } from "../../actions";
export const metadata: Metadata = { title: "Account" };
export default async function Page() {
  const u = await requireUser();
  return (
    <div className="max-w-xl">
      <h1>Account</h1>
      <dl className="box mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 p-5">
        <dt className="text-slate">Name</dt>
        <dd>{u.name}</dd>
        <dt className="text-slate">Email</dt>
        <dd className="break-all">{u.email}</dd>
      </dl>
      <section className="box mt-8 p-5">
        <h2>Delete account</h2>
        <p className="mt-2 mb-4">
          This removes your account and every team where you are the only treasurer, with all its records. It cannot be undone. Download
          your records first from each team’s Settings page.
        </p>
        <ActionForm action={deleteAccount} submit="Delete my account" kind="danger" className="grid gap-4">
          <Field label="Your password" name="password" type="password" autoComplete="current-password" required />
        </ActionForm>
      </section>
    </div>
  );
}
