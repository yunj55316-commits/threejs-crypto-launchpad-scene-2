/*
 * Buying and selling on a Genius.fun bonding curve (https://genius.fun/docs/integrate).
 * The curve address always comes from a factory record (market/chain.ts), never from user
 * input. Every trade is simulated first, carries a price bound, and is signed by the
 * visitor's own wallet. Approvals are for the exact amount of the trade.
 */
import {
  createWalletClient,
  custom,
  getAddress,
  parseAbi,
  parseEventLogs,
  type Address,
  type EIP1193Provider,
  type Hash,
} from "viem";
import { bsc } from "viem/chains";
import { client, erc20 } from "../launch/chain";
import { ZERO, type Token } from "../market/chain";

export const curveAbi = parseAbi([
  "function buy(uint256 quoteIn, uint256 minTokensOut, address recipient) payable returns (uint256)",
  "function sell(uint256 tokensIn, uint256 minQuoteOut, address recipient) returns (uint256)",
  "function getReserves() view returns (uint256, uint256)",
  "function feeBps() view returns (uint256)",
  "function creatorRate(bool buy_) view returns (uint16)",
  "function creatorTaxBps() view returns (uint256)",
  "function currentSnipeTaxBps(address recipient) view returns (uint256)",
  "function sellableTokens() view returns (uint256)",
  "function graduated() view returns (bool)",
  "function readyToGraduate() view returns (bool)",
  "event CurveBuy(address indexed buyer, address indexed recipient, uint256 quoteIn, uint256 tokensOut, uint256 fee, uint256 tax)",
  "event CurveSell(address indexed seller, address indexed recipient, uint256 tokensIn, uint256 quoteOut, uint256 fee, uint256 tax)",
  "error SlippageExceeded(uint256 expected, uint256 actual)",
  "error CurveGraduated()",
  "error AlreadyGraduated()",
  "error InternalPriceImpactExceeded()",
  "error ZeroAmount()",
  "error InsufficientOutputAmount()",
  "error InsufficientLiquidity()",
]);

const tokenAbi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
]);

const BPS = 10_000n;
/** Stands in for the buyer when nobody is connected, so quotes include the launch-window fee. */
const ANYONE: Address = "0x000000000000000000000000000000000000dEaD";

export type CurveState = {
  quoteReserve: bigint;
  tokenReserve: bigint;
  sellable: bigint;
  /** Platform fee plus the creator's, for each direction */
  buyFee: bigint;
  buyTax: bigint;
  sellFee: bigint;
  sellTax: bigint;
  snipe: bigint;
  /** False once the curve is complete: trading moves to PancakeSwap */
  open: boolean;
};

export async function readCurve(token: Token, account?: Address): Promise<CurveState> {
  const c = { address: token.curve, abi: curveAbi } as const;
  const configurable = token.gen === "5.2";
  const r = await client.multicall({
    allowFailure: false,
    contracts: [
      { ...c, functionName: "getReserves" },
      { ...c, functionName: "sellableTokens" },
      { ...c, functionName: "feeBps" },
      { ...c, functionName: "currentSnipeTaxBps", args: [account ?? ANYONE] },
      { ...c, functionName: "graduated" },
      { ...c, functionName: "readyToGraduate" },
    ],
  });
  // Foundation curves have one creator tax; Configurable curves set it per direction
  const [buyTax, sellTax] = configurable
    ? (
        await client.multicall({
          allowFailure: false,
          contracts: [
            { ...c, functionName: "creatorRate", args: [true] },
            { ...c, functionName: "creatorRate", args: [false] },
          ],
        })
      ).map(BigInt)
    : await client.readContract({ ...c, functionName: "creatorTaxBps" }).then((t) => [t, t]);
  const [reserves, sellable, fee, snipe, graduated, ready] = r;
  return {
    quoteReserve: reserves[0],
    tokenReserve: reserves[1],
    sellable,
    buyFee: fee,
    buyTax,
    sellFee: fee,
    sellTax,
    snipe,
    open: !graduated && !ready,
  };
}

export type Quote = { out: bigint; spent: bigint; fees: bigint; /** Price moved by this trade, 0 to 1 */ impact: number };

const spotOf = (s: CurveState) => Number(s.quoteReserve) / Number(s.tokenReserve);

export function quoteBuy(s: CurveState, quoteIn: bigint): Quote {
  if (quoteIn <= 0n || !s.tokenReserve) return { out: 0n, spent: 0n, fees: 0n, impact: 0 };
  // The launch-window fee is capped so a buyer always keeps at least 1% of the spend
  const cap = BPS - s.buyFee - s.buyTax - 100n;
  const snipe = s.snipe > cap ? cap : s.snipe;
  let spent = quoteIn;
  let fees = (spent * s.buyFee) / BPS + (spent * s.buyTax) / BPS + (spent * snipe) / BPS;
  let net = spent - fees;
  let out = (net * s.tokenReserve) / (s.quoteReserve + net);
  // The last buy of a curve fills partially and refunds the rest
  if (out > s.sellable) {
    out = s.sellable;
    net = (out * s.quoteReserve) / (s.tokenReserve - out) + 1n;
    const keep = BPS - s.buyFee - s.buyTax - snipe;
    const full = (net * BPS + keep - 1n) / keep;
    spent = full < quoteIn ? full : quoteIn;
    fees = spent - net;
  }
  const paid = Number(spent - fees) / Number(out || 1n);
  return { out, spent, fees, impact: out ? Math.max(0, paid / spotOf(s) - 1) : 0 };
}

export function quoteSell(s: CurveState, tokensIn: bigint): Quote {
  if (tokensIn <= 0n || !s.tokenReserve) return { out: 0n, spent: 0n, fees: 0n, impact: 0 };
  const gross = (tokensIn * s.quoteReserve) / (s.tokenReserve + tokensIn);
  const fees = (gross * s.sellFee) / BPS + (gross * s.sellTax) / BPS;
  const impact = Math.max(0, 1 - Number(gross) / Number(tokensIn) / spotOf(s));
  return { out: gross - fees, spent: tokensIn, fees, impact };
}

/** The least the trade may return. Buys are bounded by price, so a partial last fill still succeeds. */
export function minimumOut(side: "buy" | "sell", amount: bigint, q: Quote, slippageBps: number) {
  const out = side === "buy" && q.spent ? (amount * q.out) / q.spent : q.out;
  const min = (out * (BPS - BigInt(slippageBps))) / BPS;
  return min > 0n ? min : 1n;
}

export type Balances = { bnb: bigint; quote: bigint; tokens: bigint };

export async function readBalances(token: Token, account: Address): Promise<Balances> {
  const native = token.quote === ZERO;
  const [bnb, tokens, quote] = await Promise.all([
    client.getBalance({ address: account }),
    client.readContract({ address: token.address, abi: erc20, functionName: "balanceOf", args: [account] }),
    native ? Promise.resolve(0n) : client.readContract({ address: token.quote, abi: erc20, functionName: "balanceOf", args: [account] }),
  ]);
  return { bnb, tokens, quote: native ? bnb : quote };
}

export async function walletFor(provider: EIP1193Provider, account: Address) {
  const wallet = createWalletClient({ chain: bsc, transport: custom(provider), account });
  if ((await wallet.getChainId()) !== bsc.id) await wallet.switchChain({ id: bsc.id });
  const [active] = await wallet.getAddresses();
  if (active && getAddress(active) !== getAddress(account)) throw new Error("Your wallet switched accounts. Try again.");
  return wallet;
}

/** A transaction was broadcast but we could not see it confirm. It must not be sent twice blindly. */
export class Unconfirmed extends Error {
  constructor(public hash: Hash) {
    super("Sent, but not confirmed yet. Check BscScan before trying again.");
  }
}

async function confirm(hash: Hash) {
  try {
    return await client.waitForTransactionReceipt({ hash, timeout: 120_000 });
  } catch {
    throw new Unconfirmed(hash);
  }
}

export type TradeRequest = {
  provider: EIP1193Provider;
  account: Address;
  token: Token;
  side: "buy" | "sell";
  /** Quote wei when buying, token wei when selling */
  amount: bigint;
  minOut: bigint;
  onStep: (text: string) => void;
};

export async function executeTrade({ provider, account, token, side, amount, minOut, onStep }: TradeRequest): Promise<Hash> {
  const wallet = await walletFor(provider, account);
  const native = token.quote === ZERO;
  const spendToken = side === "sell" ? token.address : native ? null : token.quote;

  if (spendToken) {
    const allowed = await client.readContract({ address: spendToken, abi: tokenAbi, functionName: "allowance", args: [account, token.curve] });
    if (allowed < amount) {
      onStep("Step 1 of 2: approve this exact amount in your wallet…");
      const { request } = await client.simulateContract({
        address: spendToken,
        abi: tokenAbi,
        functionName: "approve",
        args: [token.curve, amount],
        account,
      });
      const hash = await wallet.writeContract({ ...request, account: wallet.account, chain: bsc });
      onStep("Waiting for the approval to confirm…");
      if ((await confirm(hash)).status !== "success") throw new Error("The approval failed.");
    }
  }

  onStep("Simulating the trade…");
  const call = {
    address: token.curve,
    abi: curveAbi,
    functionName: side,
    args: [amount, minOut, account],
    value: side === "buy" && native ? amount : undefined,
    account,
  } as const;
  // The two functions differ in payability, which viem's types cannot express for a union
  await client.simulateContract(call as never);
  const estimate = await client.estimateContractGas(call as never);

  onStep("Confirm the trade in your wallet…");
  // A completing buy also graduates the curve, so leave generous headroom
  const hash = await wallet.writeContract({ ...call, gas: (estimate * 13n) / 10n, account: wallet.account, chain: bsc } as never);
  onStep("Waiting for the chain…");
  const receipt = await confirm(hash);
  const traded = parseEventLogs({ abi: curveAbi, eventName: side === "buy" ? "CurveBuy" : "CurveSell", logs: receipt.logs });
  if (receipt.status !== "success" || !traded.some((l) => l.address.toLowerCase() === token.curve.toLowerCase()))
    throw new Error("The trade did not go through. It may have been cancelled or reverted.");
  return hash;
}
