import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** The database is optional, so it is only checked when one is configured. */
export async function GET() {
  try {
    if (process.env.DATABASE_URL) await (await import("@/db")).db.execute(sql`select 1`);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
