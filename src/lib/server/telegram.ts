/* The Telegram bot's replies and launch alerts. The bot token stays on the server. */
import { findWarnings } from "@/launch/impersonation";
import { NETWORKS, type NetworkId } from "@/networks";
import type { TokenLaunch } from "../launchTypes";
import { getLaunches } from "./launches";

export async function telegram<T = unknown>(method: string, body?: object): Promise<T | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body ?? {}),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json()) as { ok: boolean; result?: T; description?: string };
    if (!data.ok) console.warn("telegram", method, data.description);
    return data.ok ? (data.result ?? null) : null;
  } catch {
    return null;
  }
}

export const send = (chat: string | number, text: string) =>
  telegram("sendMessage", { chat_id: chat, text, parse_mode: "HTML", link_preview_options: { is_disabled: true } });

/** Token names are written by strangers: escape them and break any links. */
const safe = (s: string) => s.replace(/:\/\/|\./g, " ").replace(/@/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function describe(t: TokenLaunch) {
  const net = NETWORKS[t.network];
  const warn = findWarnings(t.name, t.symbol).length ? "\n⚠️ Imitates a well-known coin" : "";
  return `<b>${safe(t.name)}</b> ($${safe(t.symbol)}) on ${net.name}${warn}\n<code>${t.address}</code>\n<a href="${net.tradeUrl(t.address)}">Trade</a> · <a href="${net.tokenUrl(t.address)}">${net.explorer}</a>`;
}

const site = () => process.env.SITE_URL?.replace(/\/+$/, "") ?? "";

const HELP = () =>
  [
    "<b>Crypto Junkie launch bot</b>",
    "/new bnb — newest Genius.fun launches",
    "/new sol — newest Meteora DBC launches",
    "/chart &lt;address&gt; — chart link for a token",
    "/launch — create your own token",
    "/docs — how it all works",
    site() && `\n${site()}`,
    "\nMeme tokens are risky and can lose all value.",
  ]
    .filter(Boolean)
    .join("\n");

export async function reply(text: string): Promise<string | null> {
  const [command = "", arg = ""] = text.trim().split(/\s+/);
  const name = command.split("@")[0].toLowerCase();
  if (name === "/start" || name === "/help") return HELP();
  if (name === "/new") {
    const network: NetworkId = /^sol/i.test(arg) ? "solana" : "bnb";
    const { items } = await getLaunches(network);
    return items.length ? items.slice(0, 5).map(describe).join("\n\n") : "No launches seen in the last little while. Try again soon.";
  }
  if (name === "/chart") {
    if (/^0x[0-9a-fA-F]{40}$/.test(arg)) return `<a href="https://dexscreener.com/bsc/${arg}">BNB Chain chart</a> · <a href="${NETWORKS.bnb.tradeUrl(arg)}">Curve on Genius.fun</a>`;
    if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(arg)) return `<a href="https://dexscreener.com/solana/${arg}">Solana chart</a> · <a href="${NETWORKS.solana.tradeUrl(arg)}">Trade on Jupiter</a>`;
    return "Send /chart followed by a token address.";
  }
  if (name === "/launch") return site() ? `Create your token on BNB Chain or Solana:\n${site()}` : "Open the Crypto Junkie site to create your token.";
  if (name === "/docs") return "BNB Chain launches use Genius.fun and graduate to PancakeSwap at 15 BNB.\nSolana launches use a Meteora Dynamic Bonding Curve and graduate to Meteora DAMM v2 after about 89 SOL.\nFull docs are in the site's side menu.";
  return null;
}
