/*
 * Market data for verified tokens. Genius.fun has no public API, so prices and
 * volume come from DexScreener, candles from GeckoTerminal, and anything still
 * on its bonding curve is read straight from the chain.
 */
import type { Address } from "viem";
import { findWarnings } from "../launch/impersonation";
import { curveTrades, readTokens, recentLaunches, WBNB, ZERO, type Token } from "./chain";
import seed from "./seed.json";

export type Coin = Token & {
  priceUsd: number;
  change1h: number;
  change24h: number;
  volume24h: number;
  txns1h: number;
  liquidity: number;
  marketCap: number;
  pair?: string;
  image?: string;
  score: number;
  warnings: string[];
};

export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };

export const TIMEFRAMES = [
  { id: "1m", unit: "minute", step: 1, seconds: 60 },
  { id: "5m", unit: "minute", step: 5, seconds: 300 },
  { id: "15m", unit: "minute", step: 15, seconds: 900 },
  { id: "1h", unit: "hour", step: 1, seconds: 3600 },
  { id: "4h", unit: "hour", step: 4, seconds: 14400 },
  { id: "1d", unit: "day", step: 1, seconds: 86400 },
] as const;
export type Timeframe = (typeof TIMEFRAMES)[number]["id"];

async function json<T>(url: string): Promise<T> {
  const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error(r.status === 429 ? "The chart service is busy. Retrying shortly." : `Request failed (${r.status})`);
  return r.json() as Promise<T>;
}

/* ---------- Which addresses to look at ---------- */

const KEY_SEEN = "cj-market-seen";
const KEY_WATCH = "cj-market-watch";

const load = (key: string): Address[] => {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter((a) => /^0x[0-9a-fA-F]{40}$/.test(a)) : [];
  } catch {
    return [];
  }
};
const save = (key: string, list: string[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    /* storage blocked: tracking lasts for this visit */
  }
};

export const watched = () => load(KEY_WATCH);
export function toggleWatch(address: Address) {
  const list = watched();
  const has = list.some((a) => a.toLowerCase() === address.toLowerCase());
  const next = has ? list.filter((a) => a.toLowerCase() !== address.toLowerCase()) : [address, ...list].slice(0, 50);
  save(KEY_WATCH, next);
  return next;
}

/** Genius.fun gives new tokens addresses ending in 6666. It narrows the search; the factory check decides. */
async function searchCandidates(): Promise<Address[]> {
  type Dex = { pairs?: { chainId: string; baseToken: { address: Address } }[] };
  type Gecko = { data?: { relationships: { base_token: { data: { id: string } } } }[] };
  const found = await Promise.allSettled([
    ...["6666", "6666 usdt", "6666 wbnb"].map((q) =>
      json<Dex>(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(q)}`).then((d) =>
        (d.pairs ?? []).filter((p) => p.chainId === "bsc").map((p) => p.baseToken.address),
      ),
    ),
    json<Gecko>("https://api.geckoterminal.com/api/v2/networks/bsc/trending_pools").then((d) =>
      (d.data ?? []).map((p) => p.relationships.base_token.data.id.replace("bsc_", "") as Address),
    ),
  ]);
  return found.flatMap((f) => (f.status === "fulfilled" ? f.value : [])).filter((a) => a.endsWith("6666"));
}

export async function discover(first: boolean): Promise<Address[]> {
  const [recent, search] = await Promise.all([
    recentLaunches().catch(() => [] as Address[]),
    first ? searchCandidates() : Promise.resolve([] as Address[]),
  ]);
  const seen = load(KEY_SEEN);
  const merged = unique([...recent.slice(-80).reverse(), ...search, ...seen]).slice(0, 120);
  save(KEY_SEEN, merged);
  return unique([...watched(), ...merged, ...(seed.tokens as Address[])]);
}

export const unique = (list: Address[]) => [...new Map(list.map((a) => [a.toLowerCase() as string, a])).values()];

/* ---------- Prices ---------- */

type Pair = {
  pairAddress: string;
  baseToken: { address: string };
  priceUsd?: string;
  priceNative?: string;
  volume?: { h24?: number };
  priceChange?: { h1?: number; h24?: number };
  txns?: { h1?: { buys: number; sells: number } };
  liquidity?: { usd?: number };
  marketCap?: number;
  info?: { imageUrl?: string };
};

/** The busiest pair for each address, 30 addresses per request. */
async function pairsFor(addresses: string[]) {
  const best = new Map<string, Pair>();
  const rank = (p: Pair) => (p.volume?.h24 ?? 0) * 10 + (p.liquidity?.usd ?? 0);
  const groups = Array.from({ length: Math.ceil(addresses.length / 30) }, (_, i) => addresses.slice(i * 30, i * 30 + 30));
  await Promise.allSettled(
    groups.map(async (g) => {
      for (const p of await json<Pair[]>(`https://api.dexscreener.com/tokens/v1/bsc/${g.join(",")}`)) {
        const k = p.baseToken.address.toLowerCase();
        const old = best.get(k);
        if (!old || rank(p) > rank(old)) best.set(k, p);
      }
    }),
  );
  return best;
}

const usdRates = new Map<string, number>();

/** DexScreener misses some Infinity pools. GeckoTerminal is asked about those by pool id. */
let geckoCache = { at: 0, key: "", pairs: new Map<string, Pair>() };
async function geckoPools(tokens: Token[]) {
  const ids = tokens.flatMap((t) => (t.pool ? [t.pool] : [])).slice(0, 30);
  const key = ids.join(",");
  if (!ids.length || (geckoCache.key === key && Date.now() - geckoCache.at < 60_000)) return geckoCache.pairs;
  type Pool = {
    attributes: {
      address: string;
      base_token_price_usd: string;
      fdv_usd?: string;
      reserve_in_usd?: string;
      volume_usd?: { h24?: string };
      price_change_percentage?: { h1?: string; h24?: string };
      transactions?: { h1?: { buys: number; sells: number } };
    };
    relationships: { base_token: { data: { id: string } } };
  };
  try {
    const d = await json<{ data: Pool[] }>(`https://api.geckoterminal.com/api/v2/networks/bsc/pools/multi/${key}`);
    const pairs = new Map<string, Pair>();
    for (const { attributes: a, relationships } of d.data) {
      const token = relationships.base_token.data.id.replace("bsc_", "").toLowerCase();
      pairs.set(token, {
        pairAddress: a.address,
        baseToken: { address: token },
        priceUsd: a.base_token_price_usd,
        marketCap: Number(a.fdv_usd ?? 0),
        liquidity: { usd: Number(a.reserve_in_usd ?? 0) },
        volume: { h24: Number(a.volume_usd?.h24 ?? 0) },
        priceChange: { h1: Number(a.price_change_percentage?.h1 ?? 0), h24: Number(a.price_change_percentage?.h24 ?? 0) },
        txns: a.transactions,
      });
    }
    geckoCache = { at: Date.now(), key, pairs };
  } catch {
    /* rate limited: keep what we had */
  }
  return geckoCache.pairs;
}

function scoreOf(c: Omit<Coin, "score" | "warnings">) {
  const age = Date.now() / 1000 - c.launchedAt;
  return (
    Math.log10(1 + c.volume24h) * 3 +
    Math.log10(1 + c.txns1h) * 4 +
    Math.log10(1 + c.liquidity) +
    (c.graduated ? 0 : c.progress * 9) +
    Math.max(-2, Math.min(4, c.change1h / 10)) +
    (age < 3600 ? 2 : 0)
  );
}

export async function loadCoins(addresses: Address[]): Promise<Coin[]> {
  const tokens = await readTokens(addresses);
  const quoteIds = [...new Set(tokens.map((t) => (t.quote === ZERO ? WBNB : t.quote)))];
  const [pairs, quotePairs] = await Promise.all([pairsFor(tokens.map((t) => t.address)), pairsFor(quoteIds)]);
  quotePairs.forEach((p, k) => p.priceUsd && usdRates.set(k, Number(p.priceUsd)));
  const gecko = await geckoPools(tokens.filter((t) => t.graduated && !pairs.has(t.address.toLowerCase())));

  return tokens.map((t) => {
    const pair = pairs.get(t.address.toLowerCase()) ?? gecko.get(t.address.toLowerCase());
    const rate = usdRates.get((t.quote === ZERO ? WBNB : t.quote).toLowerCase()) ?? 0;
    const priceUsd = t.graduated && pair?.priceUsd ? Number(pair.priceUsd) : t.spot * rate;
    const coin = {
      ...t,
      priceUsd,
      change1h: pair?.priceChange?.h1 ?? 0,
      change24h: pair?.priceChange?.h24 ?? 0,
      volume24h: pair?.volume?.h24 ?? 0,
      txns1h: (pair?.txns?.h1?.buys ?? 0) + (pair?.txns?.h1?.sells ?? 0),
      liquidity: pair?.liquidity?.usd ?? t.raised * rate,
      marketCap: pair?.marketCap ?? priceUsd * 1e9,
      pair: pair?.pairAddress ?? t.pool,
      image: pair?.info?.imageUrl,
    };
    // Copycats of well-known coins sink to the bottom however busy they look
    const warnings = findWarnings(t.name, t.symbol, t.address);
    return { ...coin, score: scoreOf(coin) - (warnings.length ? 100 : 0), warnings };
  });
}

/* ---------- Candles ---------- */

const cache = new Map<string, { at: number; candles: Candle[] }>();

/** Quiet periods have no candles upstream, so carry the last close across them. */
function fill(candles: Candle[], seconds: number, limit: number) {
  const out: Candle[] = [];
  for (const k of candles) {
    let prev = out[out.length - 1];
    if (prev) {
      let t = Math.max(prev.t + seconds, k.t - seconds * limit);
      for (; t < k.t; t += seconds) out.push((prev = { t, o: prev.c, h: prev.c, l: prev.c, c: prev.c, v: 0 }));
    }
    out.push(k);
  }
  return out.slice(-limit);
}

export const CANDLES = 80;

export async function loadCandles(coin: Coin, frame: Timeframe): Promise<{ candles: Candle[]; source: string }> {
  const tf = TIMEFRAMES.find((f) => f.id === frame)!;

  if (coin.graduated && coin.pair) {
    const key = `${coin.pair}:${frame}`;
    let hit = cache.get(key);
    // GeckoTerminal allows about 30 requests a minute
    if (!hit || Date.now() - hit.at > 45_000) {
      const url = `https://api.geckoterminal.com/api/v2/networks/bsc/pools/${coin.pair}/ohlcv/${tf.unit}?aggregate=${tf.step}&limit=${CANDLES}&currency=usd&token=${coin.address}`;
      const d = await json<{ data: { attributes: { ohlcv_list: number[][] } } }>(url);
      const list = d.data.attributes.ohlcv_list.map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v })).sort((a, b) => a.t - b.t);
      hit = { at: Date.now(), candles: fill(list, tf.seconds, CANDLES) };
      cache.set(key, hit);
    }
    return { candles: hit.candles, source: "PancakeSwap pool, via GeckoTerminal (USD)" };
  }

  if (coin.graduated) return { candles: [], source: "Graduated, but no indexed pool yet" };

  const rate = coin.spot ? coin.priceUsd / coin.spot : 0;
  if (!rate) return { candles: [], source: `No USD rate for ${coin.quoteSymbol} yet` };
  const trades = await curveTrades(coin);
  const buckets = new Map<number, Candle>();
  let last = trades[0]?.price ?? coin.spot;
  for (const x of trades) {
    const t = Math.floor(x.time / tf.seconds) * tf.seconds;
    const k = buckets.get(t) ?? { t, o: last, h: last, l: last, c: last, v: 0 };
    k.h = Math.max(k.h, x.price);
    k.l = Math.min(k.l, x.price);
    k.c = last = x.price;
    k.v += x.volume;
    buckets.set(t, k);
  }
  // The live spot price closes the chart
  const now = Math.floor(Date.now() / 1000 / tf.seconds) * tf.seconds;
  const tail = buckets.get(now) ?? { t: now, o: last, h: last, l: last, c: last, v: 0 };
  tail.c = coin.spot;
  tail.h = Math.max(tail.h, coin.spot);
  tail.l = Math.min(tail.l, coin.spot);
  buckets.set(now, tail);
  const list = [...buckets.values()].sort((a, b) => a.t - b.t);
  const span = Math.min(CANDLES, Math.ceil(3600 / tf.seconds) + 1);
  if (list[0].t > now - tf.seconds * (span - 1)) {
    const p = list[0].o;
    list.unshift({ t: now - tf.seconds * (span - 1), o: p, h: p, l: p, c: p, v: 0 });
  }
  return {
    candles: fill(list, tf.seconds, CANDLES).map((k) => ({ t: k.t, o: k.o * rate, h: k.h * rate, l: k.l * rate, c: k.c * rate, v: k.v * rate })),
    source: trades.length
      ? `Bonding curve, ${trades.length} on-chain trades in about the last hour (USD)`
      : "Bonding curve, no trades in about the last hour: showing the live price",
  };
}

/* ---------- Formatting ---------- */

export function money(n: number) {
  if (!Number.isFinite(n) || n <= 0) return "$0";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  // Tiny prices keep four significant digits without scientific notation
  return `$${n.toFixed(Math.min(18, 3 - Math.floor(Math.log10(n))))}`;
}
export const percent = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(Math.abs(n) >= 100 ? 0 : 1)}%`;
