import { useRef, useState } from "react";
import { LaunchControls } from "../launch/LaunchControls";
import type { LaunchRecord } from "../launch/factory";
import { readIcon } from "../brand/icon";
import { Logo } from "../brand/Logo";
import { cleanTicker, PAINTS, type Launch } from "../lib/launch";

const IDEAS = [
  ["Moon Noodle", "NOODLE"],
  ["Sleepy Whale", "SNORE"],
  ["Toast Protocol", "TOAST"],
  ["Cosmic Pickle", "PICKLE"],
  ["Last Brain Cell", "BRAIN"],
  ["Crypto Junkie", "JUNK"],
] as const;

const field =
  "mt-1.5 block w-full rounded-2xl border-2 border-ink/20 bg-white px-4 py-2 text-lg font-semibold text-ink outline-none transition-colors placeholder:text-ink/50 hover:border-ink/40 focus:border-ink";

export function Builder({
  value,
  onChange,
  record,
  onLaunched,
  onTestFlight,
  onReplay,
}: {
  value: Launch;
  onChange: (l: Launch) => void;
  record: LaunchRecord | null;
  onLaunched: (r: LaunchRecord) => void;
  onTestFlight: () => void;
  onReplay: () => void;
}) {
  const [uploadError, setUploadError] = useState("");
  const [logo, setLogo] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  // The file is read asynchronously, so merge into the newest values
  const latest = useRef(value);
  latest.current = value;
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
  const [error, setError] = useState(false);
  const idea = useRef(-1);
  const ticker = useRef<HTMLInputElement>(null);

  return (
    <form
      data-fx="right"
      noValidate
      // Enter in a field must never start a paid launch: only the buttons do
      onSubmit={(e) => e.preventDefault()}
      className="pointer-events-auto w-full max-w-lg rounded-[2rem] bg-cream p-5 text-ink shadow-[0_30px_60px_-24px_rgba(0,0,0,.6)] sm:px-7"
    >
      <div className="flex items-start justify-between gap-3">
        <h1 className="font-display text-[1.7rem] leading-none sm:text-4xl">Create your token</h1>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const [name, symbol] = IDEAS[(idea.current = (idea.current + 1) % IDEAS.length)];
            const others = PAINTS.filter((p) => p.id !== value.paint);
            setError(false);
            onChange({ ...value, name, ticker: symbol, paint: others[Math.floor(Math.random() * others.length)].id });
          }}
          className="shrink-0 rounded-full border-2 border-ink/20 px-3 py-1.5 text-sm font-bold transition-colors hover:border-ink"
        >
          Surprise me
        </button>
      </div>

      <fieldset disabled={busy} className="min-w-0">
      <div className="mt-4 grid grid-cols-[1.5fr_1fr] gap-3">
        <label className="text-sm font-semibold">
          Token name
          <input
            className={field}
            value={value.name}
            maxLength={24}
            autoComplete="off"
            onChange={(e) => onChange({ ...value, name: e.target.value })}
          />
        </label>
        <label className="text-sm font-semibold">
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
      {error && (
        <p id="ticker-error" role="alert" className="mt-2 text-sm font-semibold text-[#b3230d]">
          Add a symbol of 1 to 6 letters or numbers, then launch.
        </p>
      )}

      <div className="mt-3 flex items-stretch gap-3">
        <div className="size-20 shrink-0 rounded-2xl bg-[#1e2b30] p-1.5">
          <Logo icon={value.icon} ticker={value.ticker} className="size-full" title="Flat 2D preview of your badge" />
        </div>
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
          className={`flex flex-1 cursor-pointer flex-col justify-center rounded-2xl border-2 border-dashed px-4 py-2 transition-colors has-focus-visible:outline-3 has-focus-visible:outline-[#1f8f78] ${over ? "border-ink bg-sun/40" : "border-ink/30 hover:border-ink"}`}
        >
          <span className="font-bold">{value.icon ? "Change icon" : "Upload icon"}</span>
          <span className="text-sm">Tap or drop an image to make it 3D.</span>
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
      </div>
      {uploadError && (
        <p role="alert" className="mt-2 text-sm font-semibold text-[#b3230d]">
          {uploadError}
        </p>
      )}
      <div className="mt-2 flex justify-between text-sm font-semibold">
        <button type="button" onClick={onReplay} className="underline underline-offset-4">
          Replay 2D to 3D
        </button>
        {value.icon && (
          <button type="button" onClick={() => onChange({ ...value, icon: undefined })} className="underline underline-offset-4">
            Bring back the Junkie guy
          </button>
        )}
      </div>

      <label className="mt-2 block text-sm font-semibold">
        Public logo link (optional)
        <input
          className="mt-1 block w-full rounded-xl border-2 border-ink/20 bg-white px-3 py-2 text-base font-normal outline-none focus:border-ink"
          value={logo}
          onChange={(e) => setLogo(e.target.value)}
          placeholder="https://…/logo.png"
        />
        <span className="mt-1 block text-xs font-normal">
          Uploads stay on this device. The on-chain logo needs a link.
        </span>
      </label>

      <div className="flex flex-wrap items-end justify-between gap-x-4">
      <fieldset className="mt-3">
        <legend className="text-sm font-semibold">Paint</legend>
        <div className="mt-2 flex gap-2">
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
                className="block size-8 rounded-full border-2 border-ink/15 ring-ink ring-offset-2 ring-offset-cream transition-transform hover:scale-105 peer-checked:ring-3 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-6 peer-focus-visible:outline-[#1f8f78]"
                style={{ background: `linear-gradient(135deg, ${p.hull} 50%, ${p.trim} 50%)` }}
              />
              <span className="sr-only">{p.name}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-3 min-w-44 flex-1">
        <legend className="text-sm font-semibold">Side boosters</legend>
        <div className="mt-2 grid grid-cols-3 gap-1 rounded-2xl bg-ink/10 p-1">
          {([0, 2, 4] as const).map((n) => (
            <label key={n} className="cursor-pointer">
              <input
                type="radio"
                name="boosters"
                className="peer sr-only"
                checked={value.boosters === n}
                onChange={() => onChange({ ...value, boosters: n })}
              />
              <span className="block rounded-xl py-1.5 text-center text-sm font-semibold transition-colors hover:bg-white/60 peer-checked:bg-ink peer-checked:text-cream peer-focus-visible:outline-3 peer-focus-visible:outline-[#1f8f78]">
                {n === 0 ? "None" : n === 2 ? "Two" : "Four"}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      </div>
      </fieldset>

      <LaunchControls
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
