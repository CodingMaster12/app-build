"use client";
import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import type { State } from "@/app/actions";

type Act = (s: State, f: FormData) => Promise<State>;
/** Keeps what was typed when there is an error; clears only after success when asked. */
export function ActionForm({
  action,
  children,
  submit,
  className = "",
  kind = "primary",
  clear = false,
  hidden = {},
  label,
}: {
  action: Act;
  children?: ReactNode;
  submit: string;
  className?: string;
  kind?: "primary" | "plain" | "danger" | "text";
  clear?: boolean;
  hidden?: Record<string, string>;
  label?: string;
}) {
  const [state, dispatch, busy] = useActionState(action, {} as State);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (clear && state.ok) ref.current?.reset();
  }, [state, clear]);
  return (
    <form
      ref={ref}
      action={dispatch}
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        const f = new FormData(e.currentTarget);
        startTransition(() => dispatch(f));
      }}
      className={className}
    >
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      <button className={kind === "text" ? "btn-text" : `btn btn-${kind}`} disabled={busy} aria-label={label}>
        {busy ? "Working…" : submit}
      </button>
      <Result state={state} />
    </form>
  );
}
function Result({ state }: { state: State }) {
  return (
    <div aria-live="polite" className="empty:hidden basis-full">
      {state.error && (
        <p role="alert" className="mt-2 border-l-4 border-redline pl-3 font-medium text-redline">
          {state.error}
        </p>
      )}
      {state.ok && <p className="mt-2 border-l-4 border-signed pl-3 font-medium text-signed">{state.ok}</p>}
      {state.link && !state.code && <CopyLink path={state.link} />}
    </div>
  );
}
function CopyLink({ path }: { path: string }) {
  const [url] = useState(() => (typeof window === "undefined" ? path : window.location.origin + path));
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <code className="break-all bg-ice px-2 py-1 text-sm">{url}</code>
      <Copy text={url} label="Copy link" />
    </div>
  );
}
export function Copy({ text, label, kind = "plain" }: { text: string; label: string; kind?: "plain" | "text" }) {
  const [done, setDone] = useState<"" | "yes" | "no">("");
  return (
    <button
      type="button"
      className={kind === "text" ? "btn-text" : "btn btn-plain"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone("yes");
        } catch {
          setDone("no");
        }
        setTimeout(() => setDone(""), 2500);
      }}
    >
      <span aria-live="polite">{done === "yes" ? "Copied" : done === "no" ? "Copy failed. Select it by hand" : label}</span>
    </button>
  );
}
export const PrintButton = () => (
  <button type="button" className="btn btn-plain" onClick={() => window.print()}>
    Print or save as PDF
  </button>
);

export function AuthForm({ action, submit, children, next }: { action: Act; submit: string; children: ReactNode; next?: string }) {
  const [state, dispatch, busy] = useActionState(action, {} as State);
  if (state.code)
    return (
      <div>
        <h2>Write down your recovery code</h2>
        <p className="mt-2">
          This is the only way back in if you forget your password. We do not send email, so we cannot reset it for you.
        </p>
        <p className="figure my-4 border border-ink bg-ice p-4 text-center break-all" data-testid="recovery">
          {state.code}
        </p>
        <div className="flex flex-wrap gap-2">
          <Copy text={state.code} label="Copy code" />
          <a className="btn btn-primary" href={state.link ?? "/app"}>
            I saved it, continue
          </a>
        </div>
      </div>
    );
  return (
    <form
      action={dispatch}
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        startTransition(() => dispatch(f));
      }}
      className="grid gap-4"
    >
      {next && <input type="hidden" name="next" value={next} />}
      {children}
      <button className="btn btn-primary" disabled={busy}>
        {busy ? "Working…" : submit}
      </button>
      <Result state={state} />
    </form>
  );
}

/** Shrinks photos in the browser, which also drops location data stored in them. PDFs are sent as they are. */
export function ReceiptForm({ action, team, txn }: { action: Act; team: string; txn: string }) {
  const [state, dispatch, busy] = useActionState(action, {} as State);
  const [prep, setPrep] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function send(file: File) {
    setPrep(true);
    let out: Blob = file;
    try {
      if (file.type !== "application/pdf") {
        const img = await createImageBitmap(file);
        const k = Math.min(1, 1400 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        out = await new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error("encode"))), "image/jpeg", 0.75));
      }
    } catch {
      /* The server checks the file and explains what is wrong. */
    }
    const f = new FormData();
    f.set("team", team);
    f.set("txn", txn);
    f.set("file", out, "receipt");
    setPrep(false);
    if (input.current) input.current.value = "";
    startTransition(() => dispatch(f));
  }
  return (
    <div>
      <label className="btn-text inline-flex items-center focus-within:outline-3 focus-within:outline-blueline">
        {busy || prep ? "Adding…" : "Add receipt"}
        <input
          ref={input}
          type="file"
          accept="image/*,application/pdf"
          className="sr-only"
          disabled={busy || prep}
          onChange={(e) => {
            const x = e.target.files?.[0];
            if (x) void send(x);
          }}
        />
      </label>
      <Result state={state} />
    </div>
  );
}
