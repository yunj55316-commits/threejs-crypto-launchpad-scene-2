import { useEffect, useRef, useState } from "react";
import { getAddress, type Hash } from "viem";
import { isTelegramLink, TELEGRAM_URL } from "../config";
import type { Launch } from "../lib/launch";
import type { PinnedLogo } from "../lib/usePinnedLogo";
import { useSession } from "../wallet/session";
import { FACTORY } from "./chain";
import {
  confirmLaunch,
  ECONOMICS,
  LaunchFailed,
  pendingLaunch,
  prepareLaunch,
  readableError,
  sendLaunch,
  type LaunchRecord,
} from "./factory";

const FEES = [0, 50, 100, 200];
const field =
  "mt-1 block w-full rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-base font-normal text-white outline-none focus:border-sun";
const link = "font-semibold underline underline-offset-4";
const action = "btn btn-primary mt-2 w-full !py-3 !text-base";

/** Connect, sign and launch, right inside the create form. No dialog of our own. */
export function LaunchControls({
  value,
  logo,
  record,
  onBusy,
  onMissingSymbol,
  onLaunched,
  onTestFlight,
  compact,
}: {
  /** Leaves out the options and step list to keep the card small. */
  compact: boolean;
  value: Launch;
  /** The pinned image whose link is written on-chain as the token logo. */
  logo: PinnedLogo;
  /** Set when the token currently in the form has already been launched. */
  record: LaunchRecord | null;
  onBusy: (busy: boolean) => void;
  onMissingSymbol: () => void;
  onLaunched: (r: LaunchRecord) => void;
  onTestFlight: () => void;
}) {
  const { address, connected, isSigned, signing, error: signError, walletProvider, connect, sign } = useSession();
  const [pending, setPending] = useState(pendingLaunch.get);
  const [feeBps, setFeeBps] = useState(100);
  const [description, setDescription] = useState("");
  const [telegram, setTelegram] = useState(isTelegramLink(TELEGRAM_URL) ? TELEGRAM_URL : "");
  const [busy, setBusy] = useState<"" | "check" | "sign" | "wait">("");
  const [error, setError] = useState("");
  const locked = useRef(false);
  // "Launch without a logo" applies only to the picture it was ticked for
  const [skipped, setSkipped] = useState<string>();
  const skip = !!value.icon && skipped === value.icon;
  const logoReady = !value.icon || logo.status === "pinned" || skip;

  useEffect(() => onBusy(!!busy), [busy, onBusy]);

  const wait = async (job: { hash: Hash; name: string; ticker: string }) => {
    setBusy("wait");
    setError("");
    try {
      const token = await confirmLaunch(job.hash);
      pendingLaunch.set(null);
      setPending(null);
      setBusy("");
      onLaunched({ address: token, name: job.name, ticker: job.ticker, hash: job.hash });
    } catch (e) {
      if (e instanceof LaunchFailed) {
        pendingLaunch.set(null);
        setPending(null);
      }
      setError(e instanceof LaunchFailed ? e.message : "Not confirmed yet. Check BscScan, then check again.");
      setBusy("");
    }
  };

  // Simulates the exact transaction first, then asks the wallet to confirm it
  const launch = async () => {
    if (!address || !walletProvider || !isSigned || !logoReady || locked.current) return;
    if (!value.ticker) return onMissingSymbol();
    locked.current = true;
    setError("");
    setBusy("check");
    try {
      const prepared = await prepareLaunch(getAddress(address), value.name, value.ticker, {
        feeBps,
        logo: skip ? "" : logo.url,
        description: description.trim(),
        telegram: telegram.trim(),
      });
      setBusy("sign");
      const hash = await sendLaunch(walletProvider, prepared);
      const job = { hash, name: prepared.call.args[0].name, ticker: prepared.call.args[0].symbol };
      pendingLaunch.set(job);
      setPending(job);
      await wait(job);
    } catch (e) {
      setError(readableError(e));
      setBusy("");
    }
    locked.current = false;
  };

  const step = !connected ? 0 : !isSigned ? 1 : 2;
  const shown = error || signError;
  const alert = shown && (
    <p role="alert" className="mt-2 text-sm font-semibold text-[#ff8a75]">
      {shown}
    </p>
  );

  if (pending)
    return (
      <div className="mt-3 rounded-2xl bg-white/10 p-3 text-sm" role="status">
        <p className="font-semibold">
          Your ${pending.ticker} launch was sent. {busy === "wait" ? "Waiting for the chain…" : ""}
        </p>
        <a className={link} href={`https://bscscan.com/tx/${pending.hash}`} target="_blank" rel="noreferrer">
          View transaction on BscScan
        </a>
        {busy !== "wait" && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary !py-2.5 !text-sm" onClick={() => void wait(pending)}>
              Check again
            </button>
            <button
              type="button"
              className="text-sm font-semibold underline"
              onClick={() => {
                pendingLaunch.set(null);
                setPending(null);
                setError("");
              }}
            >
              I checked BscScan, forget this one
            </button>
          </div>
        )}
        {alert}
      </div>
    );

  if (record)
    return (
      <div className="mt-3 rounded-2xl bg-sun p-3 text-sm text-ink" role="status">
        <p className="text-base font-bold">${record.ticker} is live on BNB Chain</p>
        <p className="font-mono text-xs break-all">{record.address}</p>
        <p className="mt-2 flex flex-wrap gap-4">
          <a className={link} href={`https://genius.fun/token/${record.address}`} target="_blank" rel="noreferrer">
            Trade it
          </a>
          <a className={link} href={`https://bscscan.com/token/${record.address}`} target="_blank" rel="noreferrer">
            BscScan
          </a>
          <button type="button" className={link} onClick={onTestFlight}>
            Fly to the moon
          </button>
        </p>
        <p className="mt-2 text-sm">Change the name or symbol to launch another.</p>
      </div>
    );

  return (
    <div className="mt-2.5">
      <details className={`rounded-xl bg-white/5 px-3 py-1.5 ${compact ? "hidden" : ""}`}>
        <summary className="cursor-pointer text-xs font-bold">More options · {feeBps / 100}% creator fee</summary>
        <fieldset className="max-h-[30svh] overflow-y-auto overscroll-contain px-0.5 pt-2 pb-1" disabled={!!busy} data-lenis-prevent>
          <legend className="sr-only">Launch options</legend>
          <p className="text-xs font-semibold">Your creator fee on each trade (the launch contract adds 0.5%)</p>
          <div className="mt-1 grid grid-cols-4 gap-1 rounded-xl bg-white/10 p-1">
            {FEES.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={feeBps === f}
                onClick={() => setFeeBps(f)}
                className={`rounded-lg py-1 text-sm font-semibold ${feeBps === f ? "bg-sun text-ink" : "hover:bg-white/15"}`}
              >
                {f / 100}%
              </button>
            ))}
          </div>
          <label className="mt-2 block text-xs font-semibold">
            Description (optional)
            <textarea className={field} rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <button
            type="button"
            className="text-xs font-semibold underline"
            onClick={() =>
              setDescription(
                `${value.name} ($${value.ticker}) is a community meme token on BNB Chain with its own 3D mascot. Fair launch on a bonding curve with no presale. Meme tokens are risky and can lose all value.`,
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
            Supply {ECONOMICS.supply.toLocaleString("en-US")}. Graduates to PancakeSwap at {ECONOMICS.goal} BNB.
          </p>
        </fieldset>
      </details>

      <ol aria-label="Launch steps" className={`mt-2 ${compact ? "hidden" : "grid"} grid-cols-3 gap-1.5 text-center text-[0.7rem] font-bold`}>
        {["Connect", "Sign", "Launch"].map((label, i) => (
          <li
            key={label}
            aria-current={step === i ? "step" : undefined}
            className={`rounded-full px-2 py-0.5 ${step === i ? "bg-white text-ink" : i < step ? "bg-sun text-ink" : "bg-white/10"}`}
          >
            {i < step ? "✓" : i + 1} {label}
          </li>
        ))}
      </ol>

      {step === 2 && value.icon && logo.status === "failed" && (
        <label className="mt-2 flex items-center gap-2 text-xs font-semibold">
          <input type="checkbox" checked={skip} onChange={(e) => setSkipped(e.target.checked ? value.icon : undefined)} />
          Launch without an on-chain logo (permanent)
        </label>
      )}

      {step === 0 ? (
        <button type="button" className={action} onClick={connect}>
          Connect wallet
        </button>
      ) : step === 1 ? (
        <button type="button" className={action} disabled={signing || !walletProvider} onClick={() => void sign()}>
          {signing ? "Sign in your wallet…" : "Sign (free)"}
        </button>
      ) : (
        <button type="button" className={action} disabled={!!busy || !walletProvider || !logoReady} onClick={() => void launch()}>
          {busy === "check"
            ? "Checking…"
            : busy === "sign"
              ? "Confirm in your wallet…"
              : !logoReady
                ? logo.status === "pinning"
                  ? "Pinning your logo…"
                  : "Logo not pinned"
                : `Launch ${value.ticker ? `$${value.ticker}` : "token"}`}
        </button>
      )}
      {alert}
      <p className="mt-1.5 text-center text-[0.7rem] leading-snug text-white/70">
        0.002 BNB + gas · real and permanent ·{" "}
        <a className="underline" href={`https://bscscan.com/address/${FACTORY}`} target="_blank" rel="noreferrer">
          contract
        </a>{" "}
        ·{" "}
        <button type="button" disabled={!!busy} onClick={onTestFlight} className="font-bold underline underline-offset-2">
          free test flight
        </button>
      </p>
    </div>
  );
}
