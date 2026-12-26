import { useEffect, useState } from "react";
import { TELEGRAM_BOT_URL, TELEGRAM_URL } from "../../config";

type Status = { configured: boolean; username: string | null; alerts: boolean };

const COMMANDS = [
  ["/new bnb", "Newest Genius.fun launches"],
  ["/new sol", "Newest Meteora DBC launches"],
  ["/chart <address>", "Chart and trade links for a token"],
  ["/launch", "Link to create your own token"],
  ["/docs", "Short guide to both networks"],
];

export function Telegram() {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    fetch("/api/telegram")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus({ configured: false, username: null, alerts: false }));
  }, []);

  const bot = status?.username ? `https://t.me/${status.username}` : TELEGRAM_BOT_URL;
  return (
    <>
      <div className="rounded-2xl bg-white/5 p-4">
        <p className="font-bold" role="status">
          {!status ? "Checking the bot…" : status.configured ? `@${status.username} is ready` : "The bot is not connected yet"}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {bot && (
            <a className="btn btn-primary !py-3 !text-base" href={bot} target="_blank" rel="noreferrer">
              Open the bot
            </a>
          )}
          {TELEGRAM_URL && (
            <a className="btn btn-plain !py-3 !text-base" href={TELEGRAM_URL} target="_blank" rel="noreferrer">
              Join the community
            </a>
          )}
        </div>
      </div>

      <h3 className="mt-5 text-lg font-bold">Commands</h3>
      <ul className="mt-2 divide-y divide-white/10 rounded-2xl bg-white/5 px-4">
        {COMMANDS.map(([c, d]) => (
          <li key={c} className="flex flex-wrap justify-between gap-x-4 py-2 text-sm">
            <code className="font-bold text-sun">{c}</code>
            <span className="text-white/80">{d}</span>
          </li>
        ))}
      </ul>

      <h3 className="mt-5 text-lg font-bold">Launch alerts</h3>
      <p className="mt-1 text-sm text-white/80">
        The bot can post each new launch to your channel. {status?.alerts ? "Alerts are configured." : "Alerts are not configured yet."}
      </p>

      {status && !status.configured && (
        <>
          <h3 className="mt-5 text-lg font-bold">Set it up (site owner)</h3>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-white/80">
            <li>Create a bot with @BotFather and copy its token.</li>
            <li>
              Add <code>TELEGRAM_BOT_TOKEN</code>, <code>TELEGRAM_WEBHOOK_SECRET</code> and <code>SITE_URL</code> to the server&apos;s environment.
            </li>
            <li>
              Run <code className="break-all">node --env-file=.env scripts/telegram-setup.mjs</code> once.
            </li>
            <li>
              For alerts, add <code>TELEGRAM_CHAT_ID</code> and <code>CRON_SECRET</code>, then call <code>/api/telegram/alerts</code> on a schedule.
            </li>
          </ol>
        </>
      )}
    </>
  );
}
