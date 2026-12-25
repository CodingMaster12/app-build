import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/client";
import { Public } from "@/components/ui";
import { inviteInfo } from "@/server/book";
import { currentUser } from "@/server/session";
import { acceptInvite } from "../../actions";
export const metadata: Metadata = { title: "Join a team", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const i = await inviteInfo(token),
    u = await currentUser(),
    next = `/join/${token}`;
  return (
    <Public user={!!u}>
      <div className="mx-auto max-w-lg px-4 pt-10">
        {!i ? (
          <>
            <h1>This invitation no longer works</h1>
            <p className="mt-3">It may have expired or been used. Ask the treasurer for a new one.</p>
          </>
        ) : (
          <>
            <h1>Be the second signer for {i.name}</h1>
            <p className="mt-3">You will be able to view the team’s books and approve larger expenses. You cannot change records.</p>
            <div className="mt-6">
              {u ? (
                <ActionForm action={acceptInvite} submit={`Join as ${u.name}`} hidden={{ token }} />
              ) : (
                <div className="flex flex-wrap gap-3">
                  <Link className="btn btn-primary" href={`/signup?next=${encodeURIComponent(next)}`}>
                    Create an account
                  </Link>
                  <Link className="btn btn-plain" href={`/login?next=${encodeURIComponent(next)}`}>
                    Log in
                  </Link>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Public>
  );
}
