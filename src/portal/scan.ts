import {
  BaseError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  createPublicClient,
  fallback,
  formatUnits,
  getAddress,
  http,
  isAddress,
  parseAbi,
  type Address,
} from "viem";
import { bsc } from "viem/chains";
import { findWarnings } from "./impersonation";

export const client = createPublicClient({
  chain: bsc,
  transport: fallback([http("https://bsc-rpc.publicnode.com"), http("https://bsc-dataseed.binance.org")]),
});

/* From https://genius.fun/contracts/manifest.json */
const LEGACY_FACTORIES: Address[] = [
  "0x78EAE9537C0ef90DFe9B7ae964682Fe8138afe31",
  "0x37eE8AeE29C5efd3C1A7edA6dF3F510779928a37",
];
const CONFIGURABLE_FACTORY: Address = "0x52609D5dc0f34B4D077dc6F568B17BEb0878AB67";

export const erc20 = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
]);
const legacy = parseAbi([
  "struct Launch { address token; address curve; address deployer; address creatorFeeRecipient; address pairToken; uint256 graduationThreshold; uint24 poolFee; int24 tickSpacing; uint16 creatorTaxBps; bool buybackEnabled; uint8 phase; uint256 sweptQuote; uint256 sweptTokens; uint256 sweptAt; bool exists; }",
  "function getLaunchedToken(address) view returns (Launch)",
]);
const configurable = parseAbi([
  "struct Modules { address token; address curve; address processor; address dividendVault; address liquidityVault; }",
  "function modulesOf(address) view returns (Modules)",
]);
const curveAbi = parseAbi(["function realQuoteReserve() view returns (uint256)"]);

const PHASES = ["On the bonding curve", "Graduating", "Graduated to PancakeSwap", "Rescued (treat as delisted)"];

export type Launchpad = {
  curve: Address;
  deployer?: Address;
  status: string;
  raised?: { amount: string; goal: string; symbol: string; percent: number };
};

export type Scan = {
  address: Address;
  name: string;
  symbol: string;
  supply: string;
  decimals: number;
  genius: Launchpad | null;
  warnings: string[];
};

/** A contract saying "no" is an answer. A network failure is not, so it is rethrown. */
const orNull = <T>(p: Promise<T>) =>
  p.catch((e) => {
    if (e instanceof BaseError && e.walk((x) => x instanceof ContractFunctionRevertedError || x instanceof ContractFunctionZeroDataError))
      return null;
    throw e;
  });

async function findLaunch(token: Address): Promise<Launchpad | null> {
  // Ask each factory directly: a token's own claim about its factory can't be trusted
  for (const factory of LEGACY_FACTORIES) {
    const l = await orNull(client.readContract({ address: factory, abi: legacy, functionName: "getLaunchedToken", args: [token] }));
    if (!l?.exists) continue;
    const found: Launchpad = { curve: l.curve, deployer: l.deployer, status: PHASES[l.phase] ?? "Unknown" };
    if (l.phase === 0) {
      const native = /^0x0{40}$/.test(l.pairToken);
      const [raised, decimals, symbol] = await Promise.all([
        client.readContract({ address: l.curve, abi: curveAbi, functionName: "realQuoteReserve" }),
        native ? 18 : client.readContract({ address: l.pairToken, abi: erc20, functionName: "decimals" }),
        native ? "BNB" : client.readContract({ address: l.pairToken, abi: erc20, functionName: "symbol" }),
      ]);
      found.raised = {
        amount: Number(formatUnits(raised, decimals)).toLocaleString("en-US", { maximumFractionDigits: 4 }),
        goal: Number(formatUnits(l.graduationThreshold, decimals)).toLocaleString("en-US"),
        symbol,
        percent: Number((raised * 10000n) / (l.graduationThreshold || 1n)) / 100,
      };
    }
    return found;
  }
  const m = await orNull(
    client.readContract({ address: CONFIGURABLE_FACTORY, abi: configurable, functionName: "modulesOf", args: [token] }),
  );
  return m && m.token.toLowerCase() === token.toLowerCase() ? { curve: m.curve, status: "Configurable launch" } : null;
}

export async function scanToken(input: string): Promise<Scan> {
  const value = input.trim();
  if (!isAddress(value, { strict: false })) throw new Error("Enter a contract address: 0x followed by 40 characters.");
  const address = getAddress(value.toLowerCase());
  const code = await client.getCode({ address });
  if (!code) throw new Error("There is no contract at this address on BNB Chain.");

  const read = <F extends "name" | "symbol" | "decimals" | "totalSupply">(functionName: F) =>
    orNull(client.readContract({ address, abi: erc20, functionName }));
  const [name, symbol, decimals, supply] = await Promise.all([read("name"), read("symbol"), read("decimals"), read("totalSupply")]);
  if (name === null || symbol === null || decimals === null || supply === null)
    throw new Error("This contract does not look like a token.");

  const n = String(name);
  const s = String(symbol);
  const d = Number(decimals);
  return {
    address,
    name: n,
    symbol: s,
    decimals: d,
    supply: Number(formatUnits(BigInt(supply), d)).toLocaleString("en-US"),
    genius: await findLaunch(address),
    warnings: findWarnings(n, s, address),
  };
}
