const CANDLES = [
  { x: 3, y: 11, h: 8, delay: "0s" },
  { x: 9, y: 8, h: 9, delay: "-0.5s" },
  { x: 15, y: 10, h: 7, delay: "-1.1s" },
  { x: 21, y: 4, h: 11, delay: "-0.8s" },
];

/* The way into the charts: a neon-edged button with a little market breathing inside it. */
export function ChartsButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" data-magnetic onClick={onClick} aria-label="Open the charts" title="Live 3D charts" className="charts-btn pointer-events-auto">
      <span className="charts-btn-face">
        <svg viewBox="0 0 26 24" aria-hidden className="h-5 w-[1.35rem]">
          {CANDLES.map((c, i) => (
            <g key={c.x} className="candle" style={{ animationDelay: c.delay }} fill={i === 2 ? "#ff5d73" : "#bfe23c"}>
              <rect x={c.x + 1.4} y={c.y - 3} width="1.2" height={c.h + 6} rx="0.6" />
              <rect x={c.x} y={c.y} width="4" height={c.h} rx="1.2" />
            </g>
          ))}
        </svg>
        <span className="max-sm:hidden">Charts</span>
        <span aria-hidden className="live-dot max-[420px]:hidden" />
      </span>
    </button>
  );
}
