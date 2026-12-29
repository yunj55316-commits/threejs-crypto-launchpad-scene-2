import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { Address } from "viem";
import { discover, loadCandles, loadCoins, money, percent, TIMEFRAMES, toggleWatch, unique, watched, type Candle, type Coin, type Timeframe } from "./data";
import { createMarketScene, type Hover, type MarketScene, type Mode } from "./scene";

const TABS = [
  { id: "trending", label: "Trending" },
  { id: "new", label: "New" },
  { id: "soon", label: "Graduating" },
  { id: "watch", label: "Tracked" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const age = (s: number) => {
  if (!s) return "–";
  const d = Math.max(0, Date.now() / 1000 - s);
  return d < 3600 ? `${Math.max(1, Math.round(d / 60))}m` : d < 86400 ? `${Math.round(d / 3600)}h` : `${Math.round(d / 86400)}d`;
};
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const tone = (n: number) => (n > 0.05 ? "text-sun" : n < -0.05 ? "text-[#ff8fa0]" : "text-white/60");

function Avatar({ coin, size }: { coin: Coin; size: string }) {
  const src = coin.image || coin.logo;
  const [broken, setBroken] = useState("");
  return src && broken !== src ? (
    <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(src)} className={`${size} shrink-0 rounded-full bg-white/10 object-cover`} />
  ) : (
    <span aria-hidden className={`${size} grid shrink-0 place-items-center rounded-full bg-white/12 text-xs font-bold`}>
      {[...coin.symbol][0]}
    </span>
  );
}

const chip = "rounded-full px-3 py-1.5 text-sm font-bold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun";
const pill = (on: boolean) => `${chip} ${on ? "bg-sun text-ink" : "bg-white/8 text-white hover:bg-white/16"}`;

export function Market({ initial, onClose }: { initial?: string; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<MarketScene | null>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const charted = useRef("");

  const [coins, setCoins] = useState<Coin[]>([]);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState("");
  const [selected, setSelected] = useState<string | null>(initial ?? null);
  const [tab, setTab] = useState<Tab>("trending");
  const [mode, setMode] = useState<Mode>("chart");
  const [frame, setFrame] = useState<Timeframe>("1h");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [source, setSource] = useState("");
  const [hover, setHover] = useState<Hover>(null);
  const [watch, setWatch] = useState<Address[]>(watched);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [panel, setPanel] = useState<"list" | "info">("list");
  const [noGl, setNoGl] = useState(false);
  const addresses = useRef<Address[]>([]);

  const coin = coins.find((c) => c.address.toLowerCase() === selected?.toLowerCase()) ?? null;

  const isWatched = (a: string) => watch.some((w) => w.toLowerCase() === a.toLowerCase());

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    let l = coins.filter((c) => !q || c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q) || c.address.toLowerCase() === q);
    if (tab === "new") l = [...l].sort((a, b) => b.launchedAt - a.launchedAt);
    else if (tab === "soon") l = l.filter((c) => !c.graduated && c.progress > 0.001).sort((a, b) => b.progress - a.progress);
    else if (tab === "watch") l = l.filter((c) => watch.some((w) => w.toLowerCase() === c.address.toLowerCase()));
    else l = [...l].sort((a, b) => b.score - a.score);
    return l.slice(0, 60);
  }, [coins, tab, query, watch]);

  const pick = (address: string) => {
    setSelected(address);
    setMode("chart");
    setPanel("info");
  };

  useEffect(() => {
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const before = document.activeElement as HTMLElement | null;
    closer.current?.focus();
    try {
      scene.current = createMarketScene(canvas.current!, {
        frame: () => {
          const { x, y, width: w, height: h } = stage.current!.getBoundingClientRect();
          return { x, y, w, h };
        },
        onPick: pick,
        onHover: setHover,
        calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      });
    } catch {
      setNoGl(true);
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
      document.documentElement.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  // Discover, verify and price. New launches are looked for once a minute, prices every 20 seconds.
  useEffect(() => {
    let stopped = false;
    let timer = 0;
    let round = 0;
    const beat = async () => {
      try {
        if (!document.hidden) {
          if (round % 3 === 0) {
            const found = await discover(round === 0);
            addresses.current = unique([...(initial ? [initial as Address] : []), ...found, ...addresses.current]).slice(0, 220);
          }
          const next = await loadCoins(addresses.current);
          if (stopped) return;
          // Coins whose reads failed this round keep their last known values
          setCoins((old) => [...new Map([...old, ...next].map((c) => [c.address, c])).values()]);
          setProblem("");
          setLoading(false);
          round++;
        }
      } catch {
        if (stopped) return;
        setProblem("Can't reach BNB Chain right now. Retrying…");
        setLoading(false);
      }
      if (!stopped) timer = window.setTimeout(beat, 20_000);
    };
    void beat();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  const ranked = useMemo(() => [...coins].sort((a, b) => b.score - a.score), [coins]);

  useEffect(() => {
    if (!selected && ranked.length) setSelected(ranked[0].address);
  }, [ranked, selected]);

  useEffect(() => scene.current?.setCoins(ranked), [ranked]);
  useEffect(() => scene.current?.select(coin?.address ?? null), [coin?.address, ranked]);
  useEffect(() => scene.current?.setMode(mode), [mode]);

  // The chart of the selected token, refreshed while it is on screen
  const latest = useRef(coin);
  latest.current = coin;
  useEffect(() => {
    if (!coin) return;
    let stopped = false;
    let timer = 0;
    setCandles([]);
    setSource("Loading price history…");
    scene.current?.setCandles([], false);
    charted.current = "";
    const beat = async () => {
      let delay = 20_000;
      try {
        const next = await loadCandles(latest.current!, frame);
        if (stopped) return;
        const id = `${coin.address}:${frame}`;
        scene.current?.setCandles(next.candles, charted.current !== id);
        charted.current = id;
        setCandles(next.candles);
        setSource(next.source);
      } catch (e) {
        if (stopped) return;
        setSource((e as Error).message.startsWith("The chart") ? (e as Error).message : "Price history didn't load. Retrying…");
        delay = 8_000;
      }
      if (!stopped) timer = window.setTimeout(beat, delay);
    };
    void beat();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [coin?.address, coin?.graduated, coin?.pair, frame]);

  // Curve tokens only have about an hour of on-chain history to draw
  const frames = coin && !coin.graduated ? TIMEFRAMES.slice(0, 3) : TIMEFRAMES;
  useEffect(() => {
    if (coin && !coin.graduated && !["1m", "5m", "15m"].includes(frame)) setFrame("1m");
  }, [coin?.address, coin?.graduated]);

  const track = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(q)) {
      setNotice(q ? "Paste a full contract address (0x…) to track it." : "");
      return;
    }
    setNotice("Checking the Genius.fun factories…");
    try {
      const [found] = await loadCoins([q as Address]);
      if (!found) return setNotice("No Genius.fun factory launched that address, so it is not listed.");
      addresses.current = unique([found.address, ...addresses.current]);
      setCoins((old) => [...old.filter((c) => c.address !== found.address), found]);
      if (!isWatched(found.address)) setWatch(toggleWatch(found.address));
      setQuery("");
      setTab("watch");
      pick(found.address);
      setNotice(`Tracking $${found.symbol}.`);
    } catch {
      setNotice("Couldn't check that address. Try again.");
    }
  };

  const last = candles[candles.length - 1];

  return (
    <div data-lenis-prevent role="dialog" aria-modal="true" aria-label="Genius.fun market" className="fixed inset-0 z-50 overflow-hidden bg-[#07071c] text-white">
      <canvas
        ref={canvas}
        role="img"
        aria-label={coin ? `3D price chart of $${coin.symbol}${last ? `, latest ${money(last.c)}` : ""}` : "3D token market"}
        className="absolute inset-0 h-full w-full touch-none"
      />

      <div className="pointer-events-none absolute inset-0 flex flex-col gap-2 p-2 sm:p-3">
        <header className="pointer-events-auto flex flex-wrap items-center gap-2">
          <h2 className="mr-1 font-display text-xl leading-none text-sun sm:text-2xl">Genius market</h2>
          <div className="flex gap-1" role="group" aria-label="View">
            <button type="button" aria-pressed={mode === "chart"} onClick={() => setMode("chart")} className={pill(mode === "chart")}>
              Chart
            </button>
            <button type="button" aria-pressed={mode === "galaxy"} onClick={() => setMode("galaxy")} className={pill(mode === "galaxy")}>
              Galaxy
            </button>
          </div>
          <button type="button" onClick={() => scene.current?.resetView()} className={`${pill(false)} max-sm:hidden`}>
            Reset view
          </button>
          <form onSubmit={track} className="order-last flex w-full gap-1 sm:order-none sm:ml-auto sm:w-auto">
            <label className="sr-only" htmlFor="market-search">
              Search by name, or paste a contract address to track it
            </label>
            <input
              id="market-search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setNotice("");
              }}
              placeholder="Search or paste contract 0x…"
              spellCheck={false}
              autoComplete="off"
              className="min-w-0 flex-1 rounded-full border border-white/15 bg-ink/90 px-4 py-1.5 text-sm outline-none focus:border-sun sm:w-56 lg:w-72"
            />
            <button type="submit" className={pill(true)}>
              Track
            </button>
          </form>
          <button ref={closer} type="button" onClick={onClose} aria-label="Close market" className={`${pill(false)} ml-auto sm:ml-0`}>
            ✕
          </button>
        </header>
        {(notice || problem) && (
          <p role="status" className="pointer-events-auto self-center rounded-full bg-ink/95 px-4 py-1.5 text-center text-sm font-semibold">
            {notice || problem}
          </p>
        )}

        <div className="flex min-h-0 flex-1 flex-col gap-2 landscape:flex-row">
          {/* Token list */}
          <section
            aria-label="Tokens"
            className={`panel pointer-events-auto order-3 flex min-h-0 flex-col p-2 max-lg:h-[38%] max-lg:landscape:h-auto max-lg:landscape:w-64 lg:order-1 lg:w-72 ${panel === "list" ? "" : "max-lg:hidden"}`}
          >
            <div className="flex gap-1 overflow-x-auto pb-1" role="group" aria-label="Sort tokens">
              {TABS.map((t) => (
                <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)} className={`${pill(tab === t.id)} !px-2.5 !text-xs`}>
                  {t.label}
                </button>
              ))}
              <button type="button" onClick={() => setPanel("info")} className={`${pill(false)} !px-2.5 !text-xs lg:hidden`}>
                Details ›
              </button>
            </div>
            <ol className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {list.map((c, i) => (
                <li key={c.address}>
                  <button
                    type="button"
                    aria-current={coin?.address === c.address}
                    onClick={() => pick(c.address)}
                    className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-white/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sun ${coin?.address === c.address ? "bg-white/12" : ""}`}
                  >
                    <span className="w-5 text-xs text-white/50 tabular-nums">{i + 1}</span>
                    <Avatar coin={c} size="size-8" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">
                        ${c.symbol}
                        {c.warnings.length > 0 && <span title="Looks like another coin"> ⚠️</span>}
                      </span>
                      <span className="block truncate text-xs text-white/55">
                        {c.name} · {age(c.launchedAt)}
                      </span>
                    </span>
                    <span className="text-right text-xs tabular-nums">
                      <span className="block font-semibold">{money(c.marketCap)}</span>
                      {c.graduated ? (
                        <span className={tone(c.change24h)}>{c.priceUsd ? percent(c.change24h) : "graduated"}</span>
                      ) : (
                        <span className="text-[#ffc42b]">{Math.round(c.progress * 100)}% curve</span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
              {!list.length && (
                <li className="px-2 py-4 text-sm text-white/70">
                  {loading
                    ? "Reading the factories…"
                    : tab === "watch"
                      ? "Paste a contract address above, or star a token, to track it."
                      : query
                        ? "No match. Paste the full contract address and press Track."
                        : "Nothing here yet."}
                </li>
              )}
            </ol>
          </section>

          {/* The 3D scene shows through this gap */}
          <div className="order-1 flex min-h-0 min-w-0 flex-1 flex-col lg:order-2">
            <div ref={stage} className="relative min-h-0 flex-1">
              {noGl && <p className="absolute inset-0 grid place-items-center p-4 text-center">The 3D chart needs WebGL, which is off in this browser. The list and details still work.</p>}
            </div>
            {mode === "chart" ? (
              <div className="pointer-events-auto flex flex-col items-center gap-1">
                <div className="flex max-w-full gap-1 overflow-x-auto" role="group" aria-label="Candle size">
                  {frames.map((f) => (
                    <button key={f.id} type="button" aria-pressed={frame === f.id} onClick={() => setFrame(f.id)} className={`${pill(frame === f.id)} !px-2.5 !py-1 !text-xs`}>
                      {f.id}
                    </button>
                  ))}
                </div>
                <p className="max-w-full rounded-full bg-ink/80 px-3 py-0.5 text-center text-xs text-white/70 [@media(max-height:500px)]:sr-only">{source}</p>
              </div>
            ) : (
              <p className="self-center rounded-full bg-ink/80 px-3 py-1 text-center text-xs text-white/75">
                Bigger coins trade more. Ring: green up, red down. Tap one to chart it.
              </p>
            )}
          </div>

          {/* Selected token */}
          <section
            aria-label="Token details"
            className={`panel pointer-events-auto order-3 min-h-0 overflow-y-auto overscroll-contain p-3 max-lg:h-[38%] max-lg:landscape:h-auto max-lg:landscape:w-64 lg:w-72 ${panel === "info" ? "" : "max-lg:hidden"}`}
          >
            <button type="button" onClick={() => setPanel("list")} className={`${pill(false)} mb-2 !text-xs lg:hidden`}>
              ‹ All tokens
            </button>
            {coin ? <Details key={coin.address} coin={coin} watched={isWatched(coin.address)} onWatch={() => setWatch(toggleWatch(coin.address))} /> : <p className="text-sm text-white/70">Pick a token to see it here.</p>}
          </section>
        </div>
      </div>

      {hover && (
        <div
          className="pointer-events-none fixed z-10 w-44 rounded-xl border border-white/15 bg-ink/95 p-2 text-xs tabular-nums shadow-xl"
          style={{ left: Math.min(hover.x + 14, window.innerWidth - 184), top: Math.max(8, Math.min(hover.y + 14, window.innerHeight - 120)) }}
        >
          {hover.kind === "coin" ? (
            <>
              <p className="truncate font-bold">${hover.coin.symbol}</p>
              <p className="truncate text-white/60">{hover.coin.name}</p>
              <p>Cap {money(hover.coin.marketCap)}</p>
              <p>24h volume {money(hover.coin.volume24h)}</p>
            </>
          ) : (
            <>
              <p className="font-bold">{new Date(hover.candle.t * 1000).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
              <p>Open {money(hover.candle.o)}</p>
              <p>High {money(hover.candle.h)}</p>
              <p>Low {money(hover.candle.l)}</p>
              <p className={hover.candle.c >= hover.candle.o ? "text-sun" : "text-[#ff8fa0]"}>Close {money(hover.candle.c)}</p>
              <p>Volume {money(hover.candle.v)}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Details({ coin, watched, onWatch }: { coin: Coin; watched: boolean; onWatch: () => void }) {
  const [copied, setCopied] = useState(false);
  const stats = [
    ["Market cap", money(coin.marketCap)],
    ["Liquidity", money(coin.liquidity)],
    ["24h volume", money(coin.volume24h)],
    ["Trades, 1h", coin.pair ? String(coin.txns1h) : "–"],
    ["1h", coin.pair ? percent(coin.change1h) : "–"],
    ["Age", age(coin.launchedAt)],
  ];
  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <Avatar coin={coin} size="size-11" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg font-bold">${coin.symbol}</h3>
          <p className="truncate text-sm text-white/60">{coin.name}</p>
        </div>
        <button type="button" aria-pressed={watched} onClick={onWatch} className={pill(watched)}>
          {watched ? "★ Tracked" : "☆ Track"}
        </button>
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums">{money(coin.priceUsd)}</p>
      {coin.pair && <p className={`text-sm font-semibold ${tone(coin.change24h)}`}>{percent(coin.change24h)} in 24h</p>}

      {coin.warnings.map((w) => (
        <p key={w} className="mt-2 rounded-xl bg-[#ff5d73]/20 px-3 py-2 text-xs font-semibold">
          ⚠️ {w}
        </p>
      ))}

      <div className="mt-3">
        <p className="flex justify-between text-xs">
          <span className="text-white/60">{coin.graduated ? "Graduated to PancakeSwap" : "Bonding curve"}</span>
          <span className="tabular-nums">
            {coin.graduated ? "100%" : `${+coin.raised.toFixed(3)} / ${+coin.goal.toFixed(2)} ${coin.quoteSymbol}`}
          </span>
        </p>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-[#1f8f78] to-sun" style={{ width: `${coin.progress * 100}%` }} />
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2">
        {stats.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-white/6 px-2.5 py-1.5">
            <dt className="text-[0.7rem] text-white/55">{k}</dt>
            <dd className="text-sm font-bold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <button
        type="button"
        onClick={() => navigator.clipboard.writeText(coin.address).then(() => setCopied(true), () => setCopied(false))}
        title={coin.address}
        className="mt-3 flex w-full items-center justify-between rounded-xl bg-white/6 px-3 py-2 text-xs hover:bg-white/12"
      >
        <span className="font-mono">{short(coin.address)}</span>
        <span className="font-bold">{copied ? "Copied" : "Copy contract"}</span>
      </button>
      <p className="mt-1 text-[0.7rem] text-white/50">Verified: launched by the Genius.fun {coin.gen} factory. That proves origin, not safety.</p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {[
          ["Trade on Genius", `https://genius.fun/token/${coin.address}`],
          ["BscScan", `https://bscscan.com/token/${coin.address}`],
          ...(coin.pair ? [["DexScreener", `https://dexscreener.com/bsc/${coin.pair}`]] : []),
        ].map(([label, href], i) => (
          <a key={label} href={href} target="_blank" rel="noopener noreferrer" className={`${pill(i === 0)} !text-xs`}>
            {label} ↗
          </a>
        ))}
      </div>
      {coin.description && <p className="mt-3 text-xs leading-relaxed text-white/65">{coin.description}</p>}
    </div>
  );
}
