import Lenis from "lenis";
import { clamp } from "./track";

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

type Fx = { el: HTMLElement; top: number; bottom: number; kind: string; delay: number };

/**
 * Owns everything scroll-related: which chapter we are in, how each [data-fx]
 * element is revealed, and the automatic ride to the moon.
 */
export function createScroll(root: HTMLElement, calm: boolean) {
  let anchors: number[] = [0];
  let items: Fx[] = [];
  let max = 0;
  let vh = window.innerHeight;
  let raf = 0;
  let rideStop: (() => void) | null = null;

  // Inertial wheel scrolling. Touch keeps its native feel, calm mode skips it.
  const lenis = calm ? null : new Lenis({ autoRaf: true, lerp: 0.085, wheelMultiplier: 0.95 });
  const jump = (y: number) => (lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : window.scrollTo(0, y));

  // offsetTop ignores transforms, so reveals never disturb their own measurement
  const topOf = (el: HTMLElement) => {
    let y = 0;
    for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
    return y;
  };

  const measure = () => {
    vh = window.innerHeight;
    max = Math.max(1, document.documentElement.scrollHeight - vh);
    anchors = [...root.querySelectorAll<HTMLElement>("[data-chapter]")].map((s) =>
      clamp(topOf(s) + s.offsetHeight / 2 - vh / 2, 0, max),
    );
    anchors[0] = 0;
    anchors[anchors.length - 1] = max;
    items = [...root.querySelectorAll<HTMLElement>("[data-fx]")].map((el) => {
      const top = topOf(el);
      return { el, top, bottom: top + el.offsetHeight, kind: el.dataset.fx || "rise", delay: Number(el.dataset.i ?? 0) };
    });
    paint();
  };

  const paint = () => {
    raf = 0;
    const settle = window.innerWidth < 1024 ? 0.94 : 0.66;
    const y = window.scrollY;
    for (const f of items) {
      const span = vh * 0.26;
      const done = f.top < vh ? 0 : Math.min(f.top - vh * settle + f.delay * vh * 0.035, max - 2);
      const enter = f.top < vh ? 1 : easeOut(clamp((y - done + span) / span));
      // Copy that is still on screen at the very end of the page never leaves
      const leave = f.bottom > max + vh * 0.05 ? 0 : clamp((y + vh * (f.el.tagName === "FORM" ? 0.34 : 0.22) - f.bottom) / (vh * 0.16));
      const inv = 1 - enter;
      f.el.style.opacity = String(enter * (1 - leave));
      if (calm || f.kind === "fade") continue;
      const out = -leave * 46;
      f.el.style.transform =
        enter === 1 && leave === 0
          ? "none"
          : f.kind === "word"
            ? `translate3d(0, ${inv * 90 + out}px, 0) rotate(${inv * 9 - leave * 4}deg)`
            : f.kind === "left"
              ? `translate3d(${inv * -120}px, ${out}px, 0)`
              : f.kind === "right"
                ? `translate3d(${inv * 140}px, ${out}px, 0) rotate(${inv * 4}deg)`
                : `translate3d(0, ${inv * 70 + out}px, 0)`;
    }
  };
  const onScroll = () => {
    raf ||= requestAnimationFrame(paint);
  };

  const ro = new ResizeObserver(measure);
  ro.observe(root);
  window.addEventListener("resize", measure);
  window.addEventListener("scroll", onScroll, { passive: true });
  measure();

  const chapter = () => {
    const y = window.scrollY;
    for (let i = 0; i < anchors.length - 1; i++)
      if (y < anchors[i + 1]) return i + clamp((y - anchors[i]) / (anchors[i + 1] - anchors[i]));
    return anchors.length - 1;
  };

  const yOf = (c: number) => {
    const i = Math.min(Math.floor(c), anchors.length - 2);
    return anchors[i] + (anchors[i + 1] - anchors[i]) * (c - i);
  };

  /** Glide to a chapter. Any user input hands control straight back. */
  const glide = (c: number, ms: number) =>
    new Promise<boolean>((resolve) => {
      rideStop?.();
      const from = window.scrollY;
      const start = performance.now();
      let id = 0;
      const finish = (ok: boolean) => {
        cancelAnimationFrame(id);
        inputs.forEach((e) => window.removeEventListener(e, cancel));
        rideStop = null;
        resolve(ok);
      };
      const cancel = () => finish(false);
      const inputs = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
      inputs.forEach((e) => window.addEventListener(e, cancel, { passive: true }));
      rideStop = cancel;
      if (calm) {
        jump(yOf(c));
        finish(true);
        return;
      }
      const tick = (now: number) => {
        const t = clamp((now - start) / ms);
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        jump(from + (yOf(c) - from) * e);
        if (t < 1) id = requestAnimationFrame(tick);
        else finish(true);
      };
      id = requestAnimationFrame(tick);
    });

  return {
    chapter,
    glide,
    jump,
    dispose() {
      rideStop?.();
      lenis?.destroy();
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", onScroll);
    },
  };
}
