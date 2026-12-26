import { useNetwork } from "../useNetwork";

/*
 * A practice bonding curve using each launchpad's numbers: the virtual reserve and the amount
 * raised at graduation, with 1B supply. `fill` is how much of the goal is raised, 0..1.
 */
const SHAPE = { bnb: { raise: 15, phantom: 6 }, solana: { raise: 88.6, phantom: 32.3 } };

const W = 320;
const H = 104;
const px = (s: number) => 4 + s * (W - 8);

export function Curve({ ticker, fill, onTrade }: { ticker: string; fill: number; onTrade: (next: number) => void }) {
  const { id, coin } = useNetwork();
  const { raise, phantom } = SHAPE[id];
  const price = (s: number) => (phantom + raise * s) ** 2 / (phantom * 1e9);
  const py = (s: number) => H - 6 - (price(s) / price(1)) * (H - 14);
  const path = (to: number) =>
    Array.from({ length: 41 }, (_, i) => {
      const s = (i / 40) * to;
      return `${i ? "L" : "M"}${px(s).toFixed(1)} ${py(s).toFixed(1)}`;
    }).join(" ");
  const full = fill >= 1;
  const trade = (d: number) => onTrade(Math.round(Math.min(1, Math.max(0, fill + d)) * 100) / 100);
  const pct = Math.round(fill * 100);

  return (
    <div className="pointer-events-auto mt-5 w-full max-w-md rounded-3xl border border-white/10 bg-ink/85 p-4 text-white shadow-2xl backdrop-blur-md sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-display text-2xl leading-none text-sun">${ticker}</p>
        <p className="text-sm font-semibold tabular-nums">{price(fill).toFixed(10)} {coin}</p>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={`Bonding curve, ${pct}% filled`}>
        <path d={path(1)} fill="none" stroke="#f1f7e8" strokeOpacity=".28" strokeWidth="2" strokeDasharray="4 5" />
        <path d={`${path(fill)} L${px(fill)} ${H} L${px(0)} ${H} Z`} fill="#bfe23c" fillOpacity=".18" />
        <path d={path(fill)} fill="none" stroke="#bfe23c" strokeWidth="3" strokeLinecap="round" />
        <circle cx={px(fill)} cy={py(fill)} r="5" fill="#f1f7e8" stroke="#bfe23c" strokeWidth="3" />
      </svg>

      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full origin-left bg-sun transition-transform duration-500" style={{ transform: `scaleX(${fill})` }} />
      </div>
      <p className="mt-2 flex justify-between text-sm tabular-nums" aria-live="polite">
        <span>{full ? "Curve full, tank welded" : `${pct}% filled`}</span>
        <span>
          {(raise * fill).toFixed(1)} / {raise} {coin}
        </span>
      </p>

      <div className="mt-3 grid grid-cols-[2fr_1fr] gap-2">
        <button type="button" onClick={() => (full ? onTrade(0) : trade(0.14))} className="btn btn-primary !py-3 !text-base">
          {full ? "Start over" : "Buy and burn fuel"}
        </button>
        <button type="button" disabled={full || fill <= 0} onClick={() => trade(-0.09)} className="btn btn-plain !py-3 !text-base">
          Sell
        </button>
      </div>
      <p className="mt-2 text-center text-xs text-white/70">Pretend trades. No money moves.</p>
    </div>
  );
}
