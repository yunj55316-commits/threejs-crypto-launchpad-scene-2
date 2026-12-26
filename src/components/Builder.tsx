import { useRef, useState } from "react";
import { readIcon } from "../brand/icon";
import { Logo } from "../brand/Logo";
import { LaunchControls } from "../launch/LaunchControls";
import { useNetwork } from "../useNetwork";
import { SolanaLaunchControls } from "../solana/SolanaLaunchControls";
import { NetworkSwitch } from "./NetworkSwitch";
import type { LaunchRecord } from "../launch/factory";
import { cleanTicker, PAINTS, type Launch } from "../lib/launch";
import { usePinnedLogo } from "../lib/usePinnedLogo";

const IDEAS = [
  ["Moon Noodle", "NOODLE"],
  ["Sleepy Whale", "SNORE"],
  ["Toast Protocol", "TOAST"],
  ["Cosmic Pickle", "PICKLE"],
  ["Last Brain Cell", "BRAIN"],
  ["Crypto Junkie", "JUNK"],
] as const;

const field =
  "mt-0.5 block w-full min-w-0 rounded-xl border-2 border-ink/20 bg-white px-3 py-1 text-base font-semibold text-ink outline-none transition-colors hover:border-ink/40 focus:border-ink";
const small = "font-semibold underline underline-offset-2";

export function Builder({
  value,
  onChange,
  record,
  onLaunched,
  onTestFlight,
}: {
  value: Launch;
  onChange: (l: Launch) => void;
  record: LaunchRecord | null;
  onLaunched: (r: LaunchRecord) => void;
  onTestFlight: () => void;
}) {
  const [uploadError, setUploadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState(false);
  const logo = usePinnedLogo(value.icon);
  const net = useNetwork();
  const Controls = net.id === "solana" ? SolanaLaunchControls : LaunchControls;
  // The file is read asynchronously, so merge into the newest values
  const latest = useRef(value);
  latest.current = value;
  const idea = useRef(-1);
  const ticker = useRef<HTMLInputElement>(null);

  const upload = async (file?: File) => {
    if (!file || busy) return;
    try {
      const icon = await readIcon(file);
      setUploadError("");
      onChange({ ...latest.current, icon });
    } catch (e) {
      setUploadError((e as Error).message);
    }
  };

  return (
    <form
      data-fx="right"
      noValidate
      // Enter in a field must never start a paid launch: only the buttons do
      onSubmit={(e) => e.preventDefault()}
      className="pointer-events-auto w-full max-w-[22.5rem] self-center rounded-3xl bg-cream p-4 text-ink shadow-[0_24px_50px_-24px_rgba(0,0,0,.6)] lg:self-auto"
    >
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-xl leading-none whitespace-nowrap">Create your token</h1>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const [name, symbol] = IDEAS[(idea.current = (idea.current + 1) % IDEAS.length)];
            const others = PAINTS.filter((p) => p.id !== value.paint);
            setError(false);
            onChange({ ...value, name, ticker: symbol, paint: others[Math.floor(Math.random() * others.length)].id });
          }}
          className="shrink-0 rounded-full border-2 border-ink/20 px-2.5 py-1 text-xs font-bold transition-colors hover:border-ink"
        >
          Surprise me
        </button>
      </div>

      <fieldset disabled={busy} className="min-w-0">
        <NetworkSwitch long className="mt-2.5" />
        <p className="mt-1 text-center text-[0.7rem] leading-snug">{net.tagline}</p>
        <div className="mt-3 flex gap-3">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              void upload(e.dataTransfer.files[0]);
            }}
            className={`group relative flex w-28 shrink-0 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed bg-[#1e2b30] p-1.5 has-focus-visible:outline-3 has-focus-visible:outline-[#1f8f78] ${over ? "border-sun" : "border-ink/30 hover:border-sun"}`}
          >
            <Logo icon={value.icon} ticker={value.ticker} className="min-h-0 w-full flex-1" title="Preview of your token image" />
            <span className="mt-1 w-full rounded-lg bg-sun py-0.5 text-center text-xs font-bold text-ink">
              {value.icon ? "Change image" : "Upload image"}
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
              className="sr-only"
              onChange={(e) => {
                void upload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <label className="text-xs font-bold">
              Token name
              <input
                className={field}
                value={value.name}
                maxLength={24}
                autoComplete="off"
                onChange={(e) => onChange({ ...value, name: e.target.value })}
              />
            </label>
            <label className="text-xs font-bold">
              Symbol
              <input
                ref={ticker}
                className={field}
                value={value.ticker}
                autoComplete="off"
                aria-invalid={error}
                aria-describedby={error ? "ticker-error" : undefined}
                onChange={(e) => {
                  setError(false);
                  onChange({ ...value, ticker: cleanTicker(e.target.value) });
                }}
              />
            </label>
          </div>
        </div>
        {error && (
          <p id="ticker-error" role="alert" className="mt-1 text-xs font-semibold text-[#b3230d]">
            Add a symbol of 1 to 6 letters or numbers, then launch.
          </p>
        )}

        <div className="mt-1.5 text-xs" aria-live="polite">
          {uploadError ? (
            <p role="alert" className="font-semibold text-[#b3230d]">
              {uploadError}
            </p>
          ) : logo.status === "none" ? (
            <p>Your image is pinned to public IPFS as the token logo.</p>
          ) : (
            <p className="flex flex-wrap items-center justify-between gap-x-3">
              {logo.status === "pinning" && <span className="font-semibold">Pinning logo to IPFS…</span>}
              {logo.status === "pinned" && (
                <span className="font-semibold text-[#0c7359]">
                  ✓ Logo pinned ·{" "}
                  <a className={small} href={logo.url} target="_blank" rel="noreferrer">
                    view
                  </a>
                </span>
              )}
              {logo.status === "failed" && (
                <span role="alert" className="font-semibold text-[#b3230d]">
                  {logo.error}{" "}
                  <button type="button" className={small} onClick={logo.retry}>
                    Retry
                  </button>
                </span>
              )}
              <button type="button" onClick={() => onChange({ ...value, icon: undefined })} className={small}>
                Remove image
              </button>
            </p>
          )}
        </div>

        <div className="mt-2 flex items-center justify-between gap-3">
          <fieldset className="flex gap-1 sm:gap-1.5">
            <legend className="sr-only">Paint</legend>
            {PAINTS.map((p) => (
              <label key={p.id} className="cursor-pointer" title={p.name}>
                <input
                  type="radio"
                  name="paint"
                  className="peer sr-only"
                  checked={value.paint === p.id}
                  onChange={() => onChange({ ...value, paint: p.id })}
                />
                <span
                  className="block size-5 rounded-full sm:size-6 border-2 border-ink/15 ring-ink ring-offset-1 ring-offset-cream peer-checked:ring-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[#1f8f78]"
                  style={{ background: `linear-gradient(135deg, ${p.hull} 50%, ${p.trim} 50%)` }}
                />
                <span className="sr-only">{p.name}</span>
              </label>
            ))}
          </fieldset>
          <label className="flex items-center gap-1.5 text-xs font-bold">
            Boosters
            <select
              value={value.boosters}
              onChange={(e) => onChange({ ...value, boosters: Number(e.target.value) as Launch["boosters"] })}
              className="rounded-lg border-2 border-ink/20 bg-white px-1 py-0.5 font-semibold"
            >
              <option value={0}>None</option>
              <option value={2}>Two</option>
              <option value={4}>Four</option>
            </select>
          </label>
        </div>
      </fieldset>

      <Controls
        // A fresh set of controls per network, so nothing carries over
        key={net.id}
        value={value}
        logo={logo}
        record={record}
        onBusy={setBusy}
        onMissingSymbol={() => {
          setError(true);
          ticker.current?.focus();
        }}
        onLaunched={onLaunched}
        onTestFlight={onTestFlight}
      />
    </form>
  );
}
