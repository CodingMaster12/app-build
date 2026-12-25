import { getReceipt } from "@/server/book";
import { NotFound } from "@/server/errors";
import { currentUser } from "@/server/session";
export async function GET(_: Request, { params }: { params: Promise<{ id: string; rid: string }> }) {
  const u = await currentUser();
  if (!u) return new Response("Log in first.", { status: 401 });
  const { id, rid } = await params;
  try {
    const r = await getReceipt(u.id, id, rid);
    return new Response(new Uint8Array(r.data), {
      headers: {
        "Content-Type": r.mime,
        "Content-Disposition": `${r.mime === "application/pdf" ? "attachment" : "inline"}; filename="receipt.${r.mime.split("/")[1]}"`,
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    if (e instanceof NotFound) return new Response("Not found", { status: 404 });
    throw e;
  }
}
