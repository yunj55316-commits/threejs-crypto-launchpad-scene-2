import { useEffect, useRef, useState } from "react";
import { isAddress } from "viem";
import { Logo } from "../brand/Logo";
import { isTelegramLink, TELEGRAM_URL } from "../config";
import type { LaunchRecord, Live } from "../launch/factory";
import { launchLink, type Launch } from "../lib/launch";

const card = "flex w-full items-center gap-3 rounded-2xl border-2 border-ink/15 bg-white p-3 text-left transition hover:-translate-y-0.5 hover:border-ink";
const off = "flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-ink/20 p-3 text-left opacity-60";

function Action({ icon, title, text, href, onClick }: { icon: string; title: string; text: string; href?: string; onClick?: () => void }) {
  const body = (
    <>
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-sun text-2xl">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-lg leading-tight font-bold">{title}</span>
        <span className="block text-sm leading-snug text-ink/70">{text}</span>
      </span>
    </>
  );
  if (href)
    return (
      <a className={card} href={href} target="_blank" rel="noreferrer">
        {body}
      </a>
    );
  if (onClick)
    return (
      <button type="button" className={card} onClick={onClick}>
        {body}
      </button>
    );
  return <div className={off}>{body}</div>;
}

/** The popup: launch, trade, add liquidity, join Telegram and spread the word. */
export function Hub({
  token,
  record,
  live,
  onLaunch,
  onClose,
}: {
  token: Launch;
  record: LaunchRecord | null;
  live: Live | null;
  onLaunch: () => void;
  onClose: () => void;
}) {
  const [pasted, setPasted] = useState("");
  const [pick, setPick] = useState(0);
  const [copied, setCopied] = useState("");
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  const typed = pasted.trim();
  const address = typed ? (isAddress(typed) ? typed : "") : (record?.address ?? "");
  // We only know the curve's state for the visitor's own launch
  const stillOnCurve = !typed && !!record && !live?.graduated;

  const telegram = isTelegramLink(TELEGRAM_URL) ? TELEGRAM_URL : "";
  const link = launchLink(token);
  const contract = record ? `\nContract: ${record.address}` : "";
  const join = telegram ? `\nJoin us: ${telegram}` : "";
  const posts = [
    {
      label: record ? "We're live" : "Coming soon",
      text: record
        ? `🚀 $${record.ticker} (${record.name}) is live on BNB Chain!\nFair launch on a bonding curve, no presale.${contract}${join}`
        : `👀 $${token.ticker} (${token.name}) is warming up on the launch pad.\nCome meet the little guy in 3D before lift-off.${join}`,
    },
    {
      label: "Meet the mascot",
      text: `🤖 This coin walks, talks and rides a rocket to the moon.\nSay hi to $${token.ticker} on Crypto Junkie.${join}`,
    },
    {
      label: "How it works",
      text: `🛠 Launch your own token in 3 steps: connect, sign, launch.\nNo presale. At 15 BNB the curve graduates to PancakeSwap and that starting liquidity is locked.${join}`,
    },
  ];
  const post = `${posts[pick].text}\nCrypto is risky. Always check the contract address.`;
  const share = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(post)}`;

  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied("failed");
    }
    setTimeout(() => setCopied(""), 2500);
  };

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/70 p-3 backdrop-blur-sm sm:items-center"
      onClick={onClose}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="hub-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="pop max-h-full w-full max-w-lg overflow-y-auto rounded-[2rem] bg-cream text-ink shadow-2xl outline-none"
      >
        <div className="relative flex items-center gap-3 bg-ink p-5 text-white">
          <Logo icon={token.icon} ticker={token.ticker} className="size-16 shrink-0" title="" />
          <div className="min-w-0 flex-1">
            <h2 id="hub-title" className="font-display text-3xl leading-none text-sun">
              Let's go, ${token.ticker}
            </h2>
            <p className="mt-1.5 text-sm">Launch it, trade it, grow it and bring your people.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="self-start text-3xl leading-none">
            ×
          </button>
        </div>

        <div className="space-y-2 p-4 sm:p-5">
          <Action
            icon="🚀"
            title="Launch"
            text="Create your token on BNB Chain. 0.002 BNB plus gas."
            onClick={onLaunch}
          />
          <Action
            icon="💱"
            title="Trade"
            text={address ? "Buy or sell on the token's Genius.fun page." : "Launch first, or paste a token address below."}
            href={address ? `https://genius.fun/token/${address}` : undefined}
          />
          <Action
            icon="💧"
            title="Add liquidity"
            text={
              !address
                ? "Opens after graduation. Paste a token address below."
                : stillOnCurve
                  ? "Locked until your curve graduates at 15 BNB."
                  : "PancakeSwap pools. Works for graduated tokens only."
            }
            href={address && !stillOnCurve ? "https://pancakeswap.finance/liquidity/pools?chain=bsc" : undefined}
          />

          <label className="block pt-1 text-sm font-semibold">
            Token contract address
            <span className="mt-1 flex gap-2">
              <input
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder={record?.address ?? "0x…"}
                spellCheck={false}
                className="min-w-0 flex-1 rounded-xl border-2 border-ink/20 bg-white px-3 py-2 font-mono text-sm outline-none focus:border-ink"
              />
              <button type="button" disabled={!address} onClick={() => copy("address", address)} className="rounded-xl bg-ink px-3 text-cream disabled:opacity-40">
                {copied === "address" ? "Copied" : "Copy"}
              </button>
            </span>
          </label>
          {typed && !address && <p className="text-sm font-semibold text-[#b3230d]">That is not a valid contract address.</p>}

          <div className="!mt-4 rounded-2xl bg-[#229ed9] p-4 text-white">
            <p className="text-lg font-bold">Join the crew on Telegram</p>
            <p className="text-sm">Launch alerts, memes and first word on new tokens.</p>
            {telegram ? (
              <a href={telegram} target="_blank" rel="noreferrer" className="mt-3 block rounded-full bg-white py-3 text-center font-bold text-ink">
                Join Telegram
              </a>
            ) : (
              <p className="mt-3 rounded-full bg-white/25 py-3 text-center font-bold">Group link coming soon</p>
            )}
          </div>

          <div className="!mt-4">
            <p className="font-bold">Promote it</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {posts.map((p, i) => (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={pick === i}
                  onClick={() => setPick(i)}
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold ${pick === i ? "bg-ink text-cream" : "bg-ink/10"}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <p className="mt-2 rounded-2xl bg-white p-3 text-sm whitespace-pre-line [overflow-wrap:anywhere]">{post}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <a href={share} target="_blank" rel="noreferrer" className="rounded-full bg-sun py-3 text-center font-bold">
                Share on Telegram
              </a>
              <button type="button" onClick={() => copy("post", `${post}\n${link}`)} className="rounded-full bg-ink py-3 font-bold text-cream">
                {copied === "post" ? "Copied" : "Copy post"}
              </button>
            </div>
            {copied === "failed" && <p className="mt-2 text-sm font-semibold">Copying is blocked here. Select the text instead.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
