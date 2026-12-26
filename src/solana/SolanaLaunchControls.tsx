import { useEffect, useRef, useState } from "react";
import { DBC_CONFIG, isTelegramLink, TELEGRAM_URL } from "../config";
import { readableError, solanaToken, type LaunchRecord } from "../launch/factory";
import type { Launch } from "../lib/launch";
import type { PinnedLogo } from "../lib/usePinnedLogo";
import { NETWORKS } from "../networks";
import { useSession } from "../wallet/session";
import type { SolanaJob } from "./dbc";

const net = NETWORKS.solana;
const FEES = [100, 200, 300];
const field =
  "mt-1 block w-full rounded-lg border-2 border-ink/20 bg-white px-2 py-1 text-sm font-normal text-ink outline-none focus:border-ink";
const link = "font-semibold underline underline-offset-4";
const action = "btn btn-primary mt-2 w-full !py-3 !text-base";

const PENDING = "cj-pending-solana";
const readPending = (): SolanaJob | null => {
  try {
    return JSON.parse(localStorage.getItem(PENDING) ?? "null") as SolanaJob | null;
  } catch {
    return null;
  }
};
const writePending = (job: SolanaJob | null) => {
  try {
    if (job) localStorage.setItem(PENDING, JSON.stringify(job));
    else localStorage.removeItem(PENDING);
  } catch {
    /* storage blocked */
  }
};

/** Connect, sign and launch on a Meteora bonding curve, right inside the create form. */
export function SolanaLaunchControls({
  value,
  logo,
  record,
  onBusy,
  onMissingSymbol,
  onLaunched,
  onTestFlight,
}: {
  value: Launch;
  logo: PinnedLogo;
  record: LaunchRecord | null;
  onBusy: (busy: boolean) => void;
  onMissingSymbol: () => void;
  onLaunched: (r: LaunchRecord) => void;
  onTestFlight: () => void;
}) {
  const { connected, isSigned, signing, error: signError, solanaProvider, connect, sign } = useSession();
  const [pending, setPending] = useState(readPending);
  const [feeBps, setFeeBps] = useState(100);
  const [description, setDescription] = useState("");
  const [telegram, setTelegram] = useState(isTelegramLink(TELEGRAM_URL) ? TELEGRAM_URL : "");
  const [busy, setBusy] = useState<"" | "check" | "sign" | "wait" | "claim">("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const locked = useRef(false);

  useEffect(() => onBusy(!!busy), [busy, onBusy]);

  const forget = () => {
    writePending(null);
    setPending(null);
  };

  const wait = async (job: SolanaJob) => {
    setBusy("wait");
    setError("");
    const dbc = await import("./dbc");
    try {
      await dbc.confirm(job.signature, job.lastValidBlockHeight);
      forget();
      setBusy("");
      onLaunched({ network: "solana", address: job.mint, pool: job.pool, name: job.name, ticker: job.ticker, hash: job.signature });
    } catch (e) {
      if (e instanceof dbc.SolanaLaunchFailed) forget();
      setError(readableError(e));
      setBusy("");
    }
  };

  const launch = async () => {
    if (!solanaProvider || !isSigned || locked.current) return;
    if (!value.ticker) return onMissingSymbol();
    locked.current = true;
    setError("");
    setBusy("check");
    try {
      const dbc = await import("./dbc");
      dbc.checkNames(value.name, value.ticker);
      const about = telegram.trim();
      if (about && !isTelegramLink(about)) throw new Error("The Telegram link must look like https://t.me/yourgroup.");
      const res = await fetch("/api/pin-metadata", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: value.name.trim(), symbol: value.ticker, image: logo.url, description, telegram: about }),
      });
      const meta = (await res.json()) as { url?: string; error?: string };
      if (!meta.url) throw new Error(meta.error || "The token details could not be pinned.");
      const job = await dbc.launchOnSolana(solanaProvider, { name: value.name, symbol: value.ticker, uri: meta.url, feeBps }, () => setBusy("sign"));
      writePending(job);
      setPending(job);
      await wait(job);
    } catch (e) {
      const message = readableError(e);
      setError(/reject|denied|cancel/i.test(message) ? "You cancelled it in your wallet. Nothing was spent." : message);
      setBusy("");
    }
    locked.current = false;
  };

  const claim = async () => {
    if (!solanaProvider || !record?.pool) return;
    setBusy("claim");
    setError("");
    setNote("");
    try {
      await (await import("./dbc")).claimFees(solanaProvider, record.pool);
      setNote("Fees claimed to your wallet.");
    } catch (e) {
      setError(readableError(e));
    }
    setBusy("");
  };

  const step = !connected ? 0 : !isSigned ? 1 : 2;
  const logoReady = !value.icon || logo.status === "pinned";
  const shown = error || signError;
  const alert = shown && (
    <p role="alert" className="mt-2 text-sm font-semibold text-[#b3230d]">
      {shown}
    </p>
  );

  if (pending)
    return (
      <div className="mt-3 rounded-2xl bg-white p-3 text-sm" role="status">
        <p className="font-semibold">
          Your ${pending.ticker} launch was sent. {busy === "wait" ? "Waiting for Solana…" : ""}
        </p>
        <a className={link} href={net.txUrl(pending.signature)} target="_blank" rel="noreferrer">
          View transaction on Solscan
        </a>
        {busy !== "wait" && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary !py-2.5 !text-sm" onClick={() => void wait(pending)}>
              Check again
            </button>
            <button type="button" className="text-sm font-semibold underline" onClick={() => (forget(), setError(""))}>
              I checked Solscan, forget this one
            </button>
          </div>
        )}
        {alert}
      </div>
    );

  if (record)
    return (
      <div className="mt-3 rounded-2xl bg-sun p-3 text-sm" role="status">
        <p className="text-base font-bold">${record.ticker} is live on Solana</p>
        <p className="font-mono text-xs break-all">{record.address}</p>
        <p className="mt-2 flex flex-wrap gap-4">
          <a className={link} href={net.tradeUrl(record.address)} target="_blank" rel="noreferrer">
            Trade it
          </a>
          <a className={link} href={net.tokenUrl(record.address)} target="_blank" rel="noreferrer">
            Solscan
          </a>
          <button type="button" className={link} onClick={onTestFlight}>
            Fly to the moon
          </button>
          {connected && (
            <button type="button" className={link} disabled={!!busy} onClick={() => void claim()}>
              {busy === "claim" ? "Claiming…" : "Claim fees"}
            </button>
          )}
        </p>
        {note && <p className="mt-2 font-semibold">{note}</p>}
        <p className="mt-2">Change the name or symbol to launch another.</p>
        <button type="button" className="mt-1 text-xs underline" onClick={() => (solanaToken.set(null), window.location.reload())}>
          Forget this token on this device
        </button>
        {alert}
      </div>
    );

  return (
    <div className="mt-2.5">
      <details className="rounded-xl bg-ink/5 px-3 py-1.5">
        <summary className="cursor-pointer text-xs font-bold">More options{DBC_CONFIG ? "" : ` · ${feeBps / 100}% trading fee`}</summary>
        <fieldset className="max-h-[30svh] overflow-y-auto overscroll-contain px-0.5 pt-2 pb-1" disabled={!!busy} data-lenis-prevent>
          <legend className="sr-only">Launch options</legend>
          {!DBC_CONFIG && (
            <>
              <p className="text-xs font-semibold">Trading fee (Meteora keeps 20% of it, you get the rest)</p>
              <div className="mt-1 grid grid-cols-3 gap-1 rounded-xl bg-ink/10 p-1">
                {FEES.map((f) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={feeBps === f}
                    onClick={() => setFeeBps(f)}
                    className={`rounded-lg py-1 text-sm font-semibold ${feeBps === f ? "bg-ink text-cream" : "hover:bg-white/60"}`}
                  >
                    {f / 100}%
                  </button>
                ))}
              </div>
            </>
          )}
          <label className="mt-2 block text-xs font-semibold">
            Description (optional)
            <textarea className={field} rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <button
            type="button"
            className="text-xs font-semibold underline"
            onClick={() =>
              setDescription(
                `${value.name} ($${value.ticker}) is a community meme token on Solana with its own 3D mascot. Fair launch on a Meteora bonding curve with no presale. Meme tokens are risky and can lose all value.`,
              )
            }
          >
            Write a description for me
          </button>
          <label className="mt-2 block text-xs font-semibold">
            Telegram group (optional, public and permanent)
            <input className={field} value={telegram} onChange={(e) => setTelegram(e.target.value)} placeholder="https://t.me/yourgroup" />
          </label>
          <p className="mt-1.5 text-xs">
            Supply 1,000,000,000. Graduates to {net.dex} after {net.goal}. Liquidity is locked for good.
          </p>
        </fieldset>
      </details>

      <ol aria-label="Launch steps" className="mt-2 grid grid-cols-3 gap-1.5 text-center text-[0.7rem] font-bold">
        {["Connect", "Sign", "Launch"].map((label, i) => (
          <li
            key={label}
            aria-current={step === i ? "step" : undefined}
            className={`rounded-full px-2 py-0.5 ${step === i ? "bg-ink text-cream" : i < step ? "bg-sun" : "bg-ink/10"}`}
          >
            {i < step ? "✓" : i + 1} {label}
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <button type="button" className={action} onClick={connect}>
          Connect Solana wallet
        </button>
      ) : step === 1 ? (
        <button type="button" className={action} disabled={signing || !solanaProvider} onClick={() => void sign()}>
          {signing ? "Sign in your wallet…" : "Sign (free)"}
        </button>
      ) : (
        <button type="button" className={action} disabled={!!busy || !solanaProvider || !logoReady} onClick={() => void launch()}>
          {busy === "check"
            ? "Checking…"
            : busy === "sign"
              ? "Confirm in your wallet…"
              : !logoReady
                ? logo.status === "pinning"
                  ? "Pinning your logo…"
                  : "Logo not pinned"
                : `Launch ${value.ticker ? `$${value.ticker}` : "token"} on Solana`}
        </button>
      )}
      {alert}
      <p className="mt-1.5 text-center text-[0.7rem] leading-snug">
        About {DBC_CONFIG ? "0.015" : "0.02"} SOL in rent and fees · real and permanent ·{" "}
        <a className="underline" href={net.contractUrl} target="_blank" rel="noreferrer">
          program
        </a>
      </p>
    </div>
  );
}
