import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { formatUnits, getAddress, parseEther, parseUnits, type Address, type Hash } from "viem";
import { ZERO, type Token } from "../market/chain";
import { readableError } from "../launch/factory";
import { useSession } from "../wallet/session";
import { executeTrade, minimumOut, quoteBuy, quoteSell, readBalances, readCurve, Unconfirmed, type Balances, type CurveState } from "./curve";

/* One trade at a time per token. Kept outside React so switching tokens cannot lose a pending trade. */
type Job = { busy: boolean; text: string; hash?: Hash; failed?: boolean };
const jobs = new Map<Address, Job>();
const listeners = new Set<() => void>();
const setJob = (token: Address, job: Job | null) => {
  if (job) jobs.set(token, job);
  else jobs.delete(token);
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

const SLIPPAGE = [100, 300, 500, 1000];
/** BNB held back for gas when spending the whole balance */
const GAS_RESERVE = parseEther("0.002");

export const amountText = (v: bigint, decimals = 18) => {
  const n = Number(formatUnits(v, decimals));
  return n >= 1000 ? n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 }) : String(Number(n.toPrecision(4)));
};

const parse = (s: string, decimals: number) => {
  try {
    return /^\d*\.?\d*$/.test(s) && Number(s) > 0 ? parseUnits(s, decimals) : 0n;
  } catch {
    return 0n;
  }
};

const soft = "rounded-lg bg-white/10 py-1 text-xs font-bold hover:bg-white/20 disabled:opacity-50";

export function TradePanel({
  token,
  warnings,
  onTraded,
}: {
  token: Token;
  warnings: string[];
  onTraded: (side: "buy" | "sell") => void;
}) {
  const { address, connected, walletProvider, connect } = useSession();
  const account = connected && address ? getAddress(address) : undefined;
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [input, setInput] = useState("");
  const [slippage, setSlippage] = useState(300);
  const [curve, setCurve] = useState<CurveState | null>(null);
  const [balances, setBalances] = useState<Balances | null>(null);
  const [accepted, setAccepted] = useState(false);
  const job = useSyncExternalStore(subscribe, () => jobs.get(token.address));

  const native = token.quote === ZERO;
  const inDecimals = side === "buy" ? token.quoteDecimals : 18;
  const inSymbol = side === "buy" ? token.quoteSymbol : token.symbol;
  const amount = parse(input, inDecimals);

  const refresh = useCallback(async () => {
    try {
      const [c, b] = await Promise.all([readCurve(token, account), account ? readBalances(token, account) : null]);
      setCurve(c);
      setBalances(b);
    } catch {
      /* the next beat tries again */
    }
  }, [token.address, token.curve, account]);

  useEffect(() => {
    if (token.graduated) return;
    setBalances(null);
    void refresh();
    const timer = window.setInterval(() => !document.hidden && void refresh(), 6_000);
    return () => clearInterval(timer);
  }, [refresh, token.graduated]);

  if (token.graduated || (curve && !curve.open))
    return (
      <div className="rounded-xl bg-white/6 p-3 text-sm">
        <p className="font-bold">The bonding curve is complete</p>
        <p className="mt-1 text-xs text-white/70">${token.symbol} now trades on PancakeSwap. In-app trading covers tokens still on the curve.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <a className="btn btn-primary !px-4 !py-2 !text-xs" href={`https://genius.fun/token/${token.address}`} target="_blank" rel="noopener noreferrer">
            Trade on Genius ↗
          </a>
          <a
            className="btn btn-plain !px-4 !py-2 !text-xs"
            href={`https://pancakeswap.finance/swap?chain=bsc&outputCurrency=${token.address}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            PancakeSwap ↗
          </a>
        </div>
      </div>
    );

  const quote = curve && amount ? (side === "buy" ? quoteBuy(curve, amount) : quoteSell(curve, amount)) : null;
  const balance = balances ? (side === "buy" ? balances.quote : balances.tokens) : null;
  const short = balance !== null && amount > balance;
  const noGas = !!balances && balances.bnb === 0n;
  const snipe = side === "buy" && curve ? Number(curve.snipe) / 100 : 0;
  const tax = curve ? Number(side === "buy" ? curve.buyFee + curve.buyTax : curve.sellFee + curve.sellTax) / 100 : 0;
  const outText = quote ? amountText(quote.out, side === "buy" ? 18 : token.quoteDecimals) : "0";
  const outSymbol = side === "buy" ? token.symbol : token.quoteSymbol;

  const fraction = (percent: number) => {
    if (balance === null) return;
    let v = (balance * BigInt(percent)) / 100n;
    if (side === "buy" && native && v > balance - GAS_RESERVE) v = balance > GAS_RESERVE ? balance - GAS_RESERVE : 0n;
    setInput(formatUnits(v, inDecimals));
  };

  const submit = async () => {
    if (!account || !walletProvider || !quote || !quote.out || jobs.get(token.address)) return;
    const step = (text: string) => setJob(token.address, { busy: true, text });
    step("Preparing…");
    try {
      const hash = await executeTrade({
        provider: walletProvider,
        account,
        token,
        side,
        amount,
        minOut: minimumOut(side, amount, quote, slippage),
        onStep: step,
      });
      setJob(token.address, { busy: false, text: side === "buy" ? `Bought $${token.symbol} 🚀` : `Sold $${token.symbol}`, hash });
      setInput("");
      onTraded(side);
    } catch (e) {
      if (e instanceof Unconfirmed) setJob(token.address, { busy: false, text: e.message, hash: e.hash, failed: true });
      else {
        const message = readableError(e);
        setJob(token.address, {
          busy: false,
          failed: true,
          text: /slippage/i.test(message) ? "The price moved past your slippage limit. Nothing was traded." : message,
        });
      }
    }
    void refresh();
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/8 p-1" role="group" aria-label="Buy or sell">
        {(["buy", "sell"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={side === s}
            onClick={() => {
              setSide(s);
              setInput("");
            }}
            className={`rounded-lg py-1.5 text-sm font-bold capitalize ${side === s ? (s === "buy" ? "bg-sun text-ink" : "bg-[#ff5d73] text-ink") : "hover:bg-white/10"}`}
          >
            {s}
          </button>
        ))}
      </div>

      <label className="mt-2 block text-xs text-white/60" htmlFor="trade-amount">
        <span className="flex justify-between">
          <span>You {side === "buy" ? "pay" : "sell"}</span>
          {balance !== null && (
            <span className="tabular-nums">
              Balance {amountText(balance, inDecimals)} {inSymbol}
            </span>
          )}
        </span>
      </label>
      <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/15 bg-ink/80 px-3 focus-within:border-sun">
        <input
          id="trade-amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.0"
          value={input}
          onChange={(e) => setInput(e.target.value.replace(",", "."))}
          className="min-w-0 flex-1 bg-transparent py-2 text-lg font-bold tabular-nums outline-none"
        />
        <span className="max-w-20 truncate text-sm font-bold">{inSymbol}</span>
      </div>
      <div className="mt-1 grid grid-cols-4 gap-1">
        {side === "buy" && native
          ? ["0.01", "0.05", "0.1", "0.5"].map((v) => (
              <button key={v} type="button" className={soft} onClick={() => setInput(v)}>
                {v}
              </button>
            ))
          : [25, 50, 75, 100].map((p) => (
              <button key={p} type="button" disabled={balance === null} className={soft} onClick={() => fraction(p)}>
                {p === 100 ? "Max" : `${p}%`}
              </button>
            ))}
      </div>

      <dl className="mt-2 space-y-0.5 text-xs tabular-nums">
        <div className="flex justify-between text-sm">
          <dt className="text-white/60">You get about</dt>
          <dd className="font-bold">
            {outText} {outSymbol}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-white/60">Price impact</dt>
          <dd className={quote && quote.impact > 0.1 ? "font-bold text-[#ff8fa0]" : ""}>{quote ? `${(quote.impact * 100).toFixed(2)}%` : "–"}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-white/60">Trade fee (platform + creator)</dt>
          <dd>{curve ? `${tax}%` : "–"}</dd>
        </div>
      </dl>
      {snipe > 0 && <p className="mt-1 text-xs font-semibold text-[#ffc42b]">Anti-sniper fee is {snipe}% right now. It falls away within seconds.</p>}

      <div className="mt-2 flex items-center gap-1" role="group" aria-label="Slippage limit">
        <span className="mr-auto text-xs text-white/60">Slippage</span>
        {SLIPPAGE.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={slippage === s}
            onClick={() => setSlippage(s)}
            className={`rounded-md px-1.5 py-0.5 text-xs font-bold ${slippage === s ? "bg-white text-ink" : "bg-white/10"}`}
          >
            {s / 100}%
          </button>
        ))}
      </div>

      {warnings.length > 0 && (
        <label className="mt-2 flex items-start gap-2 text-xs font-semibold">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5" />I read the look-alike warning and still want to trade.
        </label>
      )}

      {!connected ? (
        <button type="button" className="btn btn-primary mt-2 w-full !py-3 !text-sm" onClick={connect}>
          Connect wallet to trade
        </button>
      ) : (
        <button
          type="button"
          className="btn btn-primary mt-2 w-full !py-3 !text-sm disabled:opacity-50"
          disabled={!walletProvider || !quote?.out || short || noGas || !!job || (warnings.length > 0 && !accepted)}
          onClick={() => void submit()}
        >
          {job?.busy ? "Working…" : noGas ? "You need BNB for gas" : short ? `Not enough ${inSymbol}` : `${side === "buy" ? "Buy" : "Sell"} $${token.symbol}`}
        </button>
      )}

      {job && (
        <div role="status" className={`mt-2 rounded-xl px-3 py-2 text-xs font-semibold ${job.failed ? "bg-[#ff5d73]/20" : "bg-sun/15"}`}>
          <p>{job.text}</p>
          <p className="mt-1 flex gap-3">
            {job.hash && (
              <a className="underline" href={`https://bscscan.com/tx/${job.hash}`} target="_blank" rel="noopener noreferrer">
                View on BscScan
              </a>
            )}
            {!job.busy && (
              <button type="button" className="underline" onClick={() => setJob(token.address, null)}>
                Dismiss
              </button>
            )}
          </p>
        </div>
      )}
      <p className="mt-2 text-[0.7rem] text-white/45">Real funds. Your wallet signs every trade. Meme tokens can go to zero.</p>
    </div>
  );
}
