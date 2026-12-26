/**
 * Your Telegram group or channel, for example "https://t.me/yourgroup".
 * While this is empty the join button reads "coming soon".
 */
export const TELEGRAM_URL: string = "";

export const isTelegramLink = (s: string) => /^https:\/\/t\.me\/[\w+/-]+$/.test(s);
