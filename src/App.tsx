import { useCallback, useEffect, useRef, useState } from "react";
import { Color } from "three";
import { storeIcon } from "./brand/icon";
import { Logo } from "./brand/Logo";
import { Builder } from "./components/Builder";
import { hush, speak } from "./lib/voice";
import { Profile } from "./components/Profile";
import { aliveToken, readLive, type LaunchRecord, type Live } from "./launch/factory";
import { Curve } from "./components/Curve";
import { Manifest } from "./components/Manifest";
import { findCurve } from "./launch/chain";
import { WalletButton } from "./wallet/WalletButton";
import { ChartsButton } from "./components/ChartsButton";
import { Cinema, type CinemaHandle } from "./components/Cinema";
import { CommandPalette, type Command } from "./components/CommandPalette";
import { Alive } from "./fx/Alive";
import { sfx } from "./fx/sound";
import { Market } from "./market/Market";
import { toggleWatch, watched } from "./market/data";
import { launchLink, readLaunch, SAMPLES, type Launch } from "./lib/launch";
import { createScroll } from "./lib/scroll";
import { clamp, smooth, track } from "./lib/track";
import { createScene, type SceneHandle } from "./scene/createScene";

/* Sky at each chapter: [zenith, horizon] */
const SKY = [
  ["#07071c", "#1a1747"],
  ["#090a24", "#16345a"],
  ["#141240", "#3b2a78"],
  ["#1a1650", "#2c5f8f"],
  ["#10143c", "#1d4a68"],
  ["#090d28", "#152c4c"],
  ["#050718", "#0e1a35"],
  ["#060a1c", "#1b2f4a"],
].map((pair) => pair.map((c) => new Color(c)));

const ALTITUDE = track([[0, 0], [1.7, 0], [2, 1], [3, 12], [4, 100], [5, 2000], [6, 180000], [7, 384400]]);

const STATIONS = [
  { c: 0, label: "Create" },
  { c: 1, label: "Meet" },
  { c: 2, label: "Ignition" },
  { c: 3, label: "Clouds" },
  { c: 4, label: "Fuel" },
  { c: 6, label: "Orbit" },
  { c: 7, label: "Moon" },
];

const RULES = [
  {
    title: "Nobody boards early",
    body: "No presale. All 1,000,000,000 tokens are minted into the curve. For the first 15 seconds most buyers pay a steep, fast-falling anti-sniper fee; the creator is exempt.",
    side: "left",
  },
  {
    title: "Every buy burns fuel",
    body: "A bonding curve sets the price. Each buy pushes it up, each sell pulls it down, and anyone can check the maths on-chain.",
    side: "right",
  },
  {
    title: "Then the tank gets welded shut",
    body: "At 15 BNB the curve is complete. The funds and the reserved tokens move into a PancakeSwap pool whose position is locked for good.",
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

/* "#market" or "#market/0x…" opens the market, so a chart can be shared as a link */
const marketFromHash = () => /^#market(?:\/(0x[0-9a-fA-F]{40}))?$/.exec(window.location.hash);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function App() {
  const [own, setOwn] = useState<Launch>(readLaunch);
  const [flying, setFlying] = useState(0);
  const [count, setCount] = useState<number | null>(null);
  const [copied, setCopied] = useState<"idle" | "ok" | "failed">("idle");
  const [noGl, setNoGl] = useState(false);
  const [fill, setFill] = useState(0.22);
  const [ready, setReady] = useState(false);
  const [record, setRecord] = useState<LaunchRecord | null>(aliveToken.get);
  const [live, setLive] = useState<Live | null>(null);
  const [voice, setVoice] = useState(() => {
    try {
      return localStorage.getItem("cj-voice") !== "off";
    } catch {
      return true;
    }
  });
  const [passport, setPassport] = useState(false);
  const [market, setMarket] = useState<{ token?: string } | null>(() => {
    const m = marketFromHash();
    return m ? { token: m[1] } : null;
  });
  const [summon, setSummon] = useState(0);
  const frame = useRef({ x: 0, y: 64, w: window.innerWidth, h: window.innerHeight - 64 });
  const bubble = useRef<HTMLDivElement>(null);
  const voiceOn = useRef(voice);
  voiceOn.current = voice;
  const tapped = useRef(0);

  const canvas = useRef<HTMLCanvasElement>(null);
  const content = useRef<HTMLElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLDivElement>(null);
  const altitude = useRef<HTMLSpanElement>(null);
  const needle = useRef<HTMLSpanElement>(null);
  const progress = useRef<HTMLDivElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  const gauge = useRef<HTMLDivElement>(null);
  const percent = useRef<HTMLSpanElement>(null);
  const sky = useRef<[string, string]>(["#1b272c", "#27433f"]);
  const scene = useRef<SceneHandle | null>(null);
  const scroll = useRef<ReturnType<typeof createScroll> | null>(null);
  const busy = useRef(false);
  const cinema = useRef<CinemaHandle>(null);
  const [film, setFilm] = useState(false);
  const [palette, setPalette] = useState(false);

  const active = flying === 0 ? own : SAMPLES[flying - 1];
  const ticker = active.ticker || "?";
  const tickerRef = useRef(ticker);
  tickerRef.current = ticker;

  const matches = record && record.name === active.name.trim() && record.ticker === active.ticker ? record : null;

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const s = createScroll(content.current!, calm);
    scroll.current = s;
    const a = new Color();
    const b = new Color();

    const onFrame = (c: number) => {
      cinema.current?.update(c, tickerRef.current);
      const i = Math.min(Math.floor(c), SKY.length - 2);
      const f = c - i;
      a.lerpColors(SKY[i][0], SKY[i + 1][0], f);
      b.lerpColors(SKY[i][1], SKY[i + 1][1], f);
      const el = shell.current!;
      sky.current = [`#${a.getHexString()}`, `#${b.getHexString()}`];
      el.style.setProperty("--sky-a", sky.current[0]);
      el.style.setProperty("--sky-b", sky.current[1]);

      progress.current!.style.transform = `scaleX(${clamp(c / 7)})`;
      const h = hud.current!;
      const lit = smooth(1.7, 1.9, c) * (1 - smooth(2.3, 2.55, c));
      h.style.opacity = String(lit);
      h.style.visibility = lit > 0.01 ? "visible" : "hidden";
      const power = Math.round(smooth(1.68, 2.2, c) * 100);
      gauge.current!.style.transform = `scaleX(${power / 100})`;
      percent.current!.textContent = `${power}%`;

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
      scene.current = createScene(canvas.current!, {
        chapter: s.chapter,
        frame: () => frame.current,
        onFrame,
        calm,
        bubble: bubble.current,
        onSay: (text) => {
          // A line that follows a tap is an answer, so it is spoken right away
          if (voiceOn.current) speak(text, Date.now() - tapped.current < 600);
        },
      });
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
    const onHash = () => {
      const m = marketFromHash();
      setMarket(m ? { token: m[1] } : null);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    scene.current?.setPaused(!!market);
    if (market) hush();
  }, [market]);

  const closeMarket = useCallback(() => {
    if (marketFromHash()) history.replaceState(null, "", window.location.pathname + window.location.search);
    setMarket(null);
  }, []);

  // Where the create card sits decides where the 3D hero is drawn
  useEffect(() => {
    const card = document.getElementById("create-card")!;
    const measure = () => {
      // offsets ignore the reveal transforms and the current scroll position
      let x = 0;
      let y = 0;
      for (let n: HTMLElement | null = card; n; n = n.offsetParent as HTMLElement | null) {
        x += n.offsetLeft;
        y += n.offsetTop;
      }
      const W = document.documentElement.clientWidth;
      const H = window.innerHeight;
      const mini = card.dataset.view === "mini";
      const top = H < 500 ? 56 : 72;
      // A side panel on wide or landscape screens, a bottom dock otherwise
      frame.current = mini
        ? { x: 0, y: top, w: W, h: H - top - 80 }
        : card.offsetWidth < W * 0.6
          ? { x: 0, y: top, w: x, h: H - top - 8 }
          : { x: 0, y: top - 8, w: W, h: Math.max(150, y - top + 8) };
    };
    const ro = new ResizeObserver(measure);
    ro.observe(card);
    ro.observe(content.current!);
    const view = new MutationObserver(() => {
      measure();
      // Lets the scroll reveals re-measure the card
      window.dispatchEvent(new Event("resize"));
    });
    view.observe(card, { attributes: true, attributeFilter: ["data-view"] });
    window.addEventListener("resize", measure);
    measure();
    return () => {
      ro.disconnect();
      view.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  useEffect(() => {
    scene.current?.setLaunch(active);
  }, [active]);

  // The token's heartbeat: watch its real bonding curve and react to trades
  useEffect(() => {
    setLive(null);
    if (!matches) return;
    let stopped = false;
    let timer = 0;
    let curve: `0x${string}` | undefined;
    let last: number | null = null;
    const beat = async () => {
      try {
        curve ??= await findCurve(matches.address);
        if (curve) {
          const next = await readLive(curve);
          if (stopped) return;
          setLive(next);
          if (last !== null && next.progress !== last) {
            scene.current?.react(next.progress > last ? "buy" : "sell");
            (next.progress > last ? sfx.buy : sfx.sell)();
            if (next.progress > last) scene.current?.boost(0.8);
          }
          last = next.progress;
        }
      } catch {
        /* a missed beat: try again shortly */
      }
      if (!stopped) timer = window.setTimeout(beat, 10_000);
    };
    void beat();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [matches?.address]);

  useEffect(() => {
    scene.current?.setMood({ progress: matches ? (live?.progress ?? 0) : 0, live: !!matches });
  }, [matches, live]);

  const adopt = (r: LaunchRecord, keepArt: boolean) => {
    aliveToken.set(r);
    // Your own launch is tracked on the market from the start
    if (!watched().some((a) => a.toLowerCase() === r.address.toLowerCase())) toggleWatch(r.address);
    setRecord(r);
    setFlying(0);
    setOwn((o) => ({ ...o, name: r.name, ticker: r.ticker, icon: keepArt ? o.icon : undefined }));
  };

  useEffect(() => {
    const tap = () => (tapped.current = Date.now());
    window.addEventListener("pointerup", tap, true);
    return () => window.removeEventListener("pointerup", tap, true);
  }, []);

  useEffect(() => storeIcon(own.icon), [own.icon]);
  useEffect(() => setReady(true), []);

  const go = (c: number) => {
    if (c === 0) setSummon((n) => n + 1);
    return scroll.current?.glide(c, 1400);
  };

  const ride = useCallback(async () => {
    const s = scroll.current;
    if (!s || busy.current) return;
    busy.current = true;
    (document.activeElement as HTMLElement | null)?.blur();
    if (s.chapter() > 3) s.jump(0);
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
      if (stayed) {
        scene.current?.boost(1.2);
        await s.glide(7, 24000);
      }
    }
    busy.current = false;
  }, []);

  /* The whole flight, hands free, start to finish */
  const playFilm = useCallback(async () => {
    const s = scroll.current;
    if (!s || busy.current) return;
    busy.current = true;
    (document.activeElement as HTMLElement | null)?.blur();
    setFilm(true);
    s.jump(0);
    scene.current?.boost(0.6);
    await wait(400);
    await s.glide(7, 44000);
    setFilm(false);
    busy.current = false;
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((o) => !o);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const toggleSound = () => {
    if (voice) hush();
    else speak("Hi! It's me. Good to have you here.", true);
    try {
      localStorage.setItem("cj-voice", voice ? "off" : "on");
    } catch {
      /* storage blocked */
    }
    setVoice(!voice);
  };

  // Leaving the market first, so the flight is actually on screen
  const fly = (run: () => void) => () => {
    closeMarket();
    window.setTimeout(run, 60);
  };
  const commands: Command[] = [
    { id: "film", icon: "🎬", label: "Play the 3D film", hint: "All six cut scenes", run: fly(() => void playFilm()) },
    { id: "charts", icon: "📊", label: "Open charts", hint: "Live 3D candlesticks", run: () => setMarket({}) },
    { id: "create", icon: "✨", label: "Create a token", hint: "Back to the launch card", run: fly(() => void go(0)) },
    { id: "launch", icon: "🚀", label: "Countdown and lift off", hint: "Ride to the moon", run: fly(() => void ride()) },
    ...STATIONS.slice(1).map((s) => ({ id: s.label, icon: "📍", label: `Go to ${s.label}`, hint: "Flight path", run: fly(() => void go(s.c)) })),
    { id: "poke", icon: "👉", label: "Poke the mascot", hint: "It will answer", run: () => scene.current?.react("poke") },
    { id: "boost", icon: "🔥", label: "Fire the boosters", hint: "Just for fun", run: () => scene.current?.boost(1.5) },
    { id: "sound", icon: voice ? "🔇" : "🔊", label: voice ? "Sound off" : "Sound on", hint: "Voice and effects", run: toggleSound },
  ];

  const trade = (next: number) => {
    if (next !== fill) (next > fill ? sfx.buy : sfx.sell)();
    if (next > fill) scene.current?.boost(next >= 1 ? 1.5 : 0.7);
    setFill(next);
  };

  const postcard = async () => {
    const blob = await scene.current?.snapshot(sky.current, `$${ticker} has landed`);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${ticker.toLowerCase()}-on-the-moon.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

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
        className={`fixed inset-x-0 top-0 h-lvh w-full cursor-grab transition-opacity duration-1000 active:cursor-grabbing ${ready ? "opacity-100" : "opacity-0"}`}
      />

      {/* Keeps the header readable when the badge or clouds pass under it */}
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[25] h-28 bg-gradient-to-b from-ink/80 to-transparent" />
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-40 h-1">
        <div ref={progress} className="h-full origin-left bg-sun" style={{ transform: "scaleX(0)" }} />
      </div>

      <div ref={hud} aria-hidden className="pointer-events-none invisible fixed inset-x-0 bottom-8 z-30 mx-auto w-[min(22rem,calc(100%-2.5rem))] rounded-3xl bg-ink/85 p-4 opacity-0">
        <p className="flex items-baseline justify-between">
          <span className="font-display text-2xl leading-none text-sun">Ignition</span>
          <span ref={percent} className="font-semibold tabular-nums">0%</span>
        </p>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10">
          <div ref={gauge} className="h-full origin-left bg-gradient-to-r from-[#1f8f78] to-sun" style={{ transform: "scaleX(0)" }} />
        </div>
        <p className="mt-2 text-sm">Keep scrolling to lift off</p>
      </div>

      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-3 p-4 max-[420px]:gap-1 max-[420px]:p-2 sm:px-8 sm:py-6">
        <button
          type="button"
          onClick={() => go(0)}
          className="pointer-events-auto flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-ink/90 py-1.5 pr-3 pl-1.5 font-display text-base max-[420px]:text-sm sm:pr-5 sm:pl-2 sm:text-xl leading-none text-sun transition-colors hover:bg-ink focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[var(--fg)]"
        >
          <Logo className="size-7 sm:size-9" title="" />
          Crypto Junkie
        </button>
        <div className="flex items-center justify-end gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void playFilm()}
            aria-label="Play the 3D film"
            title="Play the 3D film"
            className="pointer-events-auto rounded-full bg-ink/90 px-3 py-2 text-xs leading-5 font-bold whitespace-nowrap text-white hover:bg-ink max-[520px]:hidden sm:py-2.5 sm:text-sm"
          >
            <span aria-hidden>🎬</span>
            <span className="max-xl:hidden"> Film</span>
          </button>
          <ChartsButton onClick={() => setMarket({})} />
          <button
            type="button"
            onClick={() => setPalette(true)}
            aria-label="Quick actions"
            title="Quick actions (Ctrl K)"
            className="pointer-events-auto rounded-full bg-ink/90 px-3 py-2 text-xs leading-5 font-bold text-white hover:bg-ink max-sm:hidden sm:py-2.5 sm:text-sm"
          >
            <span aria-hidden>⌘</span>
            <span aria-hidden className="max-xl:hidden"> K</span>
          </button>
          <WalletButton
            onLaunch={() => {
              setFlying(0);
              go(0);
            }}
          />
          <button
            type="button"
            aria-pressed={voice}
            onClick={toggleSound}
            title={voice ? "Sound on" : "Sound off"}
            aria-label="Sound and mascot voice"
            className="pointer-events-auto rounded-full bg-ink/90 px-3 py-2 text-xs leading-5 font-bold text-white hover:bg-ink sm:py-2.5 sm:text-sm"
          >
            <span aria-hidden>{voice ? "🔊" : "🔇"}</span>
          </button>
          <p className="hidden rounded-full bg-cream px-4 py-2.5 text-base leading-5 font-semibold text-ink tabular-nums sm:block">
            <span className="sr-only">Altitude </span>
            <span ref={altitude}>0 km</span>
          </p>
        </div>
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

      {/* What the living token is saying */}
      <div
        ref={bubble}
        role="status"
        className="pointer-events-none fixed top-0 left-0 z-[15] w-max max-w-[13rem] rounded-2xl bg-cream px-3.5 py-2 text-center text-sm font-bold text-ink opacity-0 shadow-xl transition-opacity duration-300"
      />
      <Cinema ref={cinema} film={film} onStop={() => setFilm(false)} />
      {market && <Market initial={market.token} onClose={closeMarket} />}
      <CommandPalette open={palette} onClose={() => setPalette(false)} commands={commands} />
      <Alive />
      {passport && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/60 p-3 lg:hidden" onClick={() => setPassport(false)}>
          <div onClick={(e) => e.stopPropagation()} className="max-h-full overflow-y-auto">
            <Profile token={active} record={matches} live={live} />
            <button type="button" onClick={() => setPassport(false)} className="btn btn-plain mt-2 w-full">
              Close
            </button>
          </div>
        </div>
      )}

      <main ref={content} className="pointer-events-none relative z-20 overflow-x-clip">
        <section data-chapter className="chapter hero-chapter items-center px-2.5 pt-20 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-2.5 lg:items-end lg:justify-center lg:pb-4 lg:pl-4 lg:pr-36">
          <Builder
            summon={summon}
            value={own}
            record={record && record.name === own.name.trim() && record.ticker === own.ticker ? record : null}
            onChange={(l) => {
              setOwn(l);
              setFlying(0);
              setCopied("idle");
            }}
            onTestFlight={() => void ride()}
            onLaunched={async (r) => {
              adopt(r, r.ticker === own.ticker);
              scene.current?.react("born");
              await wait(2500);
              void ride();
            }}
          />
        </section>

        <section data-chapter className="chapter lg:justify-center lg:pb-28">
          <div className="relative isolate">
          <span aria-hidden data-fx="fade" className="scrim" />
          <h2 className="max-w-[9ch] font-display text-[clamp(3rem,7vw,7.25rem)] leading-[0.95] text-sun [text-shadow:0_3px_0_#0b0e22,0_0_32px_rgba(123,92,255,.7)]">
            <Words text="Your coin comes alive" />
          </h2>
          <p data-fx="rise" className="mt-5 max-w-[27rem] text-lg leading-relaxed sm:mt-7 sm:text-xl">
            Give your meme coin a face, a voice and a rocket. Pick a name and icon, watch it spring to life in 3D, then launch it on BNB Chain, trade it and rally your crew on Telegram.
          </p>
          <div data-fx="rise" className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 sm:mt-8">
            <button type="button" onClick={() => go(0)} className="btn btn-primary">
              Create your token
            </button>
            <button type="button" onClick={() => setMarket({})} className="btn btn-plain">
              Trending in 3D
            </button>
            <button type="button" onClick={() => void playFilm()} className="btn btn-plain">
              🎬 Watch the film
            </button>
            <button type="button" onClick={() => scene.current?.replay()} className="btn btn-plain">
              Replay 2D to 3D
            </button>
            <p className="font-semibold">{noGl ? "3D needs WebGL, which is off here" : "Scroll to fly, drag to see the depth"}</p>
          </div>
          </div>
        </section>

        <section data-chapter className="h-[170svh]">
          <h2 className="sr-only">Ignition</h2>
        </section>

        {RULES.map((r, i) => (
          <section
            key={r.title}
            data-chapter
            className={`chapter lg:min-h-[135svh] lg:justify-center ${r.side === "right" ? "lg:items-end lg:pr-44" : ""}`}
          >
            <div className="relative isolate w-full max-w-xl">
              <span aria-hidden data-fx="fade" className="scrim" />
              <h2 className={`font-display leading-[0.95] ${i === 1 ? "text-[clamp(2.6rem,5vw,4.5rem)]" : "text-[clamp(2.9rem,6.6vw,6.5rem)]"}`}>
                <Words text={r.title} />
              </h2>
              <p data-fx={r.side === "right" ? "right" : "left"} className="mt-4 max-w-md text-lg leading-relaxed sm:text-xl">
                {r.body}
              </p>
              {i === 1 && (
                <div data-fx="rise">
                  <Curve ticker={ticker} fill={fill} onTrade={trade} />
                </div>
              )}
              {i === 2 && (
                <p data-fx="rise" className="mt-5 inline-flex items-center gap-3 rounded-full bg-ink/85 py-2.5 pr-5 pl-3 font-semibold">
                  <span aria-hidden className={`size-3 rounded-full ${fill >= 1 ? "bg-sun" : "bg-[#ffc42b]"}`} />
                  {fill >= 1 ? "Your demo tank is welded shut" : `Your demo curve is ${Math.round(fill * 100)}% full`}
                </p>
              )}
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
          <div className="relative flex h-svh flex-col justify-start px-5 pt-24 sm:px-8 lg:px-[6vw] lg:pt-[17vh]">
            <h2 className="max-w-[9ch] font-display text-[clamp(3.2rem,7.6vw,7.5rem)] leading-[0.88] [overflow-wrap:anywhere]">
              <Words text={`$${ticker} has landed`} />
            </h2>
            <p data-fx="left" className="mt-5 max-w-md text-lg leading-relaxed">
              Your link carries the name, symbol, paint and boosters. Your image is pinned to IPFS but is not part of the link.
            </p>
            <div data-fx="rise" className="pointer-events-auto mt-6 flex flex-wrap gap-3 self-start">
              <button type="button" onClick={copy} className="btn btn-primary">
                {copied === "ok" ? "Link copied" : "Copy ride link"}
              </button>
              <button type="button" onClick={ride} className="btn btn-plain">
                Fly again
              </button>
              <button type="button" onClick={() => setPassport(true)} className="btn btn-plain lg:hidden">
                Token profile
              </button>
              {!noGl && (
                <button type="button" onClick={postcard} className="btn btn-plain">
                  Save postcard
                </button>
              )}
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
            <p data-fx="rise" className="mt-5 max-w-sm text-sm leading-relaxed [text-shadow:0_1px_3px_#0b0e22,0_0_12px_#0b0e22]">
              Launching creates a real token on BNB Chain and cannot be undone. None of this is financial advice.
            </p>
            <Profile token={active} record={matches} live={live} className="mt-8 hidden self-end lg:absolute lg:top-28 lg:right-40 lg:mt-0 lg:block" />
          </div>
        </section>
      </main>
    </div>
  );
}
