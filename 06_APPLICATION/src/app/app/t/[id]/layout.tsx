import { TeamNav } from "@/components/teamnav";
import { pageBook } from "@/server/session";
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { book } = await pageBook(id);
  return (
    <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
      <aside className="no-print min-w-0">
        <p className="font-display text-xl font-semibold">{book.team.name}</p>
        <p className="text-slate">
          {book.team.season}
          {book.team.closed_on ? ". Closed" : ""}
        </p>
        <TeamNav id={id} />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
