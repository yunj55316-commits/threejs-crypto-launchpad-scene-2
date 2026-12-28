import { useEffect, useRef, useState } from "react";
import { readIcon } from "../brand/icon";
import { Logo } from "../brand/Logo";
import { LaunchControls } from "../launch/LaunchControls";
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
  "mt-0.5 block w-full min-w-0 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-base font-semibold text-white outline-none transition-colors hover:border-white/35 focus:border-sun";
const small = "font-semibold underline underline-offset-2";
const chip = "shrink-0 rounded-full border border-white/20 px-2.5 py-1 text-xs font-bold transition-colors hover:border-sun hover:text-sun";

/** full: the whole form. compact: the essentials. mini: one button, all 3D. */
type View = "full" | "compact" | "mini";
const roomy = () => window.matchMedia("(min-width: 1024px) and (min-height: 640px)").matches;

export function Builder({
  value,
  onChange,
  record,
  onLaunched,
  onTestFlight,
  summon,
}: {
  value: Launch;
  onChange: (l: Launch) => void;
  record: LaunchRecord | null;
  onLaunched: (r: LaunchRecord) => void;
  onTestFlight: () => void;
  /** Goes up whenever something else on the page asks for the form. */
  summon: number;
}) {
  const [uploadError, setUploadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState(false);
  const logo = usePinnedLogo(value.icon);
  // The file is read asynchronously, so merge into the newest values
  const latest = useRef(value);
  latest.current = value;
  const idea = useRef(-1);
  const ticker = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<View>(() => (roomy() ? "full" : "compact"));
  const full = view === "full";

  useEffect(() => {
    if (summon) setView((v) => (v === "mini" ? (roomy() ? "full" : "compact") : v));
  }, [summon]);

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
    <div id="create-card" data-fx="right" data-card data-view={view} className="pointer-events-none flex w-full justify-center lg:w-[22.5rem] lg:justify-end">
      {view === "mini" && (
        <button type="button" onClick={() => setView(roomy() ? "full" : "compact")} className="btn btn-primary shadow-[0_0_40px_-6px_#bfe23c]">
          ✦ Create your token
        </button>
      )}
      <form
        noValidate
        // Enter in a field must never start a paid launch: only the buttons do
        onSubmit={(e) => e.preventDefault()}
        data-lenis-prevent={full || undefined}
        className={`panel pointer-events-auto w-full min-w-0 max-w-[26rem] p-3.5 sm:p-4 ${view === "mini" ? "hidden" : ""} ${full ? "max-h-[calc(100svh-6.25rem)] overflow-y-auto" : ""}`}
      >
        <div className="flex items-center gap-1.5">
          <h1 className="mr-auto font-display text-[0.95rem] leading-none whitespace-nowrap text-sun min-[360px]:text-lg sm:text-xl">Create your token</h1>
          <button
            type="button"
            disabled={busy}
            aria-label="Surprise me"
            title="Surprise me"
            onClick={() => {
              const [name, symbol] = IDEAS[(idea.current = (idea.current + 1) % IDEAS.length)];
              const others = PAINTS.filter((p) => p.id !== value.paint);
              setError(false);
              onChange({ ...value, name, ticker: symbol, paint: others[Math.floor(Math.random() * others.length)].id });
            }}
            className={chip}
          >
            🎲
          </button>
          <button type="button" aria-expanded={full} onClick={() => setView(full ? "compact" : "full")} className={chip}>
            {full ? "Less" : "More"}
          </button>
          <button type="button" onClick={() => setView("mini")} aria-label="Hide the form" title="Hide the form" className={chip}>
            ✕
          </button>
        </div>

      <fieldset disabled={busy} className="min-w-0">
        <div className="mt-2.5 flex gap-3">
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
            className={`group relative flex shrink-0 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed bg-black/30 p-1.5 has-focus-visible:outline-3 has-focus-visible:outline-sun ${full ? "w-28" : "w-[4.5rem]"} ${over ? "border-sun" : "border-white/25 hover:border-sun"}`}
          >
            <Logo icon={value.icon} ticker={value.ticker} className="min-h-0 w-full flex-1" title="Preview of your token image" />
            <span className="mt-1 w-full rounded-lg bg-sun py-0.5 text-center text-[0.65rem] font-bold whitespace-nowrap text-ink">
              {value.icon ? "Change" : full ? "Upload image" : "Upload"}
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
          <div className={`min-w-0 flex-1 gap-2 ${full ? "flex flex-col" : "grid grid-cols-[minmax(0,1fr)_5.5rem] content-center"}`}>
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
          <p id="ticker-error" role="alert" className="mt-1 text-xs font-semibold text-[#ff8a75]">
            Add a symbol of 1 to 6 letters or numbers, then launch.
          </p>
        )}

        <div className="mt-1.5 text-xs" aria-live="polite">
          {uploadError ? (
            <p role="alert" className="font-semibold text-[#ff8a75]">
              {uploadError}
            </p>
          ) : logo.status === "none" ? (
            full && <p className="text-white/60">Your image is pinned to public IPFS as the token logo.</p>
          ) : (
            <p className="flex flex-wrap items-center justify-between gap-x-3">
              {logo.status === "pinning" && <span className="font-semibold">Pinning logo to IPFS…</span>}
              {logo.status === "pinned" && (
                <span className="font-semibold text-sun">
                  ✓ Logo pinned ·{" "}
                  <a className={small} href={logo.url} target="_blank" rel="noreferrer">
                    view
                  </a>
                </span>
              )}
              {logo.status === "failed" && (
                <span role="alert" className="font-semibold text-[#ff8a75]">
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
                  className="block size-[1.35rem] rounded-full sm:size-6 border-2 border-white/25 ring-sun ring-offset-1 ring-offset-[#0d1026] peer-checked:ring-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-sun"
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
              className="rounded-lg border border-white/20 bg-[#141833] px-1 py-0.5 font-semibold text-white"
            >
              <option value={0}>None</option>
              <option value={2}>Two</option>
              <option value={4}>Four</option>
            </select>
          </label>
        </div>
      </fieldset>

      <LaunchControls
        compact={!full}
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
    </div>
  );
}
