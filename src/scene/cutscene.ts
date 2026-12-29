/*
 * The scroll-driven cut scenes. Each one lives between two chapters, so every
 * chapter still settles on its own directed shot and the copy stays readable.
 * Everything is a pure function of the scroll position: scroll back and it rewinds.
 */
import { clamp, smooth } from "../lib/track";

export type Scene = { from: number; to: number; kicker: string; title: (ticker: string) => string };

export const SCENES: Scene[] = [
  { from: 0.14, to: 0.86, kicker: "Scene 1 · Bullet time", title: (t) => `Meet $${t}` },
  { from: 1.42, to: 2.12, kicker: "Scene 2 · Engines", title: () => "Ignition" },
  { from: 2.2, to: 2.9, kicker: "Scene 3 · Barrel roll", title: () => "Break the clouds" },
  { from: 3.2, to: 3.85, kicker: "Scene 4 · Burn", title: () => "Fuel the curve" },
  { from: 5.12, to: 5.88, kicker: "Scene 5 · Hyperspace", title: () => "Warp to orbit" },
  { from: 6.14, to: 6.88, kicker: "Scene 6 · Final approach", title: () => "Moon landing" },
];

export type Shot = {
  /** Index of the scene on screen, or -1 */
  scene: number;
  /** How far the letterbox is closed, 0..1 */
  bars: number;
  theta: number;
  phi: number;
  /** Multiplies the camera distance */
  dist: number;
  fov: number;
  roll: number;
  /** Strength of the hyperspace streaks */
  warp: number;
  shake: number;
};

const TAU = Math.PI * 2;

export function shotAt(c: number): Shot {
  const shot: Shot = { scene: -1, bars: 0, theta: 0, phi: 0, dist: 1, fov: 0, roll: 0, warp: 0, shake: 0 };
  const i = SCENES.findIndex((s) => c > s.from && c < s.to);
  if (i < 0) return shot;
  const { from, to } = SCENES[i];
  const p = clamp((c - from) / (to - from));
  const turn = smooth(0, 1, p); // ends on a full revolution, which looks like none
  const bell = Math.sin(p * Math.PI);
  shot.scene = i;
  shot.bars = smooth(0, 0.18, p) * (1 - smooth(0.82, 1, p));
  switch (i) {
    case 0: // orbit all the way round the mascot, pushing in
      shot.theta = turn * TAU;
      shot.dist = 1 - bell * 0.3;
      shot.phi = bell * 0.1;
      break;
    case 1: // drop to the pad and dolly-zoom as the engines light
      shot.theta = -bell * 0.9;
      shot.phi = bell * 0.26;
      shot.dist = 1 - bell * 0.28;
      shot.fov = bell * 16;
      shot.shake = bell * 0.09;
      break;
    case 2:
      shot.roll = turn * TAU;
      shot.dist = 1 + bell * 0.25;
      shot.fov = bell * 8;
      shot.warp = bell * 0.3;
      break;
    case 3: // swing under the rocket to look up the exhaust
      shot.theta = bell * 1.5;
      shot.phi = bell * 0.3;
      shot.dist = 1 - bell * 0.18;
      shot.roll = -bell * 0.35;
      shot.shake = bell * 0.04;
      break;
    case 4:
      shot.warp = smooth(0.05, 0.4, p) * (1 - smooth(0.65, 0.98, p));
      shot.fov = bell * 24;
      shot.roll = bell * 0.45;
      shot.dist = 1 - bell * 0.12;
      shot.shake = bell * 0.05;
      break;
    case 5:
      shot.theta = -turn * TAU;
      shot.dist = 1 + bell * 0.45;
      shot.roll = bell * 0.22;
      break;
  }
  return shot;
}
