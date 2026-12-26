import { useEffect, useState } from "react";
import { NETWORKS } from "../../networks";
import type { LaunchRecord } from "../../launch/factory";

type Trade = { t: number; side: "buy" | "sell"; quote: number; price: number };

const isEvm = (a: string) => /^0x[0-9a-fA-F]{40}$/.test(a);
const isSol = (a: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
const chip = "rounded-full px-3 py-1.5 text-xs font-bold";

/** Price of each recent trade on a BNB bonding curve, straight from the chain. */
function CurveTrades({ token }: { token: string }) {
  const [trades, setTrades] = useState<Trade[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stopped = false;
    let timer = 0;
    setTrades(null);
    setError("");
    const poll = async () => {
      try {
        const res = await fetch(`/api/chart?token=${token}`);
        const data = (await res.json()) as { trades?: Trade[]; error?: string };
        if (stopped) return;
        if (data.trades) (setTrades(data.trades), setError(""));
        else setError(data.error ?? "Could not load trades.");
      } catch {
        if (!stopped) setError("Could not load trades.");
      }
      if (!stopped) timer = window.setTimeout(poll, 15_000);
    };
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [token]);

  if (error) return <p className="rounded-2xl bg-white/5 p-4 text-sm">{error}</p>;
  if (!trades) return <p className="rounded-2xl bg-white/5 p-4 text-sm">Reading trades from the curve…</p>;
  if (!trades.length)
    return <p className="rounded-2xl bg-white/5 p-4 text-sm">No curve trades in the last hour or so. If the token has graduated, use the DEX chart.</p>;

  const prices = trades.map((t) => t.price);
  const min = Math.min(...prices);
  const range = Math.max(...prices) - min || min || 1;
  const x = (i: number) => (trades.length === 1 ? 300 : 8 + (i / (trades.length - 1)) * 584);
  const y = (p: number) => 232 - ((p - min) / range) * 220;
  const last = trades[trades.length - 1];
  return (
    <div className="rounded-2xl bg-ink p-4">
      <p className="flex flex-wrap justify-between gap-2 text-sm font-bold tabular-nums">
        <span>Last {last.price.toPrecision(4)} per token</span>
        <span className="text-white/60">{trades.length} recent trades</span>
      </p>
      <svg viewBox="0 0 600 240" className="mt-3 w-full" role="img" aria-label="Price of recent trades">
        <polyline points={trades.map((t, i) => `${x(i)},${y(t.price)}`).join(" ")} fill="none" stroke="#f1f7e8" strokeOpacity=".6" strokeWidth="2" />
        {trades.map((t, i) => (
          <circle key={i} cx={x(i)} cy={y(t.price)} r="4" fill={t.side === "buy" ? "#bfe23c" : "#ff6b57"}>
            <title>{`${t.side} ${t.quote.toFixed(4)} at ${t.price.toPrecision(4)}`}</title>
          </circle>
        ))}
      </svg>
      <p className="mt-2 text-xs text-white/60">Green is a buy, red is a sell. Prices are in the curve&apos;s quote asset (usually BNB), before fees.</p>
    </div>
  );
}

export function Charts({ token, onToken, mine }: { token: string; onToken: (a: string) => void; mine: (LaunchRecord | null)[] }) {
  const [input, setInput] = useState(token);
  const [source, setSource] = useState<"curve" | "dex">("curve");
  useEffect(() => setInput(token), [token]);

  const valid = isEvm(token) || isSol(token);
  const net = isEvm(token) ? NETWORKS.bnb : NETWORKS.solana;
  const showCurve = isEvm(token) && source === "curve";

  return (
    <>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          onToken(input.trim());
        }}
      >
        <input
          aria-label="Token address"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Paste a BNB or Solana token address"
          className="min-w-0 flex-1 rounded-xl bg-cream px-3 py-2 font-mono text-sm text-ink"
        />
        <button type="submit" className="rounded-xl bg-sun px-4 text-sm font-bold text-ink">
          Show
        </button>
      </form>
      <div className="mt-2 flex flex-wrap gap-2">
        {mine.map(
          (r) =>
            r && (
              <button key={r.address} type="button" className={`${chip} bg-white/10 hover:bg-white/20`} onClick={() => onToken(r.address)}>
                Your ${r.ticker}
              </button>
            ),
        )}
      </div>

      {!token && <p className="mt-4 rounded-2xl bg-white/5 p-4 text-sm">Paste a token address, or pick one from New launches.</p>}
      {token && !valid && <p role="alert" className="mt-4 rounded-2xl bg-white/5 p-4 text-sm">That is not a BNB Chain or Solana address.</p>}
      {valid && (
        <div className="mt-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {isEvm(token) &&
              (["curve", "dex"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={source === s} onClick={() => setSource(s)} className={`${chip} ${source === s ? "bg-cream text-ink" : "bg-white/10"}`}>
                  {s === "curve" ? "Bonding curve" : "DEX chart"}
                </button>
              ))}
            <a className={`${chip} bg-white/10`} href={net.tradeUrl(token)} target="_blank" rel="noreferrer">
              Trade on {net.id === "bnb" ? "Genius.fun" : "Jupiter"}
            </a>
          </div>
          {showCurve ? (
            <CurveTrades token={token} />
          ) : (
            <>
              <iframe
                key={token}
                title="Token price chart from DexScreener"
                src={`https://dexscreener.com/${isEvm(token) ? "bsc" : "solana"}/${token}?embed=1&theme=dark&info=0`}
                className="h-[62svh] min-h-96 w-full rounded-2xl border-0 bg-ink"
              />
              <p className="mt-2 text-xs text-white/60">Chart by DexScreener. A brand new token can take a few minutes to appear.</p>
            </>
          )}
        </div>
      )}
    </>
  );
}
