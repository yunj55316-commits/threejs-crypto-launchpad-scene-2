/* Read-only access to BNB Chain. */
import { createPublicClient, fallback, http, parseAbi, type Address } from "viem";
import { bsc } from "viem/chains";

export const client = createPublicClient({
  chain: bsc,
  transport: fallback([http("https://bsc-rpc.publicnode.com"), http("https://bsc-dataseed.binance.org")]),
});

export const erc20 = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
]);

/** The launch factory this app sends transactions to. */
export const FACTORY: Address = "0x52609D5dc0f34B4D077dc6F568B17BEb0878AB67";

const modules = parseAbi([
  "struct Modules { address token; address curve; address processor; address dividendVault; address liquidityVault; }",
  "function modulesOf(address) view returns (Modules)",
]);

/** The bonding curve of a token made by the factory. */
export async function findCurve(token: Address): Promise<Address | undefined> {
  const m = await client.readContract({ address: FACTORY, abi: modules, functionName: "modulesOf", args: [token] });
  return m.token.toLowerCase() === token.toLowerCase() ? m.curve : undefined;
}
