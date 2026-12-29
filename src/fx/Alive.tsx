import { useEffect, useRef } from "react";
import { sfx } from "./sound";

type Spark = { x: number; y: number; vx: number; vy: number; life: number; size: number; color: string; coin: boolean };

const COLORS = ["#bfe23c", "#ffc42b", "#7b5cff", "#3ee6c1", "#ff9fc4"];

/*
 * The page-wide living layer: a comet trail behind the mouse, a burst of sparks
 * on every tap, and buttons that lean towards the cursor.
 */
export function Alive() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = canvas.current!;
    const g = el.getContext("2d")!;
    const sparks: Spark[] = [];
    let raf = 0;
    let magnet: HTMLElement | null = null;

    const resize = () => {
      const r = Math.min(2, window.devicePixelRatio);
      el.width = window.innerWidth * r;
      el.height = window.innerHeight * r;
      g.setTransform(r, 0, 0, r, 0, 0);
    };

    const draw = () => {
      g.clearRect(0, 0, window.innerWidth, window.innerHeight);
      g.globalCompositeOperation = "lighter";
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= 0.022;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.95;
        s.vy = s.vy * 0.95 + (s.coin ? 0.28 : 0.015);
        g.globalAlpha = Math.min(1, s.life * 1.4);
        g.fillStyle = s.color;
        g.beginPath();
        // Coins flip as they fall
        if (s.coin) g.ellipse(s.x, s.y, Math.max(0.6, Math.abs(Math.cos(s.life * 14)) * s.size), s.size, 0, 0, Math.PI * 2);
        else g.arc(s.x, s.y, s.size * s.life, 0, Math.PI * 2);
        g.fill();
      }
      raf = sparks.length ? requestAnimationFrame(draw) : 0;
    };
    const wake = () => (raf ||= requestAnimationFrame(draw));

    const add = (s: Spark) => {
      if (sparks.length > 260) sparks.shift();
      sparks.push(s);
    };

    const release = () => {
      if (magnet) magnet.style.translate = "";
      magnet = null;
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      add({
        x: e.clientX,
        y: e.clientY,
        vx: (Math.random() - 0.5) * 1.2,
        vy: (Math.random() - 0.5) * 1.2,
        life: 0.55,
        size: 2 + Math.random() * 2.5,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        coin: false,
      });
      wake();
      const next = (e.target as Element | null)?.closest?.<HTMLElement>(".btn, [data-magnetic]") ?? null;
      if (next !== magnet) release();
      magnet = next;
      if (magnet) {
        const r = magnet.getBoundingClientRect();
        magnet.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.14}px ${(e.clientY - r.top - r.height / 2) * 0.24}px`;
      }
    };

    const onDown = (e: PointerEvent) => {
      const button = (e.target as Element | null)?.closest?.("button, a, summary, [role=option]");
      if (button) sfx.tap();
      const n = button ? 18 : 10;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
        const v = 2 + Math.random() * 5;
        const coin = !!button && i % 3 === 0;
        add({
          x: e.clientX,
          y: e.clientY,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - (coin ? 4 : 0),
          life: 0.8 + Math.random() * 0.3,
          size: coin ? 5 : 2 + Math.random() * 3,
          color: coin ? "#ffc42b" : COLORS[i % COLORS.length],
          coin,
        });
      }
      wake();
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, true);
    document.documentElement.addEventListener("pointerleave", release);
    return () => {
      cancelAnimationFrame(raf);
      release();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown, true);
      document.documentElement.removeEventListener("pointerleave", release);
    };
  }, []);

  return <canvas ref={canvas} aria-hidden className="pointer-events-none fixed inset-0 z-[70] h-full w-full" />;
}
