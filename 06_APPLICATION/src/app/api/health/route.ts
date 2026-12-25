import { one } from "@/server/db";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    await one("select 1 ok");
    return Response.json({ ok: true });
  } catch (e) {
    console.error(e);
    return Response.json({ ok: false }, { status: 503 });
  }
}
