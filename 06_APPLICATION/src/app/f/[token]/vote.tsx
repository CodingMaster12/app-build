"use client";
import { useState } from "react";
import { ActionForm } from "@/components/client";
import { castVote } from "../../actions";
export function VoteForm({
  token,
  version,
  current,
}: {
  token: string;
  version: number;
  current: { vote: string; comment: string } | null;
}) {
  const [v, set] = useState(current?.vote ?? "");
  return (
    <ActionForm
      action={castVote}
      submit={current ? "Change my answer" : "Send my answer"}
      hidden={{ token, version: String(version) }}
      className="mt-4"
    >
      <fieldset>
        <legend className="sr-only">Your answer</legend>
        {[
          ["approve", "I approve this budget"],
          ["question", "I have a question first"],
        ].map(([k, l]) => (
          <label key={k} className="flex min-h-11 items-center gap-3">
            <input type="radio" name="vote" value={k} checked={v === k} onChange={() => set(k!)} required className="size-5" />
            {l}
          </label>
        ))}
      </fieldset>
      {v === "question" && (
        <div className="mt-2 mb-3">
          <label className="label" htmlFor="comment">
            Your question
          </label>
          <p className="text-[.9375rem] text-slate">Only the treasurer and signers see this.</p>
          <textarea id="comment" name="comment" required maxLength={500} rows={3} defaultValue={current?.comment} className="input mt-1" />
        </div>
      )}
    </ActionForm>
  );
}
