"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-lg px-4 pt-16">
      <h1>This page did not load</h1>
      <p className="mt-3">The problem is on our side. Your records are safe. Try again in a moment.</p>
      <button className="btn btn-primary mt-6" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
