/*
 * The token's life: where it walks during each chapter, what it says, and how it
 * reacts to clicks and trades.
 */
import * as THREE from "three";
import { smooth } from "../lib/track";
import { createCritter, type Act } from "./critter";
import { MOON_R, MOON_TOP, MOON_Y } from "./world";

export type Mood = { progress: number; live: boolean };
type Stage = "pad" | "ride" | "moon";

const DECK = 2.65;
const DECK_R = 1.36;

export function createAlive(
  scene: THREE.Scene,
  rocket: THREE.Object3D,
  opts: { calm: boolean; bubble: HTMLElement | null; onSay: (text: string) => void },
) {
  const critter = createCritter();
  scene.add(critter.group);

  // A walkway around the rocket
  const deck = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: "#cfd9d2", roughness: 0.4, metalness: 0.5 });
  const floor = new THREE.Mesh(new THREE.TorusGeometry(DECK_R, 0.15, 8, 64), metal);
  floor.rotation.x = Math.PI / 2;
  floor.scale.z = 0.3;
  floor.position.y = DECK - 0.05;
  floor.castShadow = true;
  deck.add(floor);
  for (let i = 0; i < 4; i++) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.07), metal);
    const a = (i / 4) * Math.PI * 2;
    strut.position.set(Math.cos(a) * 1.07, DECK - 0.07, Math.sin(a) * 1.07);
    strut.rotation.y = -a;
    deck.add(strut);
  }
  rocket.add(deck);

  let symbol = "?";
  let mood: Mood = { progress: 0, live: false };
  let stage: Stage = "pad";
  let react: { act: Act; left: number; total: number } | null = null;
  let talk = 2.5;
  let showing = 0;
  let line = 0;
  let talking = 0;
  let art: string | undefined;
  let painted = false;
  let still = 0;
  const lastLook = new THREE.Vector2();

  const say = (text: string) => {
    showing = 4.2;
    talking = 1.8;
    talk = 7;
    if (opts.bubble) opts.bubble.textContent = text;
    opts.onSay(text);
  };

  const lines = (): string[] => {
    const pct = `${Math.round(mood.progress * 100)}%`;
    const own = mood.live
      ? [mood.progress >= 1 ? "I graduated! PancakeSwap, here I am." : `My curve is ${pct} full. Keep me fed!`, "I'm really on BNB Chain now."]
      : [];
    const by: Record<Stage, string[]> = {
      pad: [`Hi, I'm $${symbol}!`, "Launch me and I'll come alive for real.", "Poke me. Go on.", "Watch this move.", "Upload your picture and I'll wear it in 3D.", "Tap Launch and Trade to get started!", "Come hang out with us on Telegram."],
      ride: ["Don't look down!", "Walking on a rocket. Normal day.", "Higher!"],
      moon: ["One small step for a coin…", "I can see my blockchain from here!", "Low gravity. Big jumps."],
    };
    return [...own, ...by[stage]];
  };

  const feet = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const pad = new THREE.Vector3();
  const head = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);

  /** A spot on the walkway or nose, in world space. */
  function onRocket(t: number, camAngle: number, out: THREE.Vector3) {
    rocket.updateWorldMatrix(true, false);
    const local = camAngle - rocket.rotation.y;
    const a = local + Math.sin(t * 0.45) * 1.15;
    const heading = Math.cos(t * 0.45) > 0 ? 1 : -1;
    const cycle = t % 15;
    // Mostly walks the deck, then hops up to surf on the nose
    const up = smooth(9, 10, cycle) * (1 - smooth(13.5, 14.5, cycle));
    out.set(Math.sin(a) * DECK_R * (1 - up), DECK + (5.3 - DECK) * up + Math.sin(up * Math.PI) * 0.9, Math.cos(a) * DECK_R * (1 - up));
    rocket.localToWorld(out);
    const yaw = up > 0.5 ? local : a + heading * 0.95;
    q.copy(rocket.quaternion).multiply(turn.setFromAxisAngle(UP, yaw));
    return up > 0.95 ? ("wave" as Act) : up > 0.05 ? ("fly" as Act) : ("walk" as Act);
  }

  function update(t: number, dt: number, c: number, camera: THREE.PerspectiveCamera, pointer: THREE.Vector2, size: { w: number; h: number }) {
    const calmT = opts.calm ? 0 : t;
    const camAngle = Math.atan2(camera.position.x, camera.position.z);
    const narrow = size.w < 900;
    const next: Stage = c < 1.7 ? "pad" : c < 6.88 ? "ride" : "moon";
    if (next !== stage) {
      // Drop the old remark and say something fitting for the new place
      stage = next;
      showing = 0;
      talk = 0.8;
    }
    const energy = 0.9 + mood.progress * 0.8;
    let act: Act = "idle";
    let scale = 0.95;

    still = pointer.distanceToSquared(lastLook) < 0.00001 ? still + dt : 0;
    lastLook.copy(pointer);

    // Pad: strolls in front of the rocket
    const pa = camAngle + 0.55 + Math.sin(calmT * 0.35) * 0.45;
    pad.set(Math.sin(pa) * 2.55, -0.06, Math.cos(pa) * 2.55);

    if (c < 1.45) {
      feet.copy(pad);
      const moving = Math.abs(Math.cos(calmT * 0.35)) > 0.45 && !opts.calm;
      // Standing still, he shows off: a wave, a dance, then a spin
      const trick = Math.floor(calmT / 6) % 3;
      act = moving ? "walk" : opts.calm ? "wave" : (["wave", "dance", "spin"] as const)[trick];
      if (act === "spin") feet.y += Math.abs(Math.sin(calmT * 3)) * 0.35;
      q.setFromAxisAngle(UP, camAngle + (moving ? Math.sign(Math.cos(calmT * 0.35)) * 0.9 : act === "spin" ? calmT * 6 : 0));
      scale = narrow ? 1 : 1.15;
    } else if (c < 1.95) {
      // Leaps aboard
      const k = smooth(1.45, 1.95, c);
      onRocket(calmT, camAngle, to);
      feet.lerpVectors(pad, to, k).y += Math.sin(k * Math.PI) * 2;
      act = "fly";
      scale = (narrow ? 1 : 1.15) * (1 - k) + 0.8 * k;
    } else if (c < 6.8) {
      act = onRocket(calmT, camAngle, feet);
      scale = 0.8;
    } else {
      // Hops down and explores the moon
      const wander = Math.sin(calmT * 0.32);
      const a = camAngle + wander * 0.95 + 0.15;
      const r = narrow ? 2.5 : 3.1;
      const hop = opts.calm ? 0 : Math.max(0, Math.sin(calmT * 1.25)) * (calmT % 10 > 6 ? 1.3 : 0);
      to.set(Math.sin(a) * r, MOON_Y + Math.sqrt(MOON_R * MOON_R - r * r) + hop, Math.cos(a) * r);
      const k = smooth(6.8, 7, c);
      onRocket(calmT, camAngle, from);
      feet.lerpVectors(from, to, k).y += Math.sin(k * Math.PI) * 1.6;
      const moving = Math.abs(Math.cos(calmT * 0.32)) > 0.4 && !opts.calm;
      act = k < 0.98 || hop > 0.15 ? "fly" : moving ? "walk" : "wave";
      q.setFromAxisAngle(UP, camAngle + (moving && act === "walk" ? Math.sign(Math.cos(calmT * 0.32)) * 0.95 : 0));
      scale = 0.8 + 0.2 * k;
      if (c > 6.999 && feet.y < MOON_TOP - 1) feet.y = MOON_TOP - 1;
    }

    if (still > 30 && stage !== "ride") act = "sleep";
    if (react) {
      react.left -= dt;
      act = react.act;
      if (react.act === "cheer" && !opts.calm) feet.y += Math.abs(Math.sin((react.total - react.left) * 6)) * 0.55;
      if (react.left <= 0) react = null;
      q.setFromAxisAngle(UP, camAngle);
    }

    critter.group.position.copy(feet);
    critter.group.quaternion.slerp(q, 1 - Math.exp(-dt * 10));
    critter.group.scale.setScalar(scale);
    // The deck folds away once the passenger has left
    deck.visible = c > 1.2 && c < 6.95;
    talking -= dt;
    critter.update(t, dt, act, pointer, energy, talking > 0 && act !== "sleep");

    talk -= dt;
    if (talk <= 0) {
      const all = lines();
      say(act === "sleep" ? "Zzz… wake me when we pump." : all[line++ % all.length]);
    }
    showing -= dt;
    if (opts.bubble) {
      head.set(0, 2.25, 0).applyMatrix4(critter.group.matrix.compose(critter.group.position, critter.group.quaternion, critter.group.scale)).project(camera);
      const on = showing > 0 && head.z < 1 && Math.abs(head.x) < 1 && Math.abs(head.y) < 1;
      opts.bubble.style.opacity = on ? "1" : "0";
      if (on) {
        const x = Math.max(105, Math.min(size.w - 105, ((head.x + 1) / 2) * size.w));
        const y = Math.max(130, ((1 - head.y) / 2) * size.h);
        opts.bubble.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
      }
    }
  }

  const pokes = ["Hey! That tickles.", "Boop!", "To the moon, yes?", "I'm alive, look!"];
  let poked = 0;

  return {
    update,
    object: critter.group,
    paint(l: Parameters<typeof critter.paint>[0]) {
      symbol = l.ticker || "?";
      critter.paint(l);
      // Celebrate a freshly uploaded picture
      if (painted && l.icon && l.icon !== art) {
        react = { act: "cheer", left: 2.2, total: 2.2 };
        still = 0;
        say("Whoa, new 3D look!");
      }
      art = l.icon;
      painted = true;
    },
    setMood(m: Mood) {
      mood = m;
    },
    react(kind: "poke" | "buy" | "sell" | "born") {
      react = { act: kind === "sell" ? "sad" : "cheer", left: kind === "born" ? 4 : 1.8, total: kind === "born" ? 4 : 1.8 };
      still = 0;
      say(
        kind === "poke" ? pokes[poked++ % pokes.length] : kind === "buy" ? "Someone bought me! Yum!" : kind === "sell" ? "Ouch. A sell." : `I'm ALIVE! $${symbol} is on-chain!`,
      );
    },
    dispose: () => critter.dispose(),
  };
}
