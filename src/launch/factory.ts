/*
 * Real token launches on BNB Chain through the factory contract in ./chain.
 * The user's own wallet signs; this app never holds keys or funds and takes no fee of its own.
 */
import { isTelegramLink } from "../config";
import {
  BaseError,
  createWalletClient,
  custom,
  formatEther,
  formatUnits,
  getAddress,
  parseAbi,
  parseEther,
  parseEventLogs,
  toHex,
  type Address,
  type EIP1193Provider,
  type Hash,
} from "viem";
import { bsc } from "viem/chains";
import { client, erc20, FACTORY } from "./chain";
import { findWarnings } from "./impersonation";
import { factoryAbi } from "./abi";

const ZERO: Address = "0x0000000000000000000000000000000000000000";
/** Refuse to sign if the factory ever asks for much more than the published 0.002 BNB. */
const MAX_LAUNCH_FEE = parseEther("0.01");

/** Launch economics for BNB-quoted tokens. */
export const ECONOMICS = { supply: 1_000_000_000, onCurve: 714_285_714, inPool: 285_714_286, goal: 15, phantom: 6 };

export type LaunchOptions = {
  /** Creator fee on buys and sells, in basis points. The factory adds its own 0.5% on top. */
  feeBps: number;
  logo: string;
  description: string;
  telegram: string;
  /** Optional BNB (in wei) to buy your own token with, in the same transaction as the launch. */
  firstBuy?: bigint;
};

/** Genius.fun's launch-and-buy router, from the same manifest as the factory. */
export const ROUTER: Address = "0x070E71483E07B219b0509193A885E514fE4AA33e";
export const MAX_FIRST_BUY = parseEther("5");

const launchParams = factoryAbi.find((x) => x.type === "function" && x.name === "launchConfigurable")! as Extract<
  (typeof factoryAbi)[number],
  { type: "function"; name: "launchConfigurable" }
>;
const routerAbi = [
  {
    type: "function",
    name: "launchConfigurableAndBuy",
    stateMutability: "payable",
    inputs: [
      launchParams.inputs[0],
      { name: "expectedCommitment", type: "bytes32" },
      { name: "quoteIn", type: "uint256" },
      { name: "minTokenOut", type: "uint256" },
      { name: "deadline", type: "uint256" },
    ],
    outputs: [{ name: "token", type: "address" }],
  },
] as const;

/** Tokens a first buy gets from a new BNB curve: 0.5% platform fee plus the creator fee, no launch-window fee. */
export function firstBuyTokens(amount: bigint, feeBps: number) {
  const net = (amount * BigInt(10_000 - 50 - feeBps)) / 10_000n;
  return (net * BigInt(ECONOMICS.supply) * 10n ** 18n) / (parseEther(String(ECONOMICS.phantom)) + net);
}

export type LaunchRecord = { address: Address; name: string; ticker: string; hash?: Hash };

function params(account: Address, name: string, symbol: string, o: LaunchOptions) {
  return {
    name,
    symbol,
    logo: o.logo,
    description: o.description,
    socials: { twitter: "", telegram: o.telegram, discord: "", website: "", farcaster: "" },
    salt: toHex(crypto.getRandomValues(new Uint8Array(32))),
    launchConfigId: 0n,
    pairToken: ZERO,
    initialBuyRecipient: account,
    policy: {
      buyBps: o.feeBps,
      sellBps: o.feeBps,
      allocation: { recipient: 10_000, burn: 0, rewards: 0, liquidity: 0 },
      recipients: [{ account, weightBps: 10_000 }],
      reward: { mode: 0, asset: ZERO, minimumHolding: 0n },
      feeDuration: 0,
      lpFeePpm: 0,
      integrator: ZERO,
      revenueTemplate: { factory: ZERO, initData: "0x" as const, builderBps: 0, builder: ZERO },
      snipeTaxExemptions: [] as Address[],
    },
  };
}

const bytes = (s: string) => new TextEncoder().encode(s).length;

/** Checks everything and simulates the exact transaction. Nothing is signed or spent here. */
export async function prepareLaunch(account: Address, name: string, symbol: string, o: LaunchOptions) {
  name = name.trim();
  if (!name || !symbol) throw new Error("Give your token a name and a symbol first.");
  if (bytes(name) > 64) throw new Error("That name is too long.");
  if (o.logo && (!/^https:\/\//.test(o.logo) || bytes(o.logo) > 512)) throw new Error("The logo must be an https:// link.");
  if (o.telegram && (!isTelegramLink(o.telegram) || bytes(o.telegram) > 256)) throw new Error("The Telegram link must look like https://t.me/yourgroup.");
  if (bytes(o.description) > 2048) throw new Error("The description is too long.");

  if (findWarnings(name, symbol).length) throw new Error("That name or symbol imitates a well-known coin. Pick an original one.");

  const firstBuy = o.firstBuy ?? 0n;
  if (firstBuy < 0n || firstBuy > MAX_FIRST_BUY) throw new Error(`The first buy can be at most ${formatEther(MAX_FIRST_BUY)} BNB.`);

  const read = { address: FACTORY, abi: factoryAbi } as const;
  const [enabled, fee, balance] = await Promise.all([
    client.readContract({ ...read, functionName: "launchEnabled" }),
    client.readContract({ ...read, functionName: "launchFee" }),
    client.getBalance({ address: account }),
  ]);
  if (!enabled) throw new Error("Launches are switched off right now.");
  if (fee > MAX_LAUNCH_FEE) throw new Error(`The launch fee is unexpectedly high (${formatEther(fee)} BNB). Not signing.`);
  const value = fee + firstBuy;
  if (balance <= value) throw new Error(`You need more than ${formatEther(value)} BNB plus gas. This wallet has ${formatEther(balance)} BNB.`);

  const p = params(account, name, symbol, o);
  const [token, , commitment] = await client.readContract({ ...read, functionName: "previewConfigurableLaunch", args: [p, account] });
  // The first buy refuses to fill more than 3% below the opening-price maths
  const call = firstBuy
    ? ({
        address: ROUTER,
        abi: routerAbi,
        functionName: "launchConfigurableAndBuy",
        args: [p, commitment, firstBuy, (firstBuyTokens(firstBuy, o.feeBps) * 97n) / 100n, BigInt(Math.floor(Date.now() / 1000) + 900)],
        value,
        account,
      } as const)
    : ({ ...read, functionName: "launchConfigurable", args: [p, commitment], value, account } as const);
  await client.simulateContract(call as never);
  const [estimate, gasPrice] = await Promise.all([client.estimateContractGas(call as never), client.getGasPrice()]);
  const gas = (estimate * 12n) / 10n;
  if (balance < value + gas * gasPrice) throw new Error("Not enough BNB to cover the launch fee, first buy and gas.");

  return {
    call: { ...call, gas },
    token,
    name: p.name,
    symbol: p.symbol,
    fee: formatEther(fee),
    gasCost: Number(formatEther(estimate * gasPrice)).toFixed(5),
  };
}

export type Prepared = Awaited<ReturnType<typeof prepareLaunch>>;

/** Asks the wallet to sign. This is the step that spends real BNB. */
export async function sendLaunch(provider: EIP1193Provider, prepared: Prepared): Promise<Hash> {
  const wallet = createWalletClient({ chain: bsc, transport: custom(provider), account: prepared.call.account });
  if ((await wallet.getChainId()) !== bsc.id) await wallet.switchChain({ id: bsc.id });
  const [active] = await wallet.getAddresses();
  if (active && getAddress(active) !== getAddress(prepared.call.account))
    throw new Error("Your wallet switched accounts. Review the launch again.");
  await client.simulateContract(prepared.call as never);
  return wallet.writeContract(prepared.call as never);
}

/** Waits for the chain, then reads the new token from the factory's own event. */
export async function confirmLaunch(hash: Hash): Promise<Address> {
  const receipt = await client.waitForTransactionReceipt({ hash, timeout: 180_000 });
  if (receipt.status !== "success") throw new LaunchFailed("The transaction reverted. No token was created.");
  const [created] = parseEventLogs({
    abi: factoryAbi,
    eventName: "ConfigurableLaunchCreated",
    logs: receipt.logs.filter((l) => l.address.toLowerCase() === FACTORY.toLowerCase()),
  });
  if (!created) throw new LaunchFailed("That transaction did not create a token. It may have been cancelled in your wallet.");
  return created.args.token;
}

/** A final answer from the chain, as opposed to "we could not check yet". */
export class LaunchFailed extends Error {}

export function readableError(e: unknown): string {
  if (e instanceof BaseError) {
    if (/rejected|denied/i.test(e.shortMessage)) return "You cancelled it in your wallet. Nothing was spent.";
    return e.shortMessage;
  }
  return (e as Error)?.message || "Something went wrong.";
}

const stored = <T>(key: string) => ({
  get(): T | null {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
    } catch {
      return null;
    }
  },
  set(value: T | null) {
    try {
      if (value) localStorage.setItem(key, JSON.stringify(value));
      else localStorage.removeItem(key);
    } catch {
      /* storage blocked: the app still works for this visit */
    }
  },
});

/** A signed but unconfirmed launch survives a reload, so nobody pays twice by accident. */
export const pendingLaunch = stored<{ hash: Hash; name: string; ticker: string }>("cj-pending-launch");
export const aliveToken = stored<LaunchRecord>("cj-alive-token");

/* ---------- Live data: what keeps a token "alive" ---------- */

const curveOf = parseAbi([
  "function realQuoteReserve() view returns (uint256)",
  "function graduationThreshold() view returns (uint256)",
  "function graduated() view returns (bool)",
  "function pairToken() view returns (address)",
  "function launchSupply() view returns (uint256)",
  "function sellableTokens() view returns (uint256)",
]);

export type Live = {
  raised: number;
  goal: number;
  quote: string;
  progress: number;
  graduated: boolean;
  supply: number;
  left: number;
};

export async function readLive(curve: Address): Promise<Live> {
  const read = <F extends (typeof curveOf)[number]["name"]>(functionName: F) =>
    client.readContract({ address: curve, abi: curveOf, functionName });
  const [raised, goal, graduated, pair, supply, left] = await Promise.all([
    read("realQuoteReserve") as Promise<bigint>,
    read("graduationThreshold") as Promise<bigint>,
    read("graduated") as Promise<boolean>,
    read("pairToken") as Promise<Address>,
    read("launchSupply") as Promise<bigint>,
    read("sellableTokens") as Promise<bigint>,
  ]);
  const [decimals, quote] =
    pair === ZERO
      ? [18, "BNB"]
      : await Promise.all([
          client.readContract({ address: pair, abi: erc20, functionName: "decimals" }),
          client.readContract({ address: pair, abi: erc20, functionName: "symbol" }),
        ]);
  return {
    raised: Number(formatUnits(raised, decimals)),
    goal: Number(formatUnits(goal, decimals)),
    quote,
    // Reserves leave the curve when it graduates, so report it as complete
    progress: graduated ? 1 : goal ? Math.min(1, Number((raised * 10_000n) / goal) / 10_000) : 0,
    graduated,
    supply: Number(formatUnits(supply, 18)),
    left: graduated ? 0 : Number(formatUnits(left, 18)),
  };
}

export function moodOf(live: Live | null) {
  if (!live) return "Dreaming";
  if (live.graduated) return "Graduated legend";
  if (live.progress > 0.6) return "Moon-drunk";
  if (live.progress > 0.2) return "Pumped";
  if (live.progress > 0.02) return "Awake";
  return "Newborn";
}
