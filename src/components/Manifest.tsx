import { paintOf, SAMPLES, type Launch } from "../lib/launch";

export function Manifest({
  own,
  flying,
  onFly,
}: {
  own: Launch;
  flying: number;
  onFly: (i: number) => void;
}) {
  const rows = [own, ...SAMPLES];
  return (
    <div className="w-full max-w-xl">
      <div data-fx="right" className="pointer-events-auto overflow-hidden rounded-[1.75rem] bg-[#142126] p-2">
        <h2 className="px-4 pt-5 font-display text-[clamp(2.1rem,4vw,3.6rem)] leading-[0.95] text-white">
          Try someone else's rocket
        </h2>
        <p className="px-4 pt-3 pb-4 leading-relaxed">
          Pick a launch and your rocket changes livery in mid-flight. The other four are samples made up for this demo.
        </p>
        <ul>
        {rows.map((l, i) => {
          const p = paintOf(l.paint);
          const on = flying === i;
          return (
            <li key={i}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onFly(i)}
                className={`flex w-full items-center gap-4 rounded-[1.35rem] px-3 py-2.5 text-left transition-colors focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-sun ${
                  on ? "bg-cream text-ink" : "text-white hover:bg-white/10"
                }`}
              >
                {l.icon ? (
                  <img src={l.icon} alt="" className="size-10 shrink-0 rounded-full" />
                ) : (
                  <span
                    aria-hidden
                    className="size-10 shrink-0 rounded-full"
                    style={{ background: `linear-gradient(135deg, ${p.hull} 50%, ${p.trim} 50%)` }}
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg leading-tight font-semibold">{l.name || "Unnamed"}</span>
                  <span className="block text-sm">{i === 0 ? "Your rocket" : "Sample launch"}</span>
                </span>
                <span className="font-display text-xl">${l.ticker || "?"}</span>
              </button>
            </li>
          );
        })}
        </ul>
      </div>
    </div>
  );
}
