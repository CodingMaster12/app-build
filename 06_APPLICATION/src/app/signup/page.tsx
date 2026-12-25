import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/client";
import { Field, Public } from "@/components/ui";
import { signUp } from "../actions";
export const metadata: Metadata = { title: "Create an account" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <Public>
      <div className="mx-auto max-w-md px-4 pt-10">
        <h1 className="mb-6">Create your account</h1>
        <div className="box p-6">
          <AuthForm action={signUp} submit="Create account" next={typeof next === "string" ? next : undefined}>
            <Field label="Your name" name="name" autoComplete="name" required maxLength={80} />
            <Field label="Email" name="email" type="email" autoComplete="email" required />
            <Field
              label="Password"
              hint="At least 10 characters."
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
            />
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="adult" value="yes" required className="size-5" />I am 18 or older
            </label>
          </AuthForm>
        </div>
        <p className="mt-4">
          Have an account?{" "}
          <Link className="link" href="/login">
            Log in
          </Link>
        </p>
      </div>
    </Public>
  );
}
