import { getBook } from "@/server/book";
import { NotFound } from "@/server/errors";
import { currentUser } from "@/server/session";
import { plainMoney } from "@/lib/money";
import { toCsv } from "@/lib/csvout";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return new Response("Log in first.", { status: 401 });
  try {
    const b = await getBook(u.id, (await params).id),
      what = new URL(req.url).searchParams.get("what"),
      name = new Map(b.families.map((f) => [f.id, f.label]));
    let rows: unknown[][], file: string;
    if (what === "families") {
      file = "families";
      rows = [
        ["Family", "Contact", "Fee", "Paid", "Owing", "Sender names", "Removed"],
        ...b.families.map((f) => {
          const s = b.status.get(f.id)!;
          return [
            f.label,
            f.contact,
            plainMoney(s.fee),
            plainMoney(s.paid),
            plainMoney(s.owing),
            f.aliases.join("; "),
            f.archived ? "yes" : "",
          ];
        }),
      ];
    } else if (what === "budget") {
      file = "budget";
      rows = [["Type", "Category", "Line", "Amount"], ...b.lines.map((l) => [l.kind, l.category, l.label, plainMoney(l.amount_cents)])];
    } else {
      file = "ledger";
      rows = [
        ["Date", "Type", "Category", "Description", "Family", "Amount", "Status", "Seen at bank", "Moves cash", "Receipts", "Void reason"],
        ...[...b.txns]
          .reverse()
          .map((t) => [
            t.date,
            t.kind,
            t.category,
            t.description,
            t.family_id ? name.get(t.family_id) : "",
            (t.kind === "expense" ? "-" : "") + plainMoney(t.amount_cents),
            t.status,
            t.cleared_on ?? "",
            t.cash ? "yes" : "no",
            t.receipts,
            t.void_reason,
          ]),
      ];
    }
    return new Response(toCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="dueline-${file}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    if (e instanceof NotFound) return new Response("Not found", { status: 404 });
    throw e;
  }
}
