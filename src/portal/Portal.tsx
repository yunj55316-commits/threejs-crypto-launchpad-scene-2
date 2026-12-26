import { useAppKitAccount } from "@reown/appkit/react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { formatUnits, type Address } from "viem";
import { WalletButton } from "../wallet/WalletButton";
import { findWarnings } from "./impersonation";
import { client, erc20, scanToken, type Scan } from "./scan";

export const FEATURED = "0x22eba2227e9a96b3ae921b6d0c04edd453c17589";

const link = "font-semibold underline underline-offset-4";

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-ink/10 py-2">
    <dt className="shrink-0">{label}</dt>
    <dd className="text-right font-semibold [overflow-wrap:anywhere]">{children}</dd>
  </div>
);

const Scanner = ({ address }: { address: string }) => (
  <a className={link} href={`https://bscscan.com/address/${address}`} target="_blank" rel="noreferrer">
    {address.slice(0, 8)}…{address.slice(-6)}
  </a>
);

function Holdings({ scan }: { scan: Scan | null }) {
  const { address, isConnected } = useAppKitAccount();
  const [text, setText] = useState("");

  useEffect(() => {
    setText("");
    if (!isConnected || !address) return;
    let live = true;
    const owner = address as Address;
    Promise.all([
      client.getBalance({ address: owner }),
      scan ? client.readContract({ address: scan.address, abi: erc20, functionName: "balanceOf", args: [owner] }) : null,
    ])
      .then(([bnb, held]) => {
        if (!live) return;
        const coin = `${Number(formatUnits(bnb, 18)).toLocaleString("en-US", { maximumFractionDigits: 5 })} BNB`;
        const token =
          scan && held !== null
            ? ` and ${Number(formatUnits(held, scan.decimals)).toLocaleString("en-US")} of the scanned token`
            : "";
        setText(`You hold ${coin}${token}.`);
      })
      .catch(() => live && setText("Could not read your balance. Try again shortly."));
    return () => {
      live = false;
    };
  }, [address, isConnected, scan]);

  return text ? <p className="mt-3 text-sm font-semibold">{text}</p> : null;
}

export function Portal({
  name,
  ticker,
  onClose,
  onAdopt,
}: {
  name: string;
  ticker: string;
  onClose: () => void;
  onAdopt: (scan: Scan) => void;
}) {
  const [input, setInput] = useState(FEATURED);
  const [scan, setScan] = useState<Scan | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const close = useRef<HTMLButtonElement>(null);

  const run = useCallback(async (value: string) => {
    const id = ++request.current;
    setBusy(true);
    setError("");
    setScan(null);
    try {
      const result = await scanToken(value);
      if (id === request.current) setScan(result);
    } catch (e) {
      const message = (e as Error).message;
      if (id === request.current) setError(/^(Enter|There|This)/.test(message) ? message : "Could not reach BNB Chain. Try again.");
    }
    if (id === request.current) setBusy(false);
  }, []);

  useEffect(() => {
    void run(FEATURED);
    close.current?.focus();
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
    // Runs once per opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  const flagged = !!scan?.warnings.length;
  const ownWarnings = findWarnings(name, ticker);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="portal-title"
      data-lenis-prevent
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-ink/80 p-3 backdrop-blur-sm sm:p-8"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="mx-auto w-full max-w-xl rounded-[2rem] bg-cream p-5 text-ink shadow-2xl sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <h2 id="portal-title" className="font-display text-3xl leading-none sm:text-4xl">
            Genius.fun portal
          </h2>
          <button ref={close} type="button" onClick={onClose} className="rounded-full border-2 border-ink/20 px-3 py-1.5 text-sm font-bold hover:border-ink">
            Close
          </button>
        </div>
        <p className="mt-2 text-sm">
          Reads any BNB Chain token straight from the blockchain. This is not an official Genius.fun page.
        </p>

        <WalletButton className="mt-4 w-full rounded-2xl bg-ink px-4 py-3 font-bold text-cream" />

        <form
          className="mt-4 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            void run(input);
          }}
        >
          <label className="flex-1">
            <span className="sr-only">Token contract address</span>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              spellCheck={false}
              className="w-full rounded-2xl border-2 border-ink/20 bg-white px-4 py-3 font-mono text-sm outline-none focus:border-ink"
            />
          </label>
          <button type="submit" disabled={busy} className="rounded-2xl border-2 border-ink px-5 py-3 font-bold disabled:opacity-50">
            {busy ? "Scanning…" : "Scan"}
          </button>
        </form>

        <div aria-live="polite">
          {error && <p className="mt-3 font-semibold text-[#b3230d]">{error}</p>}
          {scan && (
            <div className="mt-4">
              {flagged ? (
                <div className="rounded-2xl bg-[#b3230d] p-4 text-white">
                  <p className="font-display text-2xl leading-tight">Do not buy: looks like a fake coin</p>
                  <ul className="mt-2 list-disc pl-5 text-sm font-semibold">
                    {scan.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-sm">
                    Trading links are turned off. A price shown for it elsewhere says nothing about its worth. Do not approve
                    or sign anything for it.
                  </p>
                </div>
              ) : (
                <p className="rounded-2xl bg-ink/10 p-4 text-sm font-semibold">
                  No lookalike name found. That is not a safety check or an endorsement.
                </p>
              )}
              <dl className="mt-3 text-sm">
                <Row label="Name">{scan.name}</Row>
                <Row label="Symbol">{scan.symbol}</Row>
                <Row label="Contract">
                  <Scanner address={scan.address} />
                </Row>
                <Row label="Total supply">{scan.supply}</Row>
                <Row label="Genius.fun launch">{scan.genius ? "Yes, confirmed by the factory" : "Not found"}</Row>
                {scan.genius && <Row label="Status">{scan.genius.status}</Row>}
                {scan.genius?.raised && (
                  <Row label="Curve raised">
                    {scan.genius.raised.amount} of {scan.genius.raised.goal} {scan.genius.raised.symbol} ({scan.genius.raised.percent}%)
                  </Row>
                )}
                {scan.genius?.deployer && (
                  <Row label="Deployer">
                    <Scanner address={scan.genius.deployer} />
                  </Row>
                )}
              </dl>
              {scan.genius && !flagged && (
                <a className="btn btn-primary mt-4 w-full" href={`https://genius.fun/token/${scan.address}`} target="_blank" rel="noreferrer">
                  Open on Genius.fun
                </a>
              )}
              {scan.genius && !flagged && (
                <button type="button" onClick={() => onAdopt(scan)} className="btn mt-2 w-full border-2 border-ink">
                  Bring it alive in 3D
                </button>
              )}
            </div>
          )}
        </div>
        <Holdings scan={scan} />

        <div className="mt-6 border-t-2 border-ink/15 pt-4">
          <h3 className="font-display text-2xl leading-none">Make your own coin</h3>
          {ownWarnings.length || !ticker ? (
            <p className="mt-2 text-sm font-semibold">
              {ticker ? "Pick an original name and symbol. Copies of well-known coins can't be launched from here." : "Add a symbol in the builder first."}
            </p>
          ) : (
            <>
              <p className="mt-2 text-sm">
                Close this, go to Create and press Launch ${ticker}. Your wallet pays Genius.fun's launch fee directly, and a real
                launch can't be undone.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
