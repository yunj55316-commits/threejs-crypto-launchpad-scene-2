/*
 * Read-only tracking of Genius.fun launches by contract address.
 * A token is only listed when one of Genius.fun's published factories vouches for it,
 * so look-alike contracts (the "6666" suffix proves nothing) never get in.
 */
import { formatUnits, getAddress, parseAbi, parseAbiItem, type Address } from "viem";
import { client, erc20 } from "../launch/chain";

export const ZERO: Address = "0x0000000000000000000000000000000000000000";
export const WBNB: Address = "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c";

/** From https://genius.fun/contracts/manifest.json */
const CONFIGURABLE: Address = "0x52609D5dc0f34B4D077dc6F568B17BEb0878AB67";
const FOUNDATION: { address: Address; gen: Gen }[] = [
  { address: "0x37eE8AeE29C5efd3C1A7edA6dF3F510779928a37", gen: "4.2" },
  { address: "0x78EAE9537C0ef90DFe9B7ae964682Fe8138afe31", gen: "4.1" },
];

export type Gen = "5.2" | "4.2" | "4.1";

export type Token = {
  address: Address;
  curve: Address;
  gen: Gen;
  name: string;
  symbol: string;
  logo?: string;
  description?: string;
  /** The wallet that launched it */
  creator?: Address;
  /** https links the creator set at launch: [label, url] */
  links: [string, string][];
  quote: Address;
  quoteSymbol: string;
  quoteDecimals: number;
  launchedAt: number;
  raised: number;
  goal: number;
  progress: number;
  graduated: boolean;
  /** Curve spot price, in the quote asset */
  spot: number;
  /** PancakeSwap Infinity pool id, once graduated */
  pool?: string;
};

const modulesAbi = parseAbi([
  "struct Modules { address token; address curve; address processor; address dividendVault; address liquidityVault; }",
  "function modulesOf(address token) view returns (Modules)",
]);

const field = (name: string, type: string) => ({ name, type });
const launchedAbi = [
  {
    type: "function",
    name: "getLaunchedToken",
    stateMutability: "view",
    inputs: [field("token", "address")],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          ...["token", "curve", "deployer", "creatorFeeRecipient", "pairToken"].map((n) => field(n, "address")),
          field("graduationThreshold", "uint256"),
          field("poolFee", "uint24"),
          field("tickSpacing", "int24"),
          field("creatorTaxBps", "uint16"),
          field("buybackEnabled", "bool"),
          field("phase", "uint8"),
          field("sweptQuote", "uint256"),
          field("sweptTokens", "uint256"),
          field("sweptAt", "uint256"),
          field("exists", "bool"),
        ],
      },
    ],
  },
] as const;

const curveAbi = parseAbi([
  "function realQuoteReserve() view returns (uint256)",
  "function graduationThreshold() view returns (uint256)",
  "function graduated() view returns (bool)",
  "function pairToken() view returns (address)",
  "function launchedAt() view returns (uint256)",
  "function getReserves() view returns (uint256, uint256)",
]);

const infoAbi = parseAbi([
  "struct Socials { string twitter; string telegram; string discord; string website; string farcaster; }",
  "function getTokenInfo() view returns (address, string, string, Socials)",
]);

const poolAbi = parseAbi(["function poolIdFor(address token) view returns (bytes32)"]);
const factoryOf = (gen: Gen) => (gen === "5.2" ? CONFIGURABLE : FOUNDATION.find((f) => f.gen === gen)!.address);
const pools = new Map<Address, string>();

/** The pool a graduated token trades in, straight from the factory that launched it. */
async function addPools(tokens: Token[]) {
  const missing = tokens.filter((t) => t.graduated && !pools.has(t.address));
  if (missing.length) {
    const r = await client.multicall({
      contracts: missing.map((t) => ({ address: factoryOf(t.gen), abi: poolAbi, functionName: "poolIdFor", args: [t.address] }) as const),
    });
    missing.forEach((t, i) => r[i].status === "success" && pools.set(t.address, r[i].result as string));
  }
  return tokens.map((t) => (t.graduated ? { ...t, pool: pools.get(t.address) } : t));
}

/** Addresses that are proven not to be launches are not asked about again this visit. */
const rejected = new Set<string>();
/** Fields that never change after launch */
const fixed = new Map<string, Pick<Token, "curve" | "gen">>();

async function identify(addresses: Address[]) {
  const unknown = addresses.filter((a) => !fixed.has(a.toLowerCase()) && !rejected.has(a.toLowerCase()));
  if (!unknown.length) return;
  const results = await client.multicall({
    contracts: unknown.flatMap((a) => [
      { address: CONFIGURABLE, abi: modulesAbi, functionName: "modulesOf", args: [a] },
      ...FOUNDATION.map((f) => ({ address: f.address, abi: launchedAbi, functionName: "getLaunchedToken", args: [a] })),
    ]),
    batchSize: 16_384,
  });
  const width = 1 + FOUNDATION.length;
  unknown.forEach((a, i) => {
    const row = results.slice(i * width, i * width + width);
    const at = row.findIndex((r) => r.status === "success" && (r.result as { token: string }).token.toLowerCase() === a.toLowerCase());
    if (at >= 0) {
      const { curve } = row[at].result as { curve: Address };
      fixed.set(a.toLowerCase(), { curve, gen: at === 0 ? "5.2" : FOUNDATION[at - 1].gen });
    } else if (row.every((r) => r.status === "success")) rejected.add(a.toLowerCase());
  });
}

const quotes = new Map<string, { symbol: string; decimals: number }>([[ZERO, { symbol: "BNB", decimals: 18 }]]);

/** The public ipfs.io gateway blocks other sites from drawing its images, so IPFS links go through Pinata's. */
export const webUrl = (url?: string) => {
  if (!url) return undefined;
  const ipfs = /^(?:ipfs:\/\/(?:ipfs\/)?|https:\/\/(?:ipfs\.io|dweb\.link|w3s\.link)\/ipfs\/)(.+)$/.exec(url);
  if (ipfs) return `https://gateway.pinata.cloud/ipfs/${ipfs[1]}`;
  return /^https:\/\//.test(url) ? url : undefined;
};

/** Name, symbol, logo and terms are set at launch, so they are read once. */
type Fixed = Pick<Token, "name" | "symbol" | "logo" | "description" | "creator" | "links" | "quote" | "launchedAt"> & { goal: bigint };
const details = new Map<Address, Fixed>();
const BATCH = 16_384;

async function readDetails(list: Address[]) {
  const missing = list.filter((a) => !details.has(a));
  if (!missing.length) return;
  const PER = 6;
  const r = await client.multicall({
    contracts: missing.flatMap((address) => {
      const c = { address: fixed.get(address.toLowerCase())!.curve, abi: curveAbi } as const;
      return [
        { address, abi: erc20, functionName: "name" },
        { address, abi: erc20, functionName: "symbol" },
        { address, abi: infoAbi, functionName: "getTokenInfo" },
        { ...c, functionName: "graduationThreshold" },
        { ...c, functionName: "pairToken" },
        { ...c, functionName: "launchedAt" },
      ];
    }),
    batchSize: BATCH,
  });
  missing.forEach((address, i) => {
    const [name, symbol, info, goal, quote, at] = r.slice(i * PER, i * PER + PER).map((x) => (x.status === "success" ? x.result : undefined));
    // A failed read is retried on the next refresh
    if (name === undefined || symbol === undefined || goal === undefined || !quote) return;
    const meta = info as readonly [Address, string, string, Record<string, string>] | undefined;
    details.set(address, {
      name: String(name).slice(0, 64),
      symbol: String(symbol).slice(0, 16),
      logo: webUrl(meta?.[1]),
      description: meta?.[2]?.slice(0, 280),
      creator: meta?.[0],
      // Creator-supplied text: only plain https links are ever turned into links
      links: Object.entries(meta?.[3] ?? {}).filter((e): e is [string, string] => /^https:\/\/[^\s"<>]+$/.test(e[1])),
      quote: quote as Address,
      goal: goal as bigint,
      launchedAt: Number(at ?? 0n),
    });
  });

  const unknown = [...new Set([...details.values()].map((d) => d.quote))].filter((q) => !quotes.has(q));
  if (!unknown.length) return;
  const q = await client.multicall({
    contracts: unknown.flatMap((address) => [
      { address, abi: erc20, functionName: "symbol" },
      { address, abi: erc20, functionName: "decimals" },
    ]),
  });
  unknown.forEach((a, i) => {
    const [symbol, decimals] = [q[i * 2], q[i * 2 + 1]];
    if (symbol.status === "success" && decimals.status === "success")
      quotes.set(a, { symbol: String(symbol.result), decimals: Number(decimals.result) });
  });
}

/** Verifies each address against the factories and reads its curve. Unverified ones are dropped. */
export async function readTokens(addresses: Address[]): Promise<Token[]> {
  // One spelling per address, whatever case it arrived in
  const all = addresses.map((a) => getAddress(a.toLowerCase()));
  await identify(all);
  const verified = all.filter((a) => fixed.has(a.toLowerCase()));
  await readDetails(verified);
  const list = verified.filter((a) => details.has(a) && quotes.has(details.get(a)!.quote));
  if (!list.length) return [];

  const PER = 3;
  const r = await client.multicall({
    contracts: list.flatMap((address) => {
      const c = { address: fixed.get(address.toLowerCase())!.curve, abi: curveAbi } as const;
      return [
        { ...c, functionName: "realQuoteReserve" },
        { ...c, functionName: "graduated" },
        { ...c, functionName: "getReserves" },
      ];
    }),
    batchSize: BATCH,
  });

  const tokens = list.flatMap((address, i): Token[] => {
    const [a, b, c] = r.slice(i * PER, i * PER + PER);
    // Never show a failed read as zero
    if (a.status !== "success" || b.status !== "success") return [];
    const { goal, ...d } = details.get(address)!;
    const q = quotes.get(d.quote)!;
    const reserves = c.status === "success" ? (c.result as readonly [bigint, bigint]) : undefined;
    const graduated = b.result as boolean;
    const goalN = Number(formatUnits(goal, q.decimals));
    const raised = Number(formatUnits(a.result as bigint, q.decimals));
    return [
      {
        address,
        ...fixed.get(address.toLowerCase())!,
        ...d,
        quoteSymbol: q.symbol,
        quoteDecimals: q.decimals,
        raised,
        goal: goalN,
        progress: graduated ? 1 : goalN ? Math.min(1, raised / goalN) : 0,
        graduated,
        spot: reserves && reserves[1] > 0n ? Number(formatUnits(reserves[0], q.decimals)) / Number(formatUnits(reserves[1], 18)) : 0,
      },
    ];
  });
  return addPools(tokens);
}

/* ---------- Recent chain events ---------- */

/** Public nodes only keep a short log history: about an hour on BNB Chain. */
const WINDOW = 9000n;
const CHUNK = 4500n;

const launched = [
  parseAbiItem(
    "event TokenLaunched(address indexed token, address indexed curve, address indexed deployer, address pairToken, uint256 launchConfigId, uint256 graduationThreshold)",
  ),
];
/* Only the indexed topics are needed, so the data part is left undeclared */
const CONFIGURABLE_TOPIC = "0x014cc3bf7a4889002887a49924cba2d7d6bb6a6d104e512ceb791fd45339ab28";

async function chunks<T>(from: bigint, to: bigint, read: (a: bigint, b: bigint) => Promise<T[]>) {
  const out: T[] = [];
  for (let a = from; a <= to; a += CHUNK) out.push(...(await read(a, a + CHUNK - 1n > to ? to : a + CHUNK - 1n)));
  return out;
}

let scanned = 0n;

/** Token addresses launched since the last call (or in the last hour or so on the first). */
export async function recentLaunches(): Promise<Address[]> {
  const head = await client.getBlockNumber();
  const from = scanned && scanned > head - WINDOW ? scanned + 1n : head - WINDOW;
  if (from > head) return [];
  const [foundation, configurable] = await Promise.all([
    chunks(from, head, (fromBlock, toBlock) =>
      client.getLogs({ address: FOUNDATION.map((f) => f.address), event: launched[0], fromBlock, toBlock }),
    ),
    chunks(from, head, async (a, b) =>
      (await client.request({
        method: "eth_getLogs",
        params: [{ address: CONFIGURABLE, topics: [CONFIGURABLE_TOPIC], fromBlock: `0x${a.toString(16)}`, toBlock: `0x${b.toString(16)}` }],
      })) as { topics: string[] }[],
    ),
  ]);
  scanned = head;
  return [...foundation.map((l) => l.args.token!), ...configurable.map((l) => `0x${l.topics[1].slice(-40)}` as Address)];
}

export type Trade = { id: string; hash: string; who: Address; time: number; price: number; volume: number; tokens: number; buy: boolean };

/** The chart and the live trade feed ask for the same events, so answers are shared briefly. */
const tradeCache = new Map<string, { at: number; value: Promise<Trade[]> }>();

const buy = parseAbiItem(
  "event CurveBuy(address indexed buyer, address indexed recipient, uint256 quoteIn, uint256 tokensOut, uint256 fee, uint256 tax)",
);
const sell = parseAbiItem(
  "event CurveSell(address indexed seller, address indexed recipient, uint256 tokensIn, uint256 quoteOut, uint256 fee, uint256 tax)",
);

/** Trades on a bonding curve over the recent log window, oldest first. */
export function curveTrades(t: Token): Promise<Trade[]> {
  const hit = tradeCache.get(t.curve);
  if (hit && Date.now() - hit.at < 6_000) return hit.value;
  const value = readTrades(t);
  tradeCache.set(t.curve, { at: Date.now(), value });
  value.catch(() => tradeCache.delete(t.curve));
  return value;
}

async function readTrades(t: Token): Promise<Trade[]> {
  const head = await client.getBlock();
  const from = head.number - WINDOW;
  const [logs, first] = await Promise.all([
    chunks(from, head.number, (fromBlock, toBlock) => client.getLogs({ address: t.curve, events: [buy, sell], fromBlock, toBlock })),
    client.getBlock({ blockNumber: from }),
  ]);
  // Block times are steady enough to interpolate, which saves a request per trade
  const perBlock = Number(head.timestamp - first.timestamp) / Number(WINDOW);
  const q = (v: bigint) => Number(formatUnits(v, t.quoteDecimals));
  return logs
    .map((l) => {
      const a = l.args as { recipient: Address; seller?: Address; quoteIn?: bigint; tokensOut?: bigint; tokensIn?: bigint; quoteOut?: bigint; fee: bigint; tax: bigint };
      const isBuy = l.eventName === "CurveBuy";
      const volume = q(isBuy ? a.quoteIn! - a.fee - a.tax : a.quoteOut! + a.fee + a.tax);
      const tokens = Number(formatUnits(isBuy ? a.tokensOut! : a.tokensIn!, 18));
      return {
        id: `${l.transactionHash}:${l.logIndex}`,
        hash: l.transactionHash!,
        who: isBuy ? a.recipient : a.seller!,
        tokens,
        time: Number(head.timestamp) - Number(head.number - l.blockNumber!) * perBlock,
        price: tokens ? volume / tokens : 0,
        volume,
        buy: isBuy,
      };
    })
    .filter((x) => x.price > 0)
    .sort((a, b) => a.time - b.time);
}
