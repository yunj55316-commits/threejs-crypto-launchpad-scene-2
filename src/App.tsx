import { useCallback, useEffect, useRef, useState } from "react";
import { Color } from "three";
import { storeIcon } from "./brand/icon";
import { Logo } from "./brand/Logo";
import { Builder } from "./components/Builder";
import { Manifest } from "./components/Manifest";
import { launchLink, readLaunch, SAMPLES, type Launch } from "./lib/launch";
import { createScroll } from "./lib/scroll";
import { clamp, smooth, track } from "./lib/track";
import { createScene, type SceneHandle } from "./scene/createScene";

/* Sky at each chapter: [zenith, horizon] */
const SKY = [
  ["#1b272c", "#27433f"],
  ["#1b272c", "#23524a"],
  ["#1d3035", "#2c6e5d"],
  ["#173036", "#3b8a70"],
  ["#102329", "#1d5a50"],
  ["#0b181d", "#143b38"],
  ["#081115", "#10292a"],
  ["#0a1417", "#1f4a33"],
].map((pair) => pair.map((c) => new Color(c)));

const ALTITUDE = track([[0, 0], [1.7, 0], [2, 1], [3, 12], [4, 100], [5, 2000], [6, 180000], [7, 384400]]);

const STATIONS = [
  { c: 0, label: "Pad" },
  { c: 1, label: "Create" },
  { c: 2, label: "Ignition" },
  { c: 3, label: "Clouds" },
  { c: 6, label: "Orbit" },
  { c: 7, label: "Moon" },
];

const RULES = [
  {
    title: "Nobody boards early",
    body: "No presale and no insider round. The team buys on the same curve, at the same moment, as everyone else.",
    side: "left",
  },
  {
    title: "Every buy burns fuel",
    body: "A bonding curve sets the price. Each buy pushes it up, each sell pulls it down, and anyone can check the maths on-chain.",
    side: "right",
  },
  {
    title: "Then the tank gets welded shut",
    body: "When the curve fills, the funds move into a public liquidity pool and the pool tokens are burned. No one can drain it.",
    side: "left",
  },
];

const Words = ({ text }: { text: string }) => (
  <>
    {text.split(" ").map((w, i) => (
      <span key={i}>
        <span data-fx="word" data-i={i} className="inline-block origin-bottom-left">
          {w}
        </span>{" "}
      </span>
    ))}
  </>
);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function App() {
  const [own, setOwn] = useState<Launch>(readLaunch);
  const [flying, setFlying] = useState(0);
  const [count, setCount] = useState<number | null>(null);
  const [copied, setCopied] = useState<"idle" | "ok" | "failed">("idle");
  const [noGl, setNoGl] = useState(false);

  const canvas = useRef<HTMLCanvasElement>(null);
  const content = useRef<HTMLElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLDivElement>(null);
  const altitude = useRef<HTMLSpanElement>(null);
  const needle = useRef<HTMLSpanElement>(null);
  const scene = useRef<SceneHandle | null>(null);
  const scroll = useRef<ReturnType<typeof createScroll> | null>(null);
  const busy = useRef(false);

  const active = flying === 0 ? own : SAMPLES[flying - 1];
  const ticker = active.ticker || "?";

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const s = createScroll(content.current!, calm);
    scroll.current = s;
    const a = new Color();
    const b = new Color();

    const onFrame = (c: number) => {
      const i = Math.min(Math.floor(c), SKY.length - 2);
      const f = c - i;
      a.lerpColors(SKY[i][0], SKY[i + 1][0], f);
      b.lerpColors(SKY[i][1], SKY[i + 1][1], f);
      const el = shell.current!;
      el.style.setProperty("--sky-a", `#${a.getHexString()}`);
      el.style.setProperty("--sky-b", `#${b.getHexString()}`);

      const w = word.current!;
      const show = smooth(1.42, 1.62, c) * (1 - smooth(2.3, 2.6, c));
      w.style.opacity = String(show);
      w.style.visibility = show > 0.01 ? "visible" : "hidden";
      if (!calm) w.style.transform = `translate3d(0, ${(2 - c) * -16}vh, 0) scale(${0.86 + clamp((c - 1.4) / 1.2) * 0.3})`;

      altitude.current!.textContent = `${Math.round(ALTITUDE(c)).toLocaleString("en-US")} km`;
      const n = STATIONS.length - 1;
      let k = 0;
      while (k < n - 1 && c > STATIONS[k + 1].c) k++;
      const at = (k + clamp((c - STATIONS[k].c) / (STATIONS[k + 1].c - STATIONS[k].c))) / n;
      needle.current!.style.bottom = `${at * 100}%`;
    };

    let raf = 0;
    try {
      scene.current = createScene(canvas.current!, { chapter: s.chapter, onFrame, calm });
    } catch {
      setNoGl(true);
      const loop = () => {
        onFrame(s.chapter());
        raf = requestAnimationFrame(loop);
      };
      loop();
    }
    return () => {
      cancelAnimationFrame(raf);
      scene.current?.dispose();
      scene.current = null;
      s.dispose();
    };
  }, []);

  useEffect(() => {
    scene.current?.setLaunch(active);
  }, [active]);

  useEffect(() => storeIcon(own.icon), [own.icon]);

  const go = (c: number) => scroll.current?.glide(c, 1400);

  const ride = useCallback(async () => {
    const s = scroll.current;
    if (!s || busy.current) return;
    busy.current = true;
    (document.activeElement as HTMLElement | null)?.blur();
    if (s.chapter() > 3) window.scrollTo(0, 0);
    const ready = await s.glide(1.64, 1300);
    if (ready) {
      const mark = window.scrollY;
      let stayed = true;
      for (const n of [3, 2, 1]) {
        setCount(n);
        await wait(800);
        if (Math.abs(window.scrollY - mark) > 40) {
          stayed = false;
          break;
        }
      }
      setCount(null);
      if (stayed) await s.glide(7, 19000);
    }
    busy.current = false;
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(launchLink(active));
      setCopied("ok");
      setTimeout(() => setCopied("idle"), 2500);
    } catch {
      setCopied("failed");
    }
  };

  const big = count === null ? `$${ticker}` : String(count);

  return (
    <div ref={shell} className="sky relative text-white">
      <div aria-hidden className="sky-fill pointer-events-none fixed inset-x-0 top-0 h-lvh" />

      {/* Sits between the sky and the canvas, so the rocket flies in front of it */}
      <div
        ref={word}
        aria-hidden
        className="pointer-events-none invisible fixed inset-x-0 top-0 flex h-lvh items-center justify-center overflow-hidden"
      >
        <span
          className="font-display leading-none whitespace-nowrap text-sun/25"
          style={{ fontSize: `min(${count === null ? 104 / Math.max(3, big.length) : 60}vw, 78vh)` }}
        >
          {big}
        </span>
      </div>
      <p className="sr-only" role="status">
        {count === null ? "" : `Launch in ${count}`}
      </p>

      <canvas
        ref={canvas}
        aria-label={`3D badge and rocket for $${ticker}. Drag to look around.`}
        role="img"
        className="fixed inset-x-0 top-0 h-lvh w-full cursor-grab active:cursor-grabbing"
      />

      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-3 p-4 sm:px-8 sm:py-6">
        <button
          type="button"
          onClick={() => go(0)}
          className="pointer-events-auto flex items-center gap-2 rounded-full bg-ink/90 py-1.5 pr-5 pl-2 font-display text-xl leading-none text-sun transition-colors hover:bg-ink focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[var(--fg)]"
        >
          <Logo className="size-9" title="" />
          Crypto Junkie
        </button>
        <p className="rounded-full bg-cream px-4 py-2.5 text-base leading-5 font-semibold text-ink tabular-nums">
          <span className="sr-only">Altitude </span>
          <span ref={altitude}>0 km</span>
        </p>
      </header>

      {/* Flight path */}
      <nav aria-label="Flight path" className="fixed top-1/2 right-8 z-30 hidden h-[46vh] -translate-y-1/2 text-[var(--fg)] transition-colors duration-500 lg:block">
        <span aria-hidden className="absolute inset-y-0 right-[5px] w-0.5 rounded bg-current opacity-35" />
        <span
          ref={needle}
          aria-hidden
          className="absolute right-[-3px] z-10 size-[18px] translate-y-1/2 rounded-full border-4 border-cream bg-[#bfe23c]"
        />
        {STATIONS.map((s, i) => (
          <button
            key={s.label}
            type="button"
            onClick={() => go(s.c)}
            style={{ bottom: `${(i / (STATIONS.length - 1)) * 100}%` }}
            className="absolute right-0 flex translate-y-1/2 items-center gap-3 rounded-full py-1.5 pl-3 text-sm font-semibold hover:underline hover:underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-current"
          >
            {s.label}
            <span aria-hidden className="size-3 rounded-full bg-current" />
          </button>
        ))}
      </nav>

      <main ref={content} className="pointer-events-none relative z-20 overflow-x-clip">
        <section data-chapter className="chapter lg:justify-center lg:pb-28">
          <h1 className="max-w-[9ch] font-display text-[clamp(3rem,7vw,7.25rem)] leading-[0.95] text-sun [text-shadow:0_3px_0_#10191d,0_0_24px_rgba(16,25,29,.7)]">
            <Words text="Your coin comes alive" />
          </h1>
          <p data-fx="rise" className="mt-5 max-w-[27rem] text-lg leading-relaxed sm:mt-7 sm:text-xl">
            Add a name, a symbol and an icon. Watch your flat logo stand up into 3D, then ride it to the moon.
          </p>
          <div data-fx="rise" className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 sm:mt-8">
            <button type="button" onClick={() => go(1)} className="btn btn-primary">
              Create your token
            </button>
            <button type="button" onClick={() => scene.current?.replay()} className="btn btn-plain">
              Replay 2D to 3D
            </button>
            <p className="font-semibold">{noGl ? "3D needs WebGL, which is off here" : "Scroll to fly, drag to see the depth"}</p>
          </div>
        </section>

        <section data-chapter className="chapter pt-[42svh] lg:items-end lg:justify-center lg:pt-24 lg:pr-44">
          <Builder
            value={own}
            onChange={(l) => {
              setOwn(l);
              setFlying(0);
              setCopied("idle");
            }}
            onReplay={() => scene.current?.replay()}
            onLaunch={() => {
              setFlying(0);
              ride();
            }}
          />
        </section>

        <section data-chapter className="h-[170svh]">
          <h2 className="sr-only">Ignition</h2>
        </section>

        {RULES.map((r, i) => (
          <section
            key={r.title}
            data-chapter
            className={`chapter lg:min-h-[125svh] lg:justify-center ${i > 0 ? "text-white" : ""} ${r.side === "right" ? "lg:items-end lg:pr-44" : ""}`}
          >
            <div className="max-w-xl">
              <h2 className="font-display text-[clamp(2.9rem,6.6vw,6.5rem)] leading-[0.9]">
                <Words text={r.title} />
              </h2>
              <p data-fx={r.side === "right" ? "right" : "left"} className="mt-5 max-w-md text-lg leading-relaxed sm:text-xl">
                {r.body}
              </p>
            </div>
          </section>
        ))}

        <section data-chapter className="chapter lg:min-h-[125svh] pt-[42svh] text-white lg:items-end lg:justify-center lg:pt-24 lg:pr-44">
          <Manifest
            own={own}
            flying={flying}
            onFly={(i) => {
              setFlying(i);
              setCopied("idle");
            }}
          />
        </section>

        <section data-chapter className="flex min-h-[190svh] flex-col justify-end text-white">
          <div className="flex h-svh flex-col justify-start px-5 pt-24 sm:px-8 lg:px-[6vw] lg:pt-[17vh]">
            <h2 className="max-w-[9ch] font-display text-[clamp(3.2rem,7.6vw,7.5rem)] leading-[0.88] [overflow-wrap:anywhere]">
              <Words text={`$${ticker} has landed`} />
            </h2>
            <p data-fx="left" className="mt-5 max-w-md text-lg leading-relaxed">
              Your link carries the name, symbol, paint and boosters. Your icon stays on this device, so it is not in the link.
            </p>
            <div data-fx="rise" className="pointer-events-auto mt-6 flex flex-wrap gap-3 self-start">
              <button type="button" onClick={copy} className="btn btn-primary">
                {copied === "ok" ? "Link copied" : "Copy ride link"}
              </button>
              <button type="button" onClick={ride} className="btn btn-plain">
                Fly again
              </button>
            </div>
            {copied === "failed" && (
              <label className="pointer-events-auto mt-4 block max-w-md text-sm font-semibold">
                Copying is blocked here. Select the link instead:
                <input
                  readOnly
                  value={launchLink(active)}
                  onFocus={(e) => e.target.select()}
                  className="mt-1.5 w-full rounded-xl bg-cream px-3 py-2 text-ink"
                />
              </label>
            )}
            <p data-fx="rise" className="mt-5 max-w-sm text-sm leading-relaxed">
              Crypto Junkie is a concept demo. Nothing is sold here and none of it is financial advice.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
