import { Logo } from "../brand/Logo";
import type { Launch } from "../lib/launch";
import { ECONOMICS, moodOf, type LaunchRecord, type Live } from "../launch/factory";
import { useNetwork } from "../useNetwork";

const num = (n: number, digits = 0) => n.toLocaleString("en-US", { maximumFractionDigits: digits });
const link = "font-semibold underline underline-offset-4";

/** The token's passport, handed out when it reaches the moon. */
export function Profile({
  token,
  record,
  live,
  className = "",
}: {
  token: Launch;
  record: LaunchRecord | null;
  live: Live | null;
  className?: string;
}) {
  const supply = live?.supply ?? ECONOMICS.supply;
  const net = useNetwork();
  // Share of supply that seeds the DEX pool at graduation
  const pool = net.id === "bnb" ? (ECONOMICS.inPool / ECONOMICS.supply) * 100 : 21.1;
  return (
    <section aria-label="Token profile" className={`pointer-events-auto w-80 max-w-full rounded-3xl bg-ink/90 p-4 text-sm text-white shadow-2xl ${className}`}>
      <div className="flex items-center gap-3">
        <Logo icon={token.icon} ticker={token.ticker} className="size-14 shrink-0" title="" />
        <div className="min-w-0">
          <p className="truncate text-lg leading-tight font-bold">{token.name || "Unnamed"}</p>
          <p className="font-display text-xl leading-none text-sun">${token.ticker}</p>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 [&_dd]:text-right [&_dd]:font-semibold [&_dt]:text-white/65">
        <dt>Status</dt>
        <dd>{record ? (live?.graduated ? `On ${net.dex}` : `Live on ${net.name}`) : "Not launched yet"}</dd>
        <dt>Mood</dt>
        <dd>{record ? moodOf(live) : "Dreaming"}</dd>
        <dt>Total supply</dt>
        <dd>{num(supply)}</dd>
        {live && (
          <>
            <dt>Left on curve</dt>
            <dd>{num(live.left)}</dd>
          </>
        )}
      </dl>
      <div className="mt-3 flex h-2.5 overflow-hidden rounded-full" aria-hidden>
        <span className="bg-sun" style={{ width: `${100 - pool}%` }} />
        <span className="bg-[#1f8f78]" style={{ width: `${pool}%` }} />
      </div>
      <p className="mt-1 flex justify-between text-xs text-white/65">
        <span>Bonding curve {(100 - pool).toFixed(1)}%</span>
        <span>Liquidity pool {pool.toFixed(1)}%</span>
      </p>
      {record ? (
        <>
          {live && !live.graduated && (
            <p className="mt-3">
              Raised <strong>{num(live.raised, 4)}</strong> of {num(live.goal)} {live.quote} ({num(live.progress * 100, 2)}%)
            </p>
          )}
          <p className="mt-2 text-xs break-all text-white/65">{record.address}</p>
          <p className="mt-2 flex gap-4">
            <a className={link} href={net.tradeUrl(record.address)} target="_blank" rel="noreferrer">
              Trade
            </a>
            <a className={link} href={net.tokenUrl(record.address)} target="_blank" rel="noreferrer">
              {net.explorer}
            </a>
          </p>
        </>
      ) : (
        <p className="mt-3 text-xs text-white/65">Standard supply. Launch to get a contract address and live data.</p>
      )}
    </section>
  );
}
