/* Telegram webhook. GET says whether the bot is set up, POST receives messages. */
import { timingSafeEqual } from "node:crypto";
import { reply, send, telegram } from "@/lib/server/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let me: { at: number; username: string | null } | null = null;

export async function GET() {
  if (!me || Date.now() - me.at > 300_000) me = { at: Date.now(), username: (await telegram<{ username: string }>("getMe"))?.username ?? null };
  return Response.json({ configured: !!me.username, username: me.username, alerts: !!(process.env.TELEGRAM_CHAT_ID && process.env.CRON_SECRET) });
}

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || !same(request.headers.get("x-telegram-bot-api-secret-token") ?? "", secret))
    return Response.json({ error: "Not allowed" }, { status: 401 });
  const update = (await request.json().catch(() => null)) as { message?: { text?: string; chat: { id: number } } } | null;
  const message = update?.message;
  if (message?.text?.startsWith("/")) {
    const answer = await reply(message.text);
    if (answer) await send(message.chat.id, answer);
  }
  return Response.json({ ok: true });
}
