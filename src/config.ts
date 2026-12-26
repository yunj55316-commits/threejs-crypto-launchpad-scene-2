/**
 * Your Telegram group or channel, for example "https://t.me/yourgroup".
 * While this is empty the join button reads "coming soon".
 */
export const TELEGRAM_URL: string = process.env.NEXT_PUBLIC_TELEGRAM_URL ?? "";

/** Your Telegram bot, for example "https://t.me/yourlaunchbot". */
export const TELEGRAM_BOT_URL: string = process.env.NEXT_PUBLIC_TELEGRAM_BOT_URL ?? "";

/** Browser-safe Solana RPC. Set your own (Helius, Triton, QuickNode...) before real traffic. */
export const SOLANA_RPC: string = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://solana-rpc.publicnode.com";

/**
 * Your Meteora DBC config key. When set, every Solana launch uses it and you earn the partner fee.
 * When empty, each launch creates its own config and the creator keeps that fee.
 */
export const DBC_CONFIG: string = (process.env.NEXT_PUBLIC_DBC_CONFIG ?? "").trim();

export const isTelegramLink = (s: string) => /^https:\/\/t\.me\/[\w+/-]+$/.test(s);
