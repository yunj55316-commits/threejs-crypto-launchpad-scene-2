/*
 * Watches the launchpads for new tokens. BNB Chain launches are read straight from the Genius.fun
 * factory contracts' events. Solana DBC launches come from Jupiter's public data feed, because
 * the DBC program is too busy to scan over a public RPC.
 */
import { desc, eq } from "drizzle-orm";
import { createPublicClient, http, parseAbiItem, type Address } from "viem";
import { bsc } from "viem/chains";
import { launches as table } from "@/db/schema";
import { factoryAbi } from "@/launch/abi";
import { erc20, FACTORY } from "@/launch/chain";
import type { NetworkId } from "@/networks";
import type { TokenLaunch } from "../launchTypes";

const FOUNDATION_FACTORY: Address = "0x37eE8AeE29C5efd3C1A7edA6dF3F510779928a37";
/** Public nodes only serve recent logs. */
const WINDOW = 9_000n;

export const bscClient = createPublicClient({
  chain: bsc,
  transport: http(process.env.BSC_RPC_URL || "https://bsc-rpc.publicnode.com", { timeout: 15_000 }),
});

export async function recentWindow() {
  const latest = await bscClient.getBlock();
  // The public node is load balanced: stay a few blocks back so every server behind it has them
  const toBlock = latest.number - 5n;
  const fromBlock = toBlock - WINDOW;
  const first = await bscClient.getBlock({ blockNumber: fromBlock });
  const perBlock = Number(latest.timestamp - first.timestamp) / Number(latest.number - fromBlock);
  return {
    fromBlock,
    toBlock,
    timeOf: (block: bigint) => Math.round((Number(latest.timestamp) - Number(latest.number - block) * perBlock) * 1000),
  };
}

const tokenLaunched = parseAbiItem(
  "event TokenLaunched(address indexed token, address indexed curve, address indexed deployer, address pairToken, uint256 launchConfigId, uint256 graduationThreshold)",
);
const configurable = factoryAbi.find((x) => x.type === "event" && x.name === "ConfigurableLaunchCreated") as Extract<
  (typeof factoryAbi)[number],
  { type: "event"; name: "ConfigurableLaunchCreated" }
>;

async function fetchBnb(): Promise<TokenLaunch[]> {
  const { fromBlock, toBlock, timeOf } = await recentWindow();
  const [a, b] = await Promise.all([
    bscClient.getLogs({ address: FACTORY, event: configurable, fromBlock, toBlock }),
    bscClient.getLogs({ address: FOUNDATION_FACTORY, event: tokenLaunched, fromBlock, toBlock }),
  ]);
  const found = [
    ...a.map((l) => ({ token: l.args.token!, curve: l.args.curve!, creator: l.args.creator!, block: l.blockNumber, tx: l.transactionHash })),
    ...b.map((l) => ({ token: l.args.token!, curve: l.args.curve!, creator: l.args.deployer!, block: l.blockNumber, tx: l.transactionHash })),
  ]
    .sort((x, y) => Number(y.block - x.block))
    .slice(0, 40);
  if (!found.length) return [];

  const meta = await bscClient.multicall({
    contracts: found.flatMap((f) => [
      { address: f.token, abi: erc20, functionName: "name" as const },
      { address: f.token, abi: erc20, functionName: "symbol" as const },
    ]),
  });
  return found.map((f, i) => ({
    network: "bnb" as const,
    address: f.token,
    name: String(meta[i * 2].result ?? "Unnamed").slice(0, 64),
    symbol: String(meta[i * 2 + 1].result ?? "?").slice(0, 16),
    creator: f.creator,
    pool: f.curve,
    tx: f.tx,
    icon: "",
    config: "",
    createdAt: timeOf(f.block),
  }));
}

type JupToken = {
  id: string;
  name?: string;
  symbol?: string;
  icon?: string;
  dev?: string;
  partnerConfig?: string;
  mcap?: number;
  launchpad?: string;
  bondingCurve?: number;
  createdAt?: string;
  firstPool?: { createdAt?: string };
};

const fromJup = (t: JupToken, progress?: number, createdAt?: string): TokenLaunch => ({
  network: "solana",
  address: t.id,
  name: (t.name ?? "Unnamed").slice(0, 64),
  symbol: (t.symbol ?? "?").slice(0, 16),
  creator: t.dev ?? "",
  pool: "",
  tx: "",
  icon: t.icon?.startsWith("https://") ? t.icon : "",
  config: t.partnerConfig ?? "",
  createdAt: Date.parse(createdAt ?? t.firstPool?.createdAt ?? t.createdAt ?? "") || Date.now(),
  progress: progress ?? t.bondingCurve,
  mcap: t.mcap,
});

async function fetchSolana(): Promise<TokenLaunch[]> {
  const opts = () => ({ signal: AbortSignal.timeout(12_000), cache: "no-store" as const });
  try {
    const res = await fetch("https://datapi.jup.ag/v1/pools/gems", {
      ...opts(),
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ recent: { launchpads: ["met-dbc"] } }),
    });
    const data = (await res.json()) as { recent?: { pools?: { baseAsset: JupToken; bondingCurve?: number; createdAt?: string }[] } };
    const pools = data.recent?.pools;
    if (res.ok && pools?.length) return pools.slice(0, 40).map((p) => fromJup(p.baseAsset, p.bondingCurve, p.createdAt));
  } catch {
    /* fall through to the documented endpoint */
  }
  const res = await fetch("https://lite-api.jup.ag/tokens/v2/recent", opts());
  if (!res.ok) throw new Error(`Solana feed answered ${res.status}`);
  return ((await res.json()) as JupToken[]).filter((t) => t.launchpad === "met-dbc").map((t) => fromJup(t));
}

const database = async () => (process.env.DATABASE_URL ? (await import("@/db")).db : null);

async function remember(network: NetworkId, fresh: TokenLaunch[]): Promise<TokenLaunch[]> {
  try {
    const db = await database();
    if (!db) return fresh;
    if (fresh.length)
      await db
        .insert(table)
        .values(fresh.map(({ progress: _p, mcap: _m, createdAt, ...rest }) => ({ ...rest, createdAt: new Date(createdAt) })))
        .onConflictDoNothing();
    const rows = await db.select().from(table).where(eq(table.network, network)).orderBy(desc(table.createdAt)).limit(60);
    const live = new Map(fresh.map((f) => [f.address, f]));
    return rows.map((r) => live.get(r.address) ?? { ...r, network, createdAt: r.createdAt.getTime() });
  } catch (e) {
    console.warn("launch history unavailable", (e as Error).message);
    return fresh;
  }
}

export type Feed = { items: TokenLaunch[]; updatedAt: number; stale: boolean };

const cache: Partial<Record<NetworkId, Feed>> = {};
const running: Partial<Record<NetworkId, Promise<Feed>>> = {};

/** Newest launches, fetched at most once every 15 seconds however many visitors ask. */
export function getLaunches(network: NetworkId): Promise<Feed> {
  const last = cache[network];
  if (last && Date.now() - last.updatedAt < 15_000) return Promise.resolve(last);
  return (running[network] ??= (async () => {
    try {
      const items = await remember(network, network === "bnb" ? await fetchBnb() : await fetchSolana());
      return (cache[network] = { items, updatedAt: Date.now(), stale: false });
    } catch (e) {
      console.warn(`${network} launch feed failed`, (e as Error).message);
      const items = last?.items ?? (await remember(network, []));
      return { items, updatedAt: last?.updatedAt ?? Date.now(), stale: true };
    } finally {
      delete running[network];
    }
  })());
}
