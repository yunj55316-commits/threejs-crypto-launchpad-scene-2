import { useEffect, useState } from "react";
import { DBC_CONFIG } from "../../config";
import { findWarnings } from "../../launch/impersonation";
import type { Feed } from "../../lib/server/launches";
import { useNetwork } from "../../useNetwork";
import { NetworkSwitch } from "../NetworkSwitch";

const age = (t: number) => {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;
};
const short = (a: string) => (a ? `${a.slice(0, 5)}…${a.slice(-4)}` : "");
const chip = "rounded-full bg-white/10 px-3 py-1 text-xs font-bold hover:bg-white/20";

/** New tokens on the selected network's launchpad, refreshed while the panel is open. */
export function Tracker({ onChart }: { onChart: (address: string) => void }) {
  const net = useNetwork();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState("");
  const [mineOnly, setMineOnly] = useState(false);

  useEffect(() => {
    let stopped = false;
    let timer = 0;
    setFeed(null);
    setFailed(false);
    const poll = async () => {
      try {
        const res = await fetch(`/api/launches?network=${net.id}`);
        if (!res.ok) throw new Error();
        const data = (await res.json()) as Feed;
        if (!stopped) (setFeed(data), setFailed(false));
      } catch {
        if (!stopped) setFailed(true);
      }
      if (!stopped) timer = window.setTimeout(poll, 15_000);
    };
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [net.id]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      /* clipboard blocked: the address can still be selected */
    }
  };

  const q = query.trim().toLowerCase();
  const items = (feed?.items ?? []).filter(
    (t) =>
      (!mineOnly || net.id !== "solana" || t.config === DBC_CONFIG) &&
      (!q || `${t.name} ${t.symbol} ${t.address}`.toLowerCase().includes(q)),
  );

  return (
    <>
      <NetworkSwitch long className="bg-white/10" />
      <div className="mt-3 rounded-2xl bg-white/5 p-3 text-sm">
        <p className="font-bold">
          Watching {net.id === "bnb" ? "the Genius.fun factory contracts" : "Meteora's Dynamic Bonding Curve program"}
        </p>
        <p className="mt-1 font-mono text-xs break-all text-white/80">{net.contract}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={chip} onClick={() => void copy(net.contract)}>
            {copied === net.contract ? "Copied" : "Copy"}
          </button>
          <a className={chip} href={net.contractUrl} target="_blank" rel="noreferrer">
            Open in {net.explorer}
          </a>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <input
          aria-label="Search launches"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, symbol or address"
          className="min-w-0 flex-1 rounded-xl bg-cream px-3 py-2 text-sm text-ink"
        />
        {net.id === "solana" && DBC_CONFIG && (
          <label className="flex items-center gap-2 text-xs font-bold">
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
            This site only
          </label>
        )}
      </div>

      <p className="mt-3 text-xs text-white/60" aria-live="polite">
        {failed
          ? "Can't reach the tracker. Trying again…"
          : !feed
            ? "Looking for launches…"
            : feed.stale
              ? "The feed is not answering, so this list may be old. Trying again…"
              : "Live · refreshes every 15 seconds"}
      </p>
      {feed && !items.length && <p className="mt-3 rounded-2xl bg-white/5 p-4 text-sm">{q ? "Nothing matches that search." : "No new launches seen recently."}</p>}

      <ul className="mt-2 space-y-2">
        {items.map((t) => (
          <li key={t.address} className="rounded-2xl bg-white/5 p-3">
            <div className="flex items-center gap-3">
              {t.icon ? (
                <img src={t.icon} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-10 shrink-0 rounded-full bg-white/10 object-cover" />
              ) : (
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full font-bold text-ink" style={{ background: net.color }}>
                  {t.symbol.slice(0, 1)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">
                  {t.name} <span className="text-sun">${t.symbol}</span>
                </p>
                <p className="truncate text-xs text-white/60">
                  {short(t.address)}
                  {t.creator && ` · by ${short(t.creator)}`}
                  {t.mcap ? ` · $${Math.round(t.mcap).toLocaleString("en-US")} cap` : ""}
                </p>
              </div>
              <span className="shrink-0 text-xs font-semibold text-white/70">{age(t.createdAt)}</span>
            </div>
            {t.progress !== undefined && (
              <div className="mt-2 flex items-center gap-2 text-xs">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full bg-sun" style={{ width: `${Math.min(100, t.progress)}%` }} />
                </div>
                <span className="tabular-nums">{Math.round(t.progress)}%</span>
              </div>
            )}
            {findWarnings(t.name, t.symbol).length > 0 && (
              <p className="mt-2 text-xs font-bold text-[#ffc42b]">⚠ Imitates a well-known coin. Likely not what it claims to be.</p>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={chip} onClick={() => onChart(t.address)}>
                Chart
              </button>
              <a className={chip} href={net.tradeUrl(t.address)} target="_blank" rel="noreferrer">
                Trade
              </a>
              <a className={chip} href={net.tokenUrl(t.address)} target="_blank" rel="noreferrer">
                {net.explorer}
              </a>
              <button type="button" className={chip} onClick={() => void copy(t.address)}>
                {copied === t.address ? "Copied" : "Copy address"}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-white/60">Anyone can launch a token. A listing here is not a recommendation.</p>
    </>
  );
}
