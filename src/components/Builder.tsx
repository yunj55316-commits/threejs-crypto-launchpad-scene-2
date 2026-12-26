import { useRef, useState } from "react";
import { cleanTicker, PAINTS, type Launch } from "../lib/launch";

const field =
  "mt-1.5 block w-full rounded-2xl border-2 border-ink/20 bg-white px-4 py-3 text-lg font-semibold text-ink outline-none transition-colors placeholder:text-ink/50 hover:border-ink/40 focus:border-ink";

export function Builder({
  value,
  onChange,
  onLaunch,
}: {
  value: Launch;
  onChange: (l: Launch) => void;
  onLaunch: () => void;
}) {
  const [error, setError] = useState(false);
  const ticker = useRef<HTMLInputElement>(null);

  return (
    <form
      data-fx="right"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!value.ticker) {
          setError(true);
          ticker.current?.focus();
          return;
        }
        onLaunch();
      }}
      className="pointer-events-auto w-full max-w-md rounded-[2rem] bg-cream p-6 text-ink shadow-[0_30px_60px_-24px_rgba(20,24,72,.45)] sm:p-8"
    >
      <h2 className="font-display text-4xl leading-none sm:text-5xl">Build your rocket</h2>

      <div className="mt-6 grid grid-cols-[1.5fr_1fr] gap-3">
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
          Ticker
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
          Add a ticker of 1 to 6 letters or numbers, then launch.
        </p>
      )}

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold">Paint</legend>
        <div className="mt-2 flex gap-2.5">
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
                className="block size-12 rounded-full border-2 border-ink/15 ring-ink ring-offset-2 ring-offset-cream transition-transform hover:scale-105 peer-checked:ring-3 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-6 peer-focus-visible:outline-[#2459d6]"
                style={{ background: `linear-gradient(135deg, ${p.hull} 50%, ${p.trim} 50%)` }}
              />
              <span className="sr-only">{p.name}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-5">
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
              <span className="block rounded-xl py-2.5 text-center font-semibold transition-colors hover:bg-white/60 peer-checked:bg-ink peer-checked:text-cream peer-focus-visible:outline-3 peer-focus-visible:outline-[#2459d6]">
                {n === 0 ? "None" : n === 2 ? "Two" : "Four"}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <button type="submit" className="btn btn-primary mt-7 w-full text-xl">
        Launch {value.ticker ? `$${value.ticker}` : "it"}
      </button>
      <p className="mt-3 text-center text-sm">Simulated flight. No wallet, no real tokens.</p>
    </form>
  );
}
