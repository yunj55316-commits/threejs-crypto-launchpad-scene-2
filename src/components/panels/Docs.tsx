import { useState, type ReactNode } from "react";
import { DBC_CONFIG } from "../../config";
import { NETWORKS } from "../../networks";
import { setNetwork, useNetwork } from "../../useNetwork";
import { useSession } from "../../wallet/session";

const Section = ({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) => (
  <details open={open} className="group rounded-2xl bg-white/5 px-4 py-3">
    <summary className="cursor-pointer text-lg font-bold">{title}</summary>
    <div className="mt-2 space-y-2 pb-1 text-sm leading-relaxed text-white/85">{children}</div>
  </details>
);

const Address = ({ href, children }: { href: string; children: string }) => (
  <a className="font-mono text-xs break-all underline" href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

/** Lets the site owner create the DBC config that routes partner fees to their wallet. */
function OwnerSetup() {
  const net = useNetwork();
  const { connected, solanaProvider, connect } = useSession();
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState("");
  const [error, setError] = useState("");

  if (DBC_CONFIG)
    return (
      <p>
        This site has its own config: <Address href={`https://solscan.io/account/${DBC_CONFIG}`}>{DBC_CONFIG}</Address>
      </p>
    );

  const create = async () => {
    if (!solanaProvider) return;
    setBusy(true);
    setError("");
    try {
      setCreated(await (await import("../../solana/dbc")).createSiteConfig(solanaProvider, 100));
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <>
      <p>
        Right now each Solana launch creates its own config and its creator keeps the trading fee. To earn the partner share as the site owner, create one
        config with your wallet (1% trading fee, split equally between you and each creator, about 0.01 SOL), then set it as{" "}
        <code>NEXT_PUBLIC_DBC_CONFIG</code> and rebuild.
      </p>
      {created ? (
        <p role="status" className="rounded-xl bg-sun p-3 font-bold text-ink">
          Config created. Save this: <span className="font-mono text-xs break-all">{created}</span>
        </p>
      ) : net.id !== "solana" ? (
        <button type="button" className="btn btn-plain !py-2.5 !text-sm" onClick={() => setNetwork("solana")}>
          Switch to Solana first
        </button>
      ) : (
        <button type="button" disabled={busy} className="btn btn-primary !py-2.5 !text-sm" onClick={() => (connected ? void create() : connect())}>
          {!connected ? "Connect Solana wallet" : busy ? "Creating…" : "Create site config"}
        </button>
      )}
      {error && (
        <p role="alert" className="font-semibold text-[#ffc42b]">
          {error}
        </p>
      )}
    </>
  );
}

export function Docs() {
  return (
    <div className="space-y-2">
      <Section title="Getting started" open>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Pick BNB Chain or Solana with the network switch.</li>
          <li>Upload an image, then choose a name and symbol. Your mascot comes alive in 3D.</li>
          <li>Connect your wallet, sign the free message, then launch.</li>
        </ol>
        <p>Your wallet signs everything. This site never holds keys or funds. A launch is real and cannot be undone.</p>
      </Section>
      <Section title="BNB Chain launches">
        <p>
          Tokens are created by the Genius.fun factory: <Address href={NETWORKS.bnb.contractUrl}>{NETWORKS.bnb.contract}</Address>
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>1,000,000,000 supply, no presale.</li>
          <li>Launch fee 0.002 BNB plus gas. 0.5% platform trade fee plus your creator fee (0 to 2%).</li>
          <li>Graduates to PancakeSwap at 15 BNB, with liquidity locked.</li>
        </ul>
      </Section>
      <Section title="Solana launches (Meteora DBC)">
        <p>
          Tokens open on a Meteora Dynamic Bonding Curve: <Address href={NETWORKS.solana.contractUrl}>{NETWORKS.solana.contract}</Address>
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>1,000,000,000 supply, 6 decimals, no mint authority, metadata fixed forever.</li>
          <li>About 0.02 SOL in rent and network fees per launch.</li>
          <li>Opens near a 30 SOL market cap and graduates near 420 SOL, after about 89 SOL is raised.</li>
          <li>Anti-sniper fee: trades start at 50% and fall to the normal fee within 60 seconds. This applies to the creator too.</li>
          <li>Trading fee of 1, 2 or 3%. Meteora keeps 20% of it. Claim your share from the launch card.</li>
          <li>Graduates to Meteora DAMM v2 with all liquidity permanently locked.</li>
        </ul>
      </Section>
      <Section title="Tracker and charts">
        <p>New launches watches the Genius.fun factory events on BNB Chain and, on Solana, Jupiter&apos;s feed of Meteora DBC pools. Saved history keeps older entries visible.</p>
        <p>Charts plots BNB curve trades from the chain and embeds DexScreener for Solana and graduated tokens.</p>
      </Section>
      <Section title="Solana site owner setup">
        <OwnerSetup />
      </Section>
      <Section title="Stay safe">
        <p>Meme tokens are very risky and can lose all value. Names can be copied, so check the contract address. Nothing here is financial advice.</p>
      </Section>
    </div>
  );
}
