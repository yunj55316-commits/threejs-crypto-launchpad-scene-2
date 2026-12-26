import { useAppKit, useAppKitAccount, useAppKitProvider } from "@reown/appkit/react";
import { useEffect, useRef, useState } from "react";
import { getAddress, type EIP1193Provider, type Hash } from "viem";
import { Logo } from "../brand/Logo";
import type { Launch } from "../lib/launch";
import {
  confirmLaunch,
  ECONOMICS,
  LaunchFailed,
  pendingLaunch,
  prepareLaunch,
  readableError,
  sendLaunch,
  type LaunchRecord,
  type Prepared,
} from "./genius";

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
  const { open } = useAppKit();
  const { address, isConnected } = useAppKitAccount();
  const { walletProvider } = useAppKitProvider<EIP1193Provider>("eip155");
  const [pending, setPending] = useState(pendingLaunch.get);
  const [feeBps, setFeeBps] = useState(100);
  const [logo, setLogo] = useState("");
  const [description, setDescription] = useState("");
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [agreed, setAgreed] = useState(false);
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

  // A different account or changed options invalidate the reviewed transaction
  useEffect(() => {
    setPrepared(null);
    setAgreed(false);
  }, [address, feeBps, logo, description, value.name, value.ticker]);

  const review = async () => {
    if (!address) return;
    setError("");
    setBusy("check");
    try {
      setPrepared(await prepareLaunch(getAddress(address), value.name, value.ticker, { feeBps, logo: logo.trim(), description: description.trim() }));
    } catch (e) {
      setError(readableError(e));
    }
    setBusy("");
  };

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

  const pay = async () => {
    if (!prepared || !walletProvider || locked.current) return;
    locked.current = true;
    setError("");
    setBusy("sign");
    try {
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
            <p className="mt-1 truncate text-sm font-semibold">{value.name} · launches on Genius.fun, BNB Chain</p>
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
              <legend className="text-sm font-semibold">Your creator fee on each trade (Genius adds 0.5%)</legend>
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
            </fieldset>
            <p className="mt-3 text-sm">
              Supply {ECONOMICS.supply.toLocaleString("en-US")}. Graduates to PancakeSwap at {ECONOMICS.goal} BNB. Name, symbol, fee and
              logo are permanent. An uploaded icon stays on this device; use a link to publish one.
            </p>

            {prepared && (
              <div className="mt-4 rounded-2xl bg-ink p-4 text-sm text-cream">
                <p className="flex justify-between gap-3">
                  <span>Launch fee paid to Genius.fun</span>
                  <strong>{prepared.fee} BNB</strong>
                </p>
                <p className="flex justify-between gap-3">
                  <span>Network gas, about</span>
                  <strong>{prepared.gasCost} BNB</strong>
                </p>
                <p className="mt-2 break-all text-xs opacity-80">Token address: {prepared.token}</p>
                <label className="mt-3 flex gap-2">
                  <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                  <span>This spends real BNB and cannot be undone.</span>
                </label>
              </div>
            )}

            <div className="mt-4 grid gap-2">
              {!isConnected ? (
                <button type="button" className="btn btn-primary w-full" onClick={() => void open()}>
                  Connect wallet
                </button>
              ) : !prepared ? (
                <button type="button" className="btn btn-primary w-full" disabled={!!busy} onClick={() => void review()}>
                  {busy === "check" ? "Simulating on BNB Chain…" : "Review launch"}
                </button>
              ) : (
                <button type="button" className="btn btn-primary w-full" disabled={!agreed || !!busy || !walletProvider} onClick={() => void pay()}>
                  {busy === "sign" ? "Confirm in your wallet…" : `Pay ${prepared.fee} BNB and launch`}
                </button>
              )}
              <button type="button" disabled={!!busy} onClick={onTestFlight} className="text-sm font-semibold underline underline-offset-4">
                Just do a free test flight
              </button>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-[#b3230d]">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
