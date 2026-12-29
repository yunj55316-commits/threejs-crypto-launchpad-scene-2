/* The chart's controls: view switch, toolbar, price alerts and the ticker tape. */
import { useState, type ReactNode } from "react";
import type { Candle, Coin, Timeframe } from "./data";
import { money, percent } from "./data";
import type { ChartStyle, Mode } from "./scene";

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

const ICONS = {
  chart: "M7 3v4m0 8v6M5 7h4v8H5zM17 3v6m0 7v5m-2-12h4v7h-4z",
  curve: "M3 20c9 0 12-4 18-16M3 4v16h18",
  galaxy: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM3 15c-2-3 3-8 9-9s11 1 9 4-6 8-12 8c-3 0-5-1-6-3Z",
  area: "M3 20V14l5-5 4 3 8-8v16z",
  trend: "M3 17c4 0 4-7 8-7s4 4 10-4",
  orbit: "M20 12a8 8 0 1 1-3-6.2M20 3v4h-4",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  bell: "M6 16V10a6 6 0 0 1 12 0v6l2 2H4zM10 21h4",
  focus: "M4 9V4h5M20 9V4h-5M4 15v5h5m11-5v5h-5",
};

const VIEWS: { id: Mode; label: string }[] = [
  { id: "chart", label: "Chart" },
  { id: "curve", label: "Curve" },
  { id: "galaxy", label: "Galaxy" },
];

export function ViewSwitch({ mode, onMode }: { mode: Mode; onMode: (m: Mode) => void }) {
  const at = VIEWS.findIndex((v) => v.id === mode);
  return (
    <div role="group" aria-label="View" className="relative grid grid-cols-3 rounded-full border border-white/15 bg-ink/90 p-1 shadow-[0_0_24px_-8px_#7b5cff]">
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-full bg-gradient-to-r from-sun to-[#3ee6c1] shadow-[0_0_18px_-2px_#bfe23c] transition-transform duration-300 ease-[cubic-bezier(.3,1.3,.5,1)]"
        style={{ width: "calc((100% - 0.5rem) / 3)", transform: `translateX(${at * 100}%)` }}
      />
      {VIEWS.map((v) => (
        <button
          key={v.id}
          type="button"
          aria-pressed={mode === v.id}
          onClick={() => onMode(v.id)}
          className={`relative flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-sun ${mode === v.id ? "text-ink" : "text-white/75 hover:text-white"}`}
        >
          <Icon d={ICONS[v.id]} />
          {v.label}
        </button>
      ))}
    </div>
  );
}

function Tool({ icon, label, on, onClick }: { icon: keyof typeof ICONS; label: string; on?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      data-magnetic
      title={label}
      aria-label={label}
      aria-pressed={on}
      onClick={onClick}
      className={`grid size-8 max-sm:size-7 shrink-0 place-items-center rounded-xl border transition-[background-color,box-shadow,translate] focus-visible:outline-2 focus-visible:outline-sun ${
        on ? "border-sun bg-sun/15 text-sun shadow-[0_0_16px_-3px_#bfe23c]" : "border-white/10 text-white/70 hover:border-white/30 hover:bg-white/10 hover:text-white"
      }`}
    >
      <Icon d={ICONS[icon]} />
    </button>
  );
}

const Group = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} className="flex items-center gap-0.5 rounded-2xl border border-white/12 bg-ink/90 p-1">
    {children}
  </div>
);

export type Alert = { price: number; above: boolean };
const KEY = "cj-alerts";
export const loadAlerts = (): Record<string, Alert> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
};
export const saveAlerts = (a: Record<string, Alert>) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* storage blocked: the alert still lasts for this visit */
  }
};

function AlertForm({ coin, alert, onSet, onClose }: { coin: Coin; alert?: Alert; onSet: (a: Alert | null) => void; onClose: () => void }) {
  const [value, setValue] = useState(() => (alert?.price ?? coin.priceUsd * 1.05).toPrecision(4));
  const price = Number(value);
  return (
    <form
      className="panel pop-in absolute bottom-full z-10 mb-2 w-64 p-3 text-xs"
      onSubmit={(e) => {
        e.preventDefault();
        if (!(price > 0) || !coin.priceUsd) return;
        onSet({ price, above: price >= coin.priceUsd });
        onClose();
      }}
    >
      <label className="font-bold">
        Alert me when ${coin.symbol} reaches (USD)
        <input autoFocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="mt-1 w-full rounded-lg border border-white/20 bg-black/40 px-2 py-1.5 text-sm outline-none focus:border-sun" />
      </label>
      <p className="mt-1 text-white/60">Now {money(coin.priceUsd)}. Alerts only fire while the charts are open.</p>
      <div className="mt-2 flex gap-2">
        <button type="submit" disabled={!coin.priceUsd} className="flex-1 rounded-full bg-sun py-1.5 font-bold text-ink disabled:opacity-40">
          Set alert
        </button>
        {alert && (
          <button
            type="button"
            className="rounded-full bg-white/10 px-3 font-bold"
            onClick={() => {
              onSet(null);
              onClose();
            }}
          >
            Remove
          </button>
        )}
      </div>
    </form>
  );
}

export function Toolbar(props: {
  mode: Mode;
  frames: readonly { id: Timeframe }[];
  frame: Timeframe;
  onFrame: (f: Timeframe) => void;
  style: ChartStyle;
  onStyle: (s: ChartStyle) => void;
  trend: boolean;
  onTrend: () => void;
  orbit: boolean;
  onOrbit: () => void;
  focus: boolean;
  onFocus: () => void;
  onSnapshot: () => void;
  coin: Coin | null;
  alert?: Alert;
  onAlert: (a: Alert | null) => void;
}) {
  const [asking, setAsking] = useState(false);
  const chart = props.mode === "chart";
  return (
    <div className="relative flex max-w-full flex-wrap items-center justify-center gap-1.5">
      {asking && props.coin && <AlertForm key={props.coin.address} coin={props.coin} alert={props.alert} onSet={props.onAlert} onClose={() => setAsking(false)} />}
      {chart && (
        <Group label="Candle size">
          {props.frames.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={props.frame === f.id}
              onClick={() => props.onFrame(f.id)}
              className={`h-8 max-sm:h-7 rounded-xl px-2.5 max-sm:px-2 text-xs font-bold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-sun ${props.frame === f.id ? "bg-sun text-ink" : "text-white/70 hover:bg-white/10 hover:text-white"}`}
            >
              {f.id}
            </button>
          ))}
        </Group>
      )}
      <Group label="Chart tools">
        {chart && (
          <>
            <Tool icon="chart" label="Candles" on={props.style === "candles"} onClick={() => props.onStyle("candles")} />
            <Tool icon="area" label="Area" on={props.style === "area"} onClick={() => props.onStyle("area")} />
            <Tool icon="trend" label="Trend line (EMA)" on={props.trend} onClick={props.onTrend} />
            <span aria-hidden className="mx-0.5 h-5 w-px bg-white/15" />
          </>
        )}
        <Tool icon="orbit" label="Cinematic orbit (O)" on={props.orbit} onClick={props.onOrbit} />
        <Tool icon="focus" label="Focus mode (F)" on={props.focus} onClick={props.onFocus} />
        <Tool icon="camera" label="Save a picture" onClick={props.onSnapshot} />
        <Tool icon="bell" label="Price alert" on={!!props.alert} onClick={() => setAsking((a) => !a)} />
      </Group>
    </div>
  );
}

/** Open, high, low, close and volume of the latest candle. */
export function Stats({ candle }: { candle?: Candle }) {
  if (!candle) return null;
  const change = candle.o ? ((candle.c - candle.o) / candle.o) * 100 : 0;
  return (
    <p className="flex max-w-full gap-3 overflow-hidden rounded-full bg-ink/80 px-3 py-0.5 text-xs whitespace-nowrap tabular-nums max-sm:gap-2 max-sm:hidden [@media(max-height:560px)]:hidden">
      {(["o", "h", "l", "c", "v"] as const).map((k) => (
        <span key={k} className={k === "v" ? "max-sm:hidden" : ""}>
          <span className="text-white/45 uppercase">{k} </span>
          {money(candle[k])}
        </span>
      ))}
      <span className={change >= 0 ? "text-sun" : "text-[#ff8fa0]"}>{percent(change)}</span>
    </p>
  );
}

export function TickerTape({ coins, onPick }: { coins: Coin[]; onPick: (address: string) => void }) {
  if (coins.length < 4) return null;
  const row = (copy: boolean) => (
    <ul aria-hidden={copy || undefined} className="flex shrink-0">
      {coins.map((c) => (
        <li key={c.address}>
          <button type="button" tabIndex={copy ? -1 : 0} onClick={() => onPick(c.address)} className="flex items-center gap-1.5 px-4 py-1 text-xs whitespace-nowrap tabular-nums hover:bg-white/10">
            <b>${c.symbol}</b>
            <span className="text-white/60">{money(c.marketCap)}</span>
            {c.graduated ? (
              <span className={c.change24h > 0.05 ? "text-sun" : c.change24h < -0.05 ? "text-[#ff8fa0]" : "text-white/50"}>
                {c.change24h > 0.05 ? "▲" : c.change24h < -0.05 ? "▼" : "•"} {percent(c.change24h)}
              </span>
            ) : (
              <span className="text-[#ffc42b]">{Math.round(c.progress * 100)}% curve</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="ticker pointer-events-auto shrink-0 overflow-hidden rounded-full border border-white/12 bg-ink/90 motion-reduce:overflow-x-auto max-sm:hidden [@media(max-height:560px)]:hidden">
      <div className="ticker-run flex w-max">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
