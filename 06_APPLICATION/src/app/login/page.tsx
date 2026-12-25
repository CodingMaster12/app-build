import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/client";
import { Field, Public } from "@/components/ui";
import { currentUser } from "@/server/session";
import { logIn } from "../actions";
export const metadata: Metadata = { title: "Log in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await currentUser()) redirect("/app");
  const n = typeof next === "string" ? next : undefined;
  return (
    <Public>
      <div className="mx-auto max-w-md px-4 pt-10">
        <h1 className="mb-6">Log in</h1>
        <div className="box p-6">
          <AuthForm action={logIn} submit="Log in" next={n}>
            <Field label="Email" name="email" type="email" autoComplete="email" required />
            <Field label="Password" name="password" type="password" autoComplete="current-password" required />
          </AuthForm>
        </div>
        <p className="mt-4 flex flex-wrap gap-x-6">
          <Link className="link" href="/recover">
            Forgot your password?
          </Link>
          <Link className="link" href={n ? `/signup?next=${encodeURIComponent(n)}` : "/signup"}>
            Create an account
          </Link>
        </p>
      </div>
    </Public>
  );
}
