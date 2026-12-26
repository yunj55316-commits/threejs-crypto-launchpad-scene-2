/*
 * Real token launches on Solana through Meteora's Dynamic Bonding Curve program.
 * The visitor's own wallet signs; this app never holds keys or funds.
 * Loaded on demand, so visitors who stay on BNB Chain never download it.
 */
import { DynamicBondingCurveClient, deriveDbcPoolAddress } from "@meteora-ag/dynamic-bonding-curve-sdk";
import type { Provider } from "@reown/appkit-adapter-solana/react";
import { Connection, Keypair, PublicKey, Transaction } from "@solana/web3.js";
import BN from "bn.js";
import { DBC_CONFIG, SOLANA_RPC } from "../config";
import { findWarnings } from "../launch/impersonation";
import type { Live } from "../launch/factory";
import { curveConfig, SOL_ECONOMICS } from "./curve";

const WSOL = new PublicKey("So11111111111111111111111111111111111111112");
const LAMPORTS = 1_000_000_000;

const connection = new Connection(SOLANA_RPC, "confirmed");
const client = new DynamicBondingCurveClient(connection, "confirmed");

export type SolanaJob = { signature: string; mint: string; pool: string; config: string; name: string; ticker: string; lastValidBlockHeight: number };

export class SolanaLaunchFailed extends Error {}

export function checkNames(name: string, symbol: string) {
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  if (!name.trim() || !symbol) throw new Error("Give your token a name and a symbol first.");
  if (bytes(name.trim()) > 32) throw new Error("Solana token names are limited to 32 bytes.");
  if (findWarnings(name, symbol).length) throw new Error("That name or symbol imitates a well-known coin. Pick an original one.");
}

/** Wallet signs first, then the fresh keys: wallets flag it less that way. */
async function signAndSend(provider: Provider, tx: Transaction, extra: Keypair[]) {
  const owner = new PublicKey(provider.publicKey!.toString());
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  tx.feePayer = owner;
  tx.recentBlockhash = blockhash;

  // Simulate the exact instructions before asking for a signature
  const sim = await connection.simulateTransaction(tx);
  if (sim.value.err) {
    const logs = sim.value.logs?.join("\n") ?? "";
    if (/insufficient (lamports|funds)/i.test(logs) || /AccountNotFound|InsufficientFunds/.test(JSON.stringify(sim.value.err)))
      throw new Error("Not enough SOL in this wallet for rent and fees.");
    throw new Error("The launch would fail on-chain, so nothing was signed.");
  }

  const signedTx = await provider.signTransaction(tx);
  if (extra.length) signedTx.partialSign(...extra);
  const signature = await connection.sendRawTransaction(signedTx.serialize());
  return { signature, lastValidBlockHeight };
}

/** Polls rather than using websockets, which public RPCs often drop. */
export async function confirm(signature: string, lastValidBlockHeight: number) {
  for (let i = 0; i < 90; i++) {
    const { value } = await connection.getSignatureStatuses([signature], { searchTransactionHistory: true });
    const status = value[0];
    if (status?.err) throw new SolanaLaunchFailed("The transaction failed on-chain. No token was created.");
    if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return;
    if (!status && (await connection.getBlockHeight("confirmed")) > lastValidBlockHeight)
      throw new SolanaLaunchFailed("The transaction expired before it was included. No token was created.");
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("Not confirmed yet. Check Solscan, then check again.");
}

export async function launchOnSolana(
  provider: Provider,
  o: { name: string; symbol: string; uri: string; feeBps: number },
  onSigning: () => void,
): Promise<SolanaJob> {
  checkNames(o.name, o.symbol);
  const owner = new PublicKey(provider.publicKey!.toString());
  const mint = Keypair.generate();
  const pre = { name: o.name.trim(), symbol: o.symbol, uri: o.uri, poolCreator: owner, baseMint: mint.publicKey };

  const needed = DBC_CONFIG ? 0.017 : 0.021;
  const balance = (await connection.getBalance(owner)) / LAMPORTS;
  if (balance < needed) throw new Error(`You need about ${needed} SOL for rent and fees. This wallet has ${balance.toFixed(4)} SOL.`);

  let config: PublicKey;
  let tx: Transaction;
  const extra = [mint];
  if (DBC_CONFIG) {
    config = new PublicKey(DBC_CONFIG);
    tx = await client.creator.createPool({ ...pre, config, payer: owner });
  } else {
    const fresh = Keypair.generate();
    config = fresh.publicKey;
    extra.push(fresh);
    tx = await client.partner.createConfigAndPool({
      ...curveConfig(o.feeBps, 100),
      config,
      feeClaimer: owner,
      leftoverReceiver: owner,
      quoteMint: WSOL,
      payer: owner,
      preCreatePoolParam: pre,
    });
  }

  onSigning();
  const sent = await signAndSend(provider, tx, extra);
  return {
    ...sent,
    mint: mint.publicKey.toBase58(),
    pool: deriveDbcPoolAddress(WSOL, mint.publicKey, config).toBase58(),
    config: config.toBase58(),
    name: pre.name,
    ticker: o.symbol,
  };
}

/** One-time setup for the site owner: a reusable config that routes the partner fee to their wallet. */
export async function createSiteConfig(provider: Provider, feeBps: number) {
  const owner = new PublicKey(provider.publicKey!.toString());
  const config = Keypair.generate();
  const tx = await client.partner.createConfig({
    ...curveConfig(feeBps, 50),
    config: config.publicKey,
    feeClaimer: owner,
    leftoverReceiver: owner,
    quoteMint: WSOL,
    payer: owner,
  });
  const sent = await signAndSend(provider, tx, [config]);
  await confirm(sent.signature, sent.lastValidBlockHeight);
  return config.publicKey.toBase58();
}

export async function readSolanaLive(poolAddress: string): Promise<Live | null> {
  const pool = (await client.state.getPool(poolAddress))?.poolState;
  if (!pool) return null;
  const config = await client.state.getPoolConfig(pool.config);
  if (!config) return null;
  const goal = Number(config.migrationQuoteThreshold.toString()) / LAMPORTS;
  const raised = Number(pool.quoteReserve.toString()) / LAMPORTS;
  const graduated = pool.isMigrated === 1 || raised >= goal;
  return {
    raised,
    goal,
    quote: "SOL",
    progress: graduated ? 1 : Math.min(1, raised / goal),
    graduated,
    supply: SOL_ECONOMICS.supply,
    left: graduated ? 0 : Number(pool.baseReserve.toString()) / 1e6,
  };
}

/** Collects the trading fees owed to this wallet, as creator and, if it owns the config, as partner. */
export async function claimFees(provider: Provider, poolAddress: string) {
  const owner = new PublicKey(provider.publicKey!.toString());
  const pool = (await client.state.getPool(poolAddress))?.poolState;
  if (!pool) throw new Error("That pool was not found.");
  const config = await client.state.getPoolConfig(pool.config);
  const max = new BN("18446744073709551615");
  const txs: Transaction[] = [];
  const base = { payer: owner, pool: new PublicKey(poolAddress), maxBaseAmount: max, maxQuoteAmount: max };
  if (pool.creator.equals(owner) && !pool.creatorQuoteFee.isZero())
    txs.push(await client.creator.claimCreatorTradingFee({ ...base, creator: owner }));
  if (config?.feeClaimer.equals(owner) && !pool.partnerQuoteFee.isZero())
    txs.push(await client.partner.claimPartnerTradingFee({ ...base, feeClaimer: owner }));
  if (!txs.length) throw new Error("No fees to claim for this wallet yet.");
  const sent = await signAndSend(provider, new Transaction().add(...txs.flatMap((t) => t.instructions)), []);
  await confirm(sent.signature, sent.lastValidBlockHeight);
}
