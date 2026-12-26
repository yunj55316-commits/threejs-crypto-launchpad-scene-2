import { useEffect, useRef, useState } from "react";
import { getAddress, type Hash } from "viem";
import { Logo } from "../brand/Logo";
import type { Launch } from "../lib/launch";
import { useSession } from "../wallet/session";
import { TELEGRAM_URL } from "../config";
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
  "mt-1 block w-full rounded-xl border-2 border-ink/20 bg-white px-3 py-2 text-base text-ink outline-none focus:border-ink";

export function LaunchPanel({
  value,
  onClose,
  onLaunched,
  onTestFlight,
}: {
  value: Launch;
  onClose: () => void;
  onLaunched: (r: LaunchRecord) => void;
  onTestFlight: () => void;
}) {
  const { address, connected, isSigned, signing, error: signError, walletProvider, connect, sign } = useSession();
  const [pending, setPending] = useState(pendingLaunch.get);
  const [feeBps, setFeeBps] = useState(100);
  const [logo, setLogo] = useState("");
  const [description, setDescription] = useState("");
  const [telegram, setTelegram] = useState(TELEGRAM_URL);
  const [busy, setBusy] = useState<"" | "check" | "sign" | "wait">("");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const locked = useRef(false);

  useEffect(() => {
    alive.current = true;
    dialog.current?.focus();
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      alive.current = false;
      document.documentElement.style.overflow = previous;
    };
  }, []);

  const wait = async (job: { hash: Hash; name: string; ticker: string }) => {
    setBusy("wait");
    setError("");
    try {
      const token = await confirmLaunch(job.hash);
      pendingLaunch.set(null);
      onLaunched({ address: token, name: job.name, ticker: job.ticker, hash: job.hash });
    } catch (e) {
      if (e instanceof LaunchFailed) {
        pendingLaunch.set(null);
        if (alive.current) setPending(null);
      }
      if (alive.current) {
        setError(e instanceof LaunchFailed ? e.message : "Not confirmed yet. Check BscScan, then check again.");
        setBusy("");
      }
    }
  };

  // Simulates the exact transaction first, then asks the wallet to confirm it
  const launch = async () => {
    if (!address || !walletProvider || !isSigned || locked.current) return;
    locked.current = true;
    setError("");
    setBusy("check");
    try {
      const prepared = await prepareLaunch(getAddress(address), value.name, value.ticker, {
        feeBps,
        logo: logo.trim(),
        description: description.trim(),
        telegram: telegram.trim(),
      });
      if (!alive.current) return;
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

  return (
    <div
      data-lenis-prevent
      className="pointer-events-auto fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-ink/70 p-3 backdrop-blur-sm sm:items-center"
      onKeyDown={(e) => e.key === "Escape" && busy !== "sign" && onClose()}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="launch-title"
        tabIndex={-1}
        className="max-h-full w-full max-w-md overflow-y-auto rounded-[2rem] bg-cream p-5 text-ink outline-none sm:p-7"
      >
        <div className="flex items-start gap-3">
          <Logo icon={value.icon} ticker={value.ticker} className="size-16 shrink-0" title="" />
          <div className="min-w-0 flex-1">
            <h2 id="launch-title" className="font-display text-3xl leading-none">
              Bring ${value.ticker} alive
            </h2>
            <p className="mt-1 truncate text-sm font-semibold">{value.name} · launches on BNB Chain</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy === "sign"} aria-label="Close" className="text-2xl leading-none disabled:opacity-30">
            ×
          </button>
        </div>

        {pending ? (
          <div className="mt-5">
            <p className="font-semibold">
              Your ${pending.ticker} launch was sent. {busy === "wait" ? "Waiting for the chain…" : ""}
            </p>
            <a className="mt-1 inline-block underline" href={`https://bscscan.com/tx/${pending.hash}`} target="_blank" rel="noreferrer">
              View transaction on BscScan
            </a>
            {busy !== "wait" && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" onClick={() => void wait(pending)}>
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
          </div>
        ) : (
          <>
            <fieldset className="mt-4" disabled={!!busy}>
              <legend className="text-sm font-semibold">Your creator fee on each trade (the launch contract adds 0.5%)</legend>
              <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-2xl bg-ink/10 p-1">
                {FEES.map((f) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={feeBps === f}
                    onClick={() => setFeeBps(f)}
                    className={`rounded-xl py-2 font-semibold ${feeBps === f ? "bg-ink text-cream" : "hover:bg-white/60"}`}
                  >
                    {f / 100}%
                  </button>
                ))}
              </div>
              <label className="mt-3 block text-sm font-semibold">
                Public logo link (optional)
                <input className={field} value={logo} onChange={(e) => setLogo(e.target.value)} placeholder="https://…/logo.png" />
              </label>
              <label className="mt-3 block text-sm font-semibold">
                Description (optional)
                <textarea className={field} rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
              </label>
              <button
                type="button"
                className="mt-1 text-sm font-semibold underline"
                onClick={() =>
                  setDescription(
                    `${value.name} ($${value.ticker}) is a community meme token on BNB Chain with its own 3D mascot. Fair launch on a bonding curve with no presale. Meme tokens are risky and can lose all value.`,
                  )
                }
              >
                Write a description for me
              </button>
              <label className="mt-3 block text-sm font-semibold">
                Telegram group (optional, public and permanent)
                <input className={field} value={telegram} onChange={(e) => setTelegram(e.target.value)} placeholder="https://t.me/yourgroup" />
              </label>
            </fieldset>
            <p className="mt-3 text-sm">
              Supply {ECONOMICS.supply.toLocaleString("en-US")}. Graduates to PancakeSwap at {ECONOMICS.goal} BNB. Name, symbol, fee and
              logo are permanent. An uploaded icon stays on this device; use a link to publish one.
            </p>

            <ol aria-label="Launch steps" className="mt-4 grid grid-cols-3 gap-2 text-center text-xs font-bold">
              {["Connect", "Sign", "Launch token"].map((label, i) => (
                <li
                  key={label}
                  aria-current={step === i ? "step" : undefined}
                  className={`rounded-full px-2 py-2 ${step === i ? "bg-ink text-cream" : i < step ? "bg-sun" : "bg-ink/10"}`}
                >
                  {i < step ? "✓" : i + 1} {label}
                </li>
              ))}
            </ol>

            <div className="mt-3 grid gap-2">
              {step === 0 ? (
                <button type="button" className="btn btn-primary w-full" onClick={connect}>
                  Connect wallet
                </button>
              ) : step === 1 ? (
                <button type="button" className="btn btn-primary w-full" disabled={signing || !walletProvider} onClick={() => void sign()}>
                  {signing ? "Sign in your wallet…" : "Sign (free)"}
                </button>
              ) : (
                <button type="button" className="btn btn-primary w-full" disabled={!!busy || !walletProvider} onClick={() => void launch()}>
                  {busy === "check" ? "Checking…" : busy === "sign" ? "Confirm in your wallet…" : "Launch token"}
                </button>
              )}
              <p className="text-center text-xs">
                Launching costs 0.002 BNB plus gas, spends real BNB and cannot be undone.{" "}
                <a className="underline" href={`https://bscscan.com/address/${FACTORY}`} target="_blank" rel="noreferrer">
                  View the contract
                </a>
              </p>
              <button type="button" disabled={!!busy} onClick={onTestFlight} className="text-sm font-semibold underline underline-offset-4">
                Just do a free test flight
              </button>
            </div>
          </>
        )}
        {(error || signError) && (
          <p role="alert" className="mt-3 text-sm font-semibold text-[#b3230d]">
            {error || signError}
          </p>
        )}
      </div>
    </div>
  );
}
