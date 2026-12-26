/*
 * Posts launches that have not been announced yet to TELEGRAM_CHAT_ID. Call it from a scheduler
 * with "Authorization: Bearer <CRON_SECRET>".
 */
import { inArray } from "drizzle-orm";
import { alerts } from "@/db/schema";
import { DBC_CONFIG } from "@/config";
import { getLaunches } from "@/lib/server/launches";
import { describe, send } from "@/lib/server/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const memory = new Set<string>();

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Not allowed" }, { status: 401 });
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!chat || !process.env.TELEGRAM_BOT_TOKEN) return Response.json({ error: "Telegram is not configured." }, { status: 503 });

  const [bnb, sol] = await Promise.all([getLaunches("bnb"), getLaunches("solana")]);
  // With your own DBC config set, Solana alerts are limited to launches made from it
  const solana = DBC_CONFIG ? sol.items.filter((t) => t.config === DBC_CONFIG) : sol.items;
  const recent = [...bnb.items, ...solana].filter((t) => Date.now() - t.createdAt < 3_600_000);

  const db = process.env.DATABASE_URL ? (await import("@/db")).db : null;
  const sent = new Set(memory);
  if (db && recent.length) {
    const rows = await db.select().from(alerts).where(inArray(alerts.address, recent.map((t) => t.address)));
    rows.forEach((r) => sent.add(r.address));
  }
  let posted = 0;
  for (const token of recent.filter((t) => !sent.has(t.address)).slice(0, 8)) {
    // Claim it first, so two overlapping runs cannot both post it
    if (db && !(await db.insert(alerts).values({ address: token.address }).onConflictDoNothing().returning()).length) continue;
    memory.add(token.address);
    if ((await send(chat, `🚀 New launch\n${describe(token)}`)) !== null) posted++;
  }
  return Response.json({ posted });
}
