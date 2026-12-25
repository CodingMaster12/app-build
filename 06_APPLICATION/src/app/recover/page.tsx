import type { Metadata } from "next";
import { AuthForm } from "@/components/client";
import { Field, Public } from "@/components/ui";
import { recover } from "../actions";
export const metadata: Metadata = { title: "Use your recovery code" };
export default function Page() {
  return (
    <Public>
      <div className="mx-auto max-w-md px-4 pt-10">
        <h1>Use your recovery code</h1>
        <p className="mt-2 mb-6">You were given this code when you signed up. It works once, and you will get a new one.</p>
        <div className="box p-6">
          <AuthForm action={recover} submit="Set new password">
            <Field label="Email" name="email" type="email" autoComplete="email" required />
            <Field label="Recovery code" name="code" autoComplete="off" required />
            <Field
              label="New password"
              hint="At least 10 characters."
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
            />
          </AuthForm>
        </div>
      </div>
    </Public>
  );
}
