/*
 * The 3D trading floor: a candlestick wall, a ring of token coins and a "galaxy"
 * view where every coin is a planet sized by volume and lit by its price change.
 */
import * as THREE from "three";
import { money, percent, type Candle, type Coin } from "./data";

export type Mode = "chart" | "curve" | "galaxy";
export type ChartStyle = "candles" | "area";
export type Hover =
  | { kind: "candle"; candle: Candle; x: number; y: number }
  | { kind: "coin"; coin: Coin; x: number; y: number }
  | null;

export type MarketScene = {
  setCoins: (coins: Coin[]) => void;
  select: (address: string | null) => void;
  /** `animate` replays the grow-in, used when the token or timeframe changes */
  setCandles: (candles: Candle[], animate: boolean) => void;
  setMode: (mode: Mode) => void;
  resetView: () => void;
  /** A trade flying into the scene. `own` adds fireworks for the visitor's own trade. */
  pulse: (buy: boolean, strength: number, own?: boolean) => void;
  setStyle: (style: ChartStyle) => void;
  setTrend: (on: boolean) => void;
  /** Slowly swings the camera around the stage */
  setOrbit: (on: boolean) => void;
  /** A big trade: a whale swims across the stage */
  whale: (buy: boolean) => void;
  /** The current view as a PNG */
  snapshot: () => Promise<Blob | null>;
  dispose: () => void;
};

const UP = new THREE.Color("#bfe23c");
const DOWN = new THREE.Color("#ff5d73");
const FLAT = new THREE.Color("#8d93c9");

const W = 18; // chart width
const H = 8; // price height
const BASE = 2.6; // y of the lowest price
const VOL = 1.7; // tallest volume bar
const MAX = 80;
const COINS = 24;

const toneOf = (change: number) => (change > 0.05 ? UP : change < -0.05 ? DOWN : FLAT);

function canvasTexture(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { canvas, g: canvas.getContext("2d")!, texture };
}

/** A flat label that always faces the camera. */
function label(width: number, height: number, px = 512, py = 128) {
  const t = canvasTexture(px, py);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: t.texture, transparent: true, depthWrite: false, depthTest: false }));
  sprite.scale.set(width, height, 1);
  sprite.renderOrder = 10;
  let shown = "";
  return {
    sprite,
    write(lines: { text: string; color: string; size: number }[], align: CanvasTextAlign = "center") {
      const key = JSON.stringify(lines);
      if (key === shown) return;
      shown = key;
      const { g } = t;
      g.clearRect(0, 0, px, py);
      g.textAlign = align;
      g.textBaseline = "middle";
      g.lineJoin = "round";
      const x = align === "center" ? px / 2 : align === "left" ? 8 : px - 8;
      lines.forEach((l, i) => {
        g.font = `700 ${l.size}px "Instrument Sans Variable", system-ui, sans-serif`;
        g.lineWidth = l.size / 6;
        g.strokeStyle = "rgba(7,8,26,.9)";
        const y = (py * (i + 0.5)) / lines.length;
        g.strokeText(l.text, x, y, px - 16);
        g.fillStyle = l.color;
        g.fillText(l.text, x, y, px - 16);
      });
      t.texture.needsUpdate = true;
    },
  };
}

export function createMarketScene(
  canvas: HTMLCanvasElement,
  opts: {
    /** The area not covered by panels, in CSS pixels */
    frame: () => { x: number; y: number; w: number; h: number };
    onPick: (address: string) => void;
    onHover: (h: Hover) => void;
    calm: boolean;
  },
): MarketScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#07071c");
  scene.fog = new THREE.Fog("#07071c", 55, 130);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 300);

  scene.add(new THREE.HemisphereLight("#dfe6ff", "#1b1440", 1.7));
  const key = new THREE.DirectionalLight("#ffffff", 1.8);
  key.position.set(6, 14, 12);
  scene.add(key);

  /* ---------- Backdrop ---------- */
  const stars = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(60 + Math.random() * 50);
    stars.set([v.x, Math.abs(v.y) - 8, v.z], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(stars, 3));
  const starField = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: "#aab4ff", size: 0.28, fog: false }));
  scene.add(starField);

  const grid = new THREE.GridHelper(160, 80, "#7b5cff", "#232a66");
  grid.position.y = -1.2;
  scene.add(grid);

  const rings = [13, 16.5, 21].map((r, i) => {
    const m = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.035, 8, 160),
      new THREE.MeshBasicMaterial({ color: i === 1 ? "#1f8f78" : "#7b5cff", transparent: true, opacity: 0.55 }),
    );
    m.rotation.x = Math.PI / 2;
    m.position.y = -1.15;
    scene.add(m);
    return m;
  });

  /* ---------- Chart stage ---------- */
  const chart = new THREE.Group();
  scene.add(chart);

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 1.2, H + VOL + 1.4),
    new THREE.MeshBasicMaterial({ color: "#131848", transparent: true, opacity: 0.55, depthWrite: false }),
  );
  wall.position.set(0, (BASE + H + 0.2 + 0.1) / 2, -0.8);
  const edge = new THREE.LineSegments(
    new THREE.EdgesGeometry(wall.geometry),
    new THREE.LineBasicMaterial({ color: "#7b5cff", transparent: true, opacity: 0.8 }),
  );
  edge.position.copy(wall.position);
  chart.add(wall, edge);

  const gridPts: number[] = [];
  for (let i = 0; i <= 4; i++) gridPts.push(-W / 2, BASE + (H * i) / 4, -0.75, W / 2, BASE + (H * i) / 4, -0.75);
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gridPts, 3));
  chart.add(new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: "#3b4390" })));

  const box = new THREE.BoxGeometry(1, 1, 1);
  const bars = (material: THREE.Material) => {
    const m = new THREE.InstancedMesh(box, material, MAX);
    m.frustumCulled = false;
    m.count = 0;
    // Allocate the colour buffer before the first compile
    m.setColorAt(0, UP);
    chart.add(m);
    return m;
  };
  const bodies = bars(new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.15, emissive: "#20245a", emissiveIntensity: 0.6 }));
  const wicks = bars(new THREE.MeshBasicMaterial());
  const volumes = bars(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45 }));

  const trendGeo = new THREE.BufferGeometry();
  trendGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
  const trend = new THREE.Line(trendGeo, new THREE.LineBasicMaterial({ color: "#a896ff", transparent: true, opacity: 0.85 }));
  trend.frustumCulled = false;
  chart.add(trend);

  /* Area style: a glowing ridge with a curtain of light under it */
  const areaGeo = new THREE.BufferGeometry();
  areaGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX * 2 * 3), 3));
  areaGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(MAX * 2 * 3), 3));
  areaGeo.setIndex(Array.from({ length: MAX - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
  const area = new THREE.Mesh(
    areaGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  area.frustumCulled = false;
  const ridge = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8), new THREE.MeshBasicMaterial(), MAX);
  ridge.frustumCulled = false;
  ridge.count = 0;
  chart.add(area, ridge);
  let style: ChartStyle = "candles";
  let showTrend = true;

  /* The last price has a heartbeat */
  const beacon = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 10), new THREE.MeshBasicMaterial({ color: "#ffc42b" }));
  const wave = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.29, 40), new THREE.MeshBasicMaterial({ color: "#ffc42b", transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  beacon.add(core, wave);
  chart.add(beacon);

  const lastLine = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: "#ffc42b" }));
  lastLine.scale.set(W, 0.035, 0.035);
  const cross = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.5 }));
  cross.scale.set(0.03, H + VOL + 0.8, 0.03);
  cross.visible = false;
  chart.add(lastLine, cross);

  const prices = Array.from({ length: 5 }, () => label(2.9, 0.72));
  prices.forEach((p, i) => {
    p.sprite.position.set(W / 2 + 1.7, BASE + (H * i) / 4, 0);
    chart.add(p.sprite);
  });
  const lastTag = label(2.9, 0.72);
  const times = Array.from({ length: 3 }, (_, i) => {
    const l = label(4, 1);
    l.sprite.position.set(-W / 2 + 2 + i * ((W - 4) / 2), -0.35, 0.4);
    chart.add(l.sprite);
    return l;
  });
  const title = label(14, 1.75, 1024, 128);
  title.sprite.position.set(0, BASE + H + 1.55, 0);
  const empty = label(12, 1.5, 1024, 128);
  empty.sprite.position.set(0, BASE + H / 2, 0.5);
  chart.add(lastTag.sprite, empty.sprite);
  scene.add(title.sprite);

  let candles: Candle[] = [];
  let grow = 1;
  let lo = 0;
  let hi = 1;
  const slot = () => W / Math.max(24, candles.length);
  const xOf = (i: number) => W / 2 - (candles.length - i - 0.5) * slot();
  const yOf = (p: number) => BASE + ((p - lo) / (hi - lo)) * H;

  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const still = new THREE.Quaternion();
  const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, sx: number, sy: number, sz: number, z = 0) =>
    mesh.setMatrixAt(i, m4.compose(pos.set(x, y, z), still, scl.set(sx, Math.max(0.001, sy), sz)));

  function drawCandles() {
    const n = candles.length;
    bodies.count = wicks.count = volumes.count = n;
    lastLine.visible = lastTag.sprite.visible = beacon.visible = n > 0;
    trend.visible = n > 0 && showTrend;
    area.visible = ridge.visible = n > 1 && style === "area";
    bodies.visible = wicks.visible = style === "candles" || n < 2;
    prices.forEach((p) => (p.sprite.visible = n > 0 && !p.sprite.userData.covered));
    times.forEach((t) => (t.sprite.visible = n > 0));
    if (!n) return;
    const top = Math.max(...candles.map((c) => c.v)) || 1;
    const w = slot();
    const pts = trendGeo.attributes.position as THREE.BufferAttribute;
    let ema = candles[0].c;
    candles.forEach((c, i) => {
      // Candles rise one after another, left to right
      const t = THREE.MathUtils.clamp(grow * 1.6 - (i / n) * 0.6, 0, 1);
      const k = 1 - Math.pow(1 - t, 3);
      const x = xOf(i);
      const tone = c.c >= c.o ? UP : DOWN;
      const open = yOf(c.o);
      const close = yOf(c.c);
      put(bodies, i, x, (open + close) / 2, w * 0.66, Math.max(0.05, Math.abs(close - open)) * k, 0.5);
      put(wicks, i, x, (yOf(c.h) + yOf(c.l)) / 2, Math.min(0.06, w * 0.2), (yOf(c.h) - yOf(c.l)) * k, 0.06);
      const v = (c.v / top) * VOL * k;
      put(volumes, i, x, 0.15 + v / 2, w * 0.66, v, 0.5);
      for (const mesh of [bodies, wicks, volumes]) mesh.setColorAt(i, tone);
      ema += (c.c - ema) * 0.18;
      pts.setXYZ(i, x, BASE + (yOf(ema) - BASE) * k, 0.3);
    });
    for (const mesh of [bodies, wicks, volumes]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
    pts.needsUpdate = true;
    trendGeo.setDrawRange(0, n);
    drawArea();
  }

  const up = new THREE.Vector3(0, 1, 0);
  const a3 = new THREE.Vector3();
  const b3 = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  function drawArea() {
    const n = candles.length;
    if (style !== "area" || n < 2) return;
    const rising = candles[n - 1].c >= candles[0].o;
    const tone = rising ? UP : DOWN;
    const k = 1 - Math.pow(1 - THREE.MathUtils.clamp(grow, 0, 1), 3);
    const at = (i: number, out: THREE.Vector3) => out.set(xOf(i), BASE + (yOf(candles[i].c) - BASE) * k, 0.1);
    const verts = areaGeo.attributes.position as THREE.BufferAttribute;
    const cols = areaGeo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      at(i, a3);
      verts.setXYZ(i * 2, a3.x, a3.y, 0.05);
      verts.setXYZ(i * 2 + 1, a3.x, BASE - 0.4, 0.05);
      cols.setXYZ(i * 2, tone.r * 0.75, tone.g * 0.75, tone.b * 0.75);
      cols.setXYZ(i * 2 + 1, 0, 0, 0);
    }
    verts.needsUpdate = cols.needsUpdate = true;
    areaGeo.setDrawRange(0, (n - 1) * 6);
    ridge.count = n - 1;
    for (let i = 0; i < n - 1; i++) {
      at(i, a3);
      at(i + 1, b3).sub(a3);
      const len = b3.length();
      turn.setFromUnitVectors(up, b3.normalize());
      pos.copy(a3).addScaledVector(b3, len / 2);
      ridge.setMatrixAt(i, m4.compose(pos, turn, scl.set(0.08, len + 0.05, 0.08)));
      ridge.setColorAt(i, tone);
    }
    ridge.instanceMatrix.needsUpdate = true;
    ridge.instanceColor!.needsUpdate = true;
  }

  function setCandles(next: Candle[], animate: boolean) {
    candles = next.slice(-MAX);
    if (animate) grow = opts.calm ? 1 : 0;
    cross.visible = false;
    empty.write(candles.length ? [] : [{ text: "Waiting for price history…", color: "#c9cdf5", size: 56 }]);
    if (candles.length) {
      lo = Math.min(...candles.map((c) => c.l));
      hi = Math.max(...candles.map((c) => c.h));
      // A flat line sits in the middle instead of on the floor
      const pad = hi - lo > hi * 1e-6 ? (hi - lo) * 0.08 : hi * 0.05 || 1;
      lo = Math.max(0, lo - pad);
      hi += pad;
      prices.forEach((p, i) => p.write([{ text: money(lo + ((hi - lo) * i) / 4), color: "#c9cdf5", size: 60 }], "left"));
      const last = candles[candles.length - 1];
      lastLine.position.set(0, yOf(last.c), 0.34);
      // On the price axis, taking the place of any label it would cover
      lastTag.sprite.position.set(W / 2 + 1.7, yOf(last.c), 0.34);
      prices.forEach((p) => (p.sprite.userData.covered = Math.abs(p.sprite.position.y - yOf(last.c)) < 0.55));
      lastTag.write([{ text: money(last.c), color: "#ffc42b", size: 66 }], "left");
      const span = last.t - candles[0].t;
      times.forEach((t, i) => {
        const at = new Date((candles[0].t + (span * i) / 2) * 1000);
        const text =
          span > 3 * 86400
            ? at.toLocaleDateString(undefined, { month: "short", day: "numeric" })
            : at.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
        t.write([{ text, color: "#9aa0d8", size: 52 }]);
      });
    }
    drawCandles();
  }

  /* ---------- Bonding curve in 3D ---------- */
  const curveStage = new THREE.Group();
  curveStage.visible = false;
  scene.add(curveStage);
  // A curve sells 5/7 of the supply, so its price rises from 1x to 12.25x
  const curveAt = (f: number) => {
    const price = 1 / Math.pow(1 - (5 / 7) * f, 2);
    return new THREE.Vector3(-W / 2 + f * W, BASE + ((price - 1) / 11.25) * H, 0);
  };
  class Arc extends THREE.Curve<THREE.Vector3> {
    constructor(
      private from: number,
      private to: number,
    ) {
      super();
    }
    getPoint(t: number, target = new THREE.Vector3()) {
      return target.copy(curveAt(this.from + (this.to - this.from) * t));
    }
  }
  const soldTube = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshStandardMaterial({ color: "#bfe23c", emissive: "#6f8a12", roughness: 0.25, metalness: 0.3 }),
  );
  const leftTube = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshStandardMaterial({ color: "#5a4bd0", emissive: "#241a70", transparent: true, opacity: 0.7 }),
  );
  const PILLARS = 40;
  const pillars = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), PILLARS);
  pillars.frustumCulled = false;
  const marker = new THREE.Group();
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), new THREE.MeshStandardMaterial({ color: "#ffc42b", emissive: "#a86b00", metalness: 0.5, roughness: 0.2 }));
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
  marker.add(gem, orbit);
  const markerTag = label(7, 1.75, 640, 160);
  const startTag = label(4, 1);
  startTag.sprite.position.set(-W / 2 + 1, BASE - 1, 0.5);
  startTag.write([{ text: "Launch 1x", color: "#9aa0d8", size: 52 }]);
  const endTag = label(6, 1.5);
  endTag.sprite.position.set(W / 2 - 1, BASE + H + 0.3, 0.5);
  endTag.write([{ text: "PancakeSwap 12x", color: "#ffc42b", size: 52 }]);
  curveStage.add(soldTube, leftTube, pillars, marker, markerTag.sprite, startTag.sprite, endTag.sprite);

  let drawn = -1;
  let sold = 0;
  function drawCurve(coin: Coin) {
    // Share of the curve's tokens already sold, from the share of the goal raised
    const f = coin.graduated ? 1 : (1 - 1 / (1 + 2.5 * coin.progress)) / (5 / 7);
    markerTag.write([
      { text: coin.graduated ? "Graduated" : `${(coin.progress * 100).toFixed(1)}% of goal raised`, color: "#ffffff", size: 56 },
      { text: coin.graduated ? "Trading on PancakeSwap" : `${+coin.raised.toFixed(3)} / ${+coin.goal.toFixed(2)} ${coin.quoteSymbol}`, color: "#ffc42b", size: 46 },
    ]);
    if (Math.abs(f - drawn) < 1e-5) return;
    drawn = sold = f;
    soldTube.geometry.dispose();
    leftTube.geometry.dispose();
    soldTube.visible = f > 0.001;
    leftTube.visible = f < 0.999;
    soldTube.geometry = new THREE.TubeGeometry(new Arc(0, Math.max(0.001, f)), 90, 0.2, 12);
    leftTube.geometry = new THREE.TubeGeometry(new Arc(Math.min(0.999, f), 1), 90, 0.11, 8);
    for (let i = 0; i < PILLARS; i++) {
      const at = (i + 0.5) / PILLARS;
      const p = curveAt(at);
      put(pillars, i, p.x, (p.y + 0.1) / 2, (W / PILLARS) * 0.6, p.y - 0.1, 0.3, -0.35);
      pillars.setColorAt(i, at <= f ? UP : new THREE.Color("#2b2f72"));
    }
    pillars.instanceMatrix.needsUpdate = true;
    pillars.instanceColor!.needsUpdate = true;
  }

  /* ---------- Trades flying in ---------- */
  const orbGeo = new THREE.IcosahedronGeometry(1, 1);
  const orbs = Array.from({ length: 70 }, () => {
    const mesh = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ transparent: true }));
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, size: 0.3, speed: 1, lift: 0 };
  });
  let nextOrb = 0;
  const shock = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 64), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }));
  scene.add(shock);
  let shockT = 1;
  const target = () =>
    mode === "curve" ? curveAt(sold) : candles.length ? new THREE.Vector3(xOf(candles.length - 1), yOf(candles[candles.length - 1].c), 0.5) : new THREE.Vector3(0, BASE + H / 2, 0.5);

  function throwOrb(from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color | string, size: number, speed: number, lift: number) {
    const o = orbs[nextOrb++ % orbs.length];
    o.from.copy(from);
    o.to.copy(to);
    o.mesh.material.color.set(color);
    Object.assign(o, { t: 0, size, speed, lift });
  }

  function pulse(buy: boolean, strength: number, own = false) {
    if (mode === "galaxy") return;
    const to = target();
    const tone = buy ? UP : DOWN;
    const size = 0.18 + Math.min(0.5, strength);
    // Buys rise from the floor, sells drop from above
    throwOrb(new THREE.Vector3((Math.random() - 0.5) * W, buy ? -1 : BASE + H + 4, 5), to, tone, size, 0.9, 2);
    shock.position.copy(to);
    shock.material.color.copy(tone);
    shockT = 0;
    if (own && !opts.calm)
      for (let i = 0; i < 50; i++) {
        const out = new THREE.Vector3().randomDirection().multiplyScalar(3 + Math.random() * 5).add(to);
        throwOrb(to, out, ["#bfe23c", "#ffc42b", "#ff9fc4", "#7b5cff"][i % 4], 0.12 + Math.random() * 0.14, 0.5 + Math.random() * 0.5, 1);
      }
  }

  function animateTrades(dt: number, clock: number) {
    for (const o of orbs) {
      o.mesh.visible = o.t < 1;
      if (o.t >= 1) continue;
      o.t = Math.min(1, o.t + dt * o.speed);
      o.mesh.position.lerpVectors(o.from, o.to, o.t);
      o.mesh.position.y += Math.sin(o.t * Math.PI) * o.lift;
      o.mesh.scale.setScalar(o.size);
      o.mesh.material.opacity = 1 - o.t * o.t * 0.7;
    }
    shockT = Math.min(1, shockT + dt * 0.8);
    shock.scale.setScalar(0.4 + shockT * 3.5);
    shock.material.opacity = (1 - shockT) * 0.9;
    if (mode === "curve") {
      marker.position.lerp(curveAt(sold), 1 - Math.exp(-dt * 5));
      // High on the curve the caption moves beside the gem, clear of the chart title
      const high = marker.position.y > BASE + H * 0.65;
      markerTag.sprite.position.set(
        THREE.MathUtils.clamp(marker.position.x - (high ? 5 : 0), -W / 2 + 3, W / 2 - 3),
        marker.position.y + (high ? -0.7 : 2.1),
        0.8,
      );
      if (!opts.calm) {
        gem.rotation.y = clock * 1.6;
        orbit.rotation.set(clock * 0.9, clock * 0.6, 0);
      }
    }
  }

  /* ---------- Life on the floor ---------- */
  const MOTES = 220;
  const motePos = new Float32Array(MOTES * 3);
  for (let i = 0; i < MOTES; i++) motePos.set([(Math.random() - 0.5) * 60, Math.random() * 18 - 1, (Math.random() - 0.5) * 30 - 4], i * 3);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: "#bfe23c", size: 0.13, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(motes);

  const whaleBody = new THREE.MeshStandardMaterial({ color: "#3ee6c1", roughness: 0.35, metalness: 0.2, emissive: "#0d4a3e", transparent: true, opacity: 0.93 });
  const whale = new THREE.Group();
  const blob = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, mat: THREE.Material = whaleBody) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    return m;
  };
  const eye = new THREE.MeshBasicMaterial({ color: "#07071c" });
  const tail = new THREE.Group();
  tail.position.x = -2.2;
  tail.add(blob(0.7, -0.5, 0, 0, 1.6, 0.6, 0.6), blob(0.6, -1.7, 0.25, 0.55, 0.8, 0.14, 1.1), blob(0.6, -1.7, 0.25, -0.55, 0.8, 0.14, 1.1));
  whale.add(
    blob(1.5, 0, 0, 0, 1.75, 0.95, 0.95),
    blob(1.3, 0.3, -0.35, 0, 1.6, 0.8, 0.9, new THREE.MeshStandardMaterial({ color: "#e8fff8", roughness: 0.5 })),
    blob(0.5, 0.3, -0.8, 1.4, 1.5, 0.15, 0.8),
    blob(0.5, 0.3, -0.8, -1.4, 1.5, 0.15, 0.8),
    blob(0.17, 1.8, 0.1, 1.08, 1, 1, 1, eye),
    blob(0.17, 1.8, 0.1, -1.08, 1, 1, 1, eye),
    tail,
  );
  whale.visible = false;
  scene.add(whale);
  let swim = 1;
  let heading = 1;

  /* ---------- Coins ---------- */
  const disc = new THREE.CylinderGeometry(1, 1, 0.24, 48).rotateX(Math.PI / 2);
  const face = new THREE.CircleGeometry(0.88, 48);
  const halo = new THREE.TorusGeometry(1.16, 0.075, 10, 64);
  const rim = new THREE.MeshStandardMaterial({ color: "#d9dcff", roughness: 0.3, metalness: 0.6, emissive: "#2a2f6e" });
  const images = new Map<string, Promise<HTMLImageElement | null>>();
  const fetchImage = (url: string) => {
    let p = images.get(url);
    if (!p) {
      p = new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.referrerPolicy = "no-referrer";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      });
      images.set(url, p);
    }
    return p;
  };

  function makeCoin() {
    const group = new THREE.Group();
    const spin = new THREE.Group();
    const art = canvasTexture(256, 256);
    const faceMat = new THREE.MeshBasicMaterial({ map: art.texture });
    const front = new THREE.Mesh(face, faceMat);
    front.position.z = 0.125;
    const back = new THREE.Mesh(face, faceMat);
    back.position.z = -0.125;
    back.rotation.y = Math.PI;
    const body = new THREE.Mesh(disc, rim);
    spin.add(body, front, back);
    const haloMat = new THREE.MeshBasicMaterial({ color: FLAT });
    const ring = new THREE.Mesh(halo, haloMat);
    const tag = label(3.6, 1.35, 384, 144);
    tag.sprite.position.y = -1.95;
    group.add(spin, ring, tag.sprite);
    group.visible = false;
    scene.add(group);
    return { group, spin, ring, body, tag, art, faceMat, haloMat, address: "", coin: null as Coin | null, image: "", size: 1, phase: Math.random() * 9 };
  }
  const pool = Array.from({ length: COINS }, makeCoin);
  type Slot = (typeof pool)[number];

  function paintFace(s: Slot, coin: Coin, img: HTMLImageElement | null) {
    const { g, texture } = s.art;
    g.clearRect(0, 0, 256, 256);
    if (img) {
      const k = 256 / Math.min(img.width || 256, img.height || 256);
      g.drawImage(img, 128 - (img.width * k) / 2, 128 - (img.height * k) / 2, img.width * k, img.height * k);
    } else {
      const hue = parseInt(coin.address.slice(2, 8), 16) % 360;
      g.fillStyle = `hsl(${hue} 65% 45%)`;
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = "#fff";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = '700 110px "Instrument Sans Variable", system-ui, sans-serif';
      g.fillText([...coin.symbol].slice(0, 3).join(""), 128, 134, 220);
    }
    texture.needsUpdate = true;
  }

  let coins: Coin[] = [];
  let selected: string | null = null;
  let mode: Mode = "chart";

  function assign() {
    // The selected coin always gets a slot, even when it ranks low
    let shown = coins.slice(0, COINS);
    const pick = coins.find((c) => c.address === selected);
    if (pick && !shown.includes(pick)) shown = [...shown.slice(0, COINS - 1), pick];
    const keep = new Set<string>(shown.map((c) => c.address));
    const free = pool.filter((s) => !keep.has(s.address));
    pool.forEach((s) => {
      if (!keep.has(s.address)) {
        s.address = "";
        s.coin = null;
        s.group.visible = false;
      }
    });
    shown.forEach((coin) => {
      let s = pool.find((p) => p.address === coin.address);
      if (!s) {
        s = free.pop()!;
        s.address = coin.address;
        s.image = "";
        s.group.position.set((Math.random() - 0.5) * 30, -4, (Math.random() - 0.5) * 12);
        paintFace(s, coin, null);
      }
      s.coin = coin;
      s.group.visible = true;
      s.haloMat.color.copy(toneOf(coin.change24h));
      s.tag.write([
        { text: `$${coin.symbol}`, color: "#ffffff", size: 56 },
        {
          text: coin.graduated ? (coin.priceUsd ? percent(coin.change24h) : money(coin.marketCap)) : `${Math.round(coin.progress * 100)}% curve`,
          color: coin.graduated ? `#${toneOf(coin.change24h).getHexString()}` : "#ffc42b",
          size: 44,
        },
      ]);
      // Some hosts refuse to share images with WebGL, so the on-chain logo is the fallback
      const urls = [coin.image, coin.logo].filter((u): u is string => !!u);
      const key = urls.join(" ");
      if (key && key !== s.image) {
        s.image = key;
        const slot = s;
        void (async () => {
          for (const url of urls) {
            const img = await fetchImage(url);
            if (slot.address !== coin.address) return;
            if (img) return paintFace(slot, coin, img);
          }
        })();
      }
    });
    const c = coins.find((x) => x.address === selected);
    title.write(
      c
        ? [
            {
              text: `$${c.symbol}  ·  ${money(c.priceUsd)}  ·  ${c.graduated ? percent(c.change24h) + " 24h" : Math.round(c.progress * 100) + "% of curve"}`,
              color: "#ffffff",
              size: 66,
            },
          ]
        : [],
    );
  }

  /** Where each coin belongs in the current view. */
  const goal = new THREE.Vector3();
  let narrow = false;
  function place(s: Slot, rank: number, count: number, t: number) {
    const picked = s.address === selected;
    let size = 0.7;
    if (mode !== "galaxy") {
      if (picked) {
        // Beside the chart on wide screens, above it on phones
        if (narrow) goal.set(0, BASE + H + 4.1, 0.5);
        else goal.set(-W / 2 - 2.6, BASE + H - 0.4, 1);
        // Phones have no room above the chart, and its title already names the coin
        size = narrow ? 0 : 1.35;
      } else {
        // A slow carousel in front of the chart
        const a = (rank / Math.max(10, count)) * Math.PI * 2 + (opts.calm ? 0 : t * 0.045);
        goal.set(Math.sin(a) * 13, 0.05, Math.cos(a) * 6.5 + 1);
        // Coins passing behind the wall shrink away instead of poking through it
        size = 0.62 * THREE.MathUtils.smoothstep(goal.z, -0.5, 2.5);
      }
    } else {
      const max = Math.max(1, ...coins.map((c) => c.volume24h));
      const weight = s.coin ? Math.max(Math.log1p(s.coin.volume24h) / Math.log1p(max), s.coin.graduated ? 0 : s.coin.progress) : 0;
      // Golden-angle spiral: the hottest coin sits in the middle
      const a = rank * 2.39996 + (opts.calm ? 0 : t * 0.025);
      const r = Math.sqrt(rank) * 2.75;
      goal.set(Math.cos(a) * r * 1.2, 4.6 + Math.sin(a) * r * 0.55, Math.cos(rank * 1.7) * 2);
      size = 0.55 + weight * 0.75 + (picked ? 0.25 : 0);
    }
    return size;
  }

  /* ---------- Camera and input ---------- */
  // The camera flies in from high and to the side when the market opens
  let theta = 0;
  let phi = 1.42;
  let arrival = opts.calm ? 1 : 0;
  let orbiting = false;
  let swing = 0;
  let zoom = 1;
  let dist = 30;
  const shift = new THREE.Vector2();
  const aim = new THREE.Vector3(0, 4.8, 0);
  const pointers = new Map<number, { x: number; y: number }>();
  let moved = 0;
  let pinch = 0;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();

  const coinAt = () => {
    const found = ray.intersectObjects(pool.filter((s) => s.group.visible && s.size > 0.2).map((s) => s.body), false)[0];
    return found && pool.find((s) => s.body === found.object);
  };
  const aimRay = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(ndc, camera);
  };

  function hover(e: PointerEvent) {
    aimRay(e);
    const coin = coinAt();
    cross.visible = false;
    canvas.style.cursor = coin ? "pointer" : "grab";
    if (coin?.coin) return opts.onHover({ kind: "coin", coin: coin.coin, x: e.clientX, y: e.clientY });
    if (mode === "chart" && candles.length && ray.ray.intersectPlane(plane, hit) && hit.y > 0 && hit.y < BASE + H + 0.5) {
      const i = Math.floor((hit.x - (W / 2 - candles.length * slot())) / slot());
      if (i >= 0 && i < candles.length) {
        cross.visible = true;
        cross.position.set(xOf(i), (BASE + H + VOL) / 2 - 0.4, 0.32);
        return opts.onHover({ kind: "candle", candle: candles[i], x: e.clientX, y: e.clientY });
      }
    }
    opts.onHover(null);
  }

  const onDown = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0;
    pinch = 0;
  };
  const onMove = (e: PointerEvent) => {
    const last = pointers.get(e.pointerId);
    if (!last) return hover(e);
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) zoom = THREE.MathUtils.clamp((zoom * pinch) / d, 0.45, 1.6);
      pinch = d;
    } else if (moved > 6) {
      theta = THREE.MathUtils.clamp(theta - dx * 0.005, -1, 1);
      phi = THREE.MathUtils.clamp(phi - dy * 0.004, 0.85, 1.6);
      opts.onHover(null);
    }
  };
  const onUp = (e: PointerEvent) => {
    const tracked = pointers.delete(e.pointerId);
    pinch = 0;
    if (!tracked || moved > 6 || e.type === "pointercancel") return;
    aimRay(e);
    const coin = coinAt();
    if (coin) opts.onPick(coin.address);
    else hover(e);
  };
  const onLeave = () => {
    cross.visible = false;
    opts.onHover(null);
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    zoom = THREE.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.001), 0.45, 1.6);
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  let width = 1;
  let height = 1;
  const resize = () => {
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  let last = performance.now();
  let clock = 0;
  let first = true;
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    const ease = first || opts.calm ? 1 : 1 - Math.exp(-dt * 4.5);

    if (grow < 1) {
      grow = Math.min(1, grow + dt * 1.1);
      drawCandles();
    }
    chart.visible = mode === "chart";
    const chosen = coins.find((c) => c.address === selected);
    curveStage.visible = mode === "curve" && !!chosen;
    if (curveStage.visible) drawCurve(chosen!);
    title.sprite.visible = mode !== "galaxy";
    animateTrades(dt, clock);

    const ordered = coins.filter((c) => mode === "galaxy" || c.address !== selected);
    for (const s of pool) {
      if (!s.coin) continue;
      const rank = Math.max(0, ordered.findIndex((c) => c.address === s.address));
      const size = place(s, rank, Math.min(ordered.length, COINS), clock);
      s.group.position.lerp(goal, 1 - Math.exp(-dt * 4));
      s.size += (size - s.size) * (1 - Math.exp(-dt * 6));
      s.group.scale.setScalar(Math.max(0.001, s.size));
      s.group.visible = s.size > 0.02;
      s.spin.rotation.y = opts.calm ? 0 : Math.sin(clock * 0.9 + s.phase) * 0.55;
      s.ring.scale.setScalar(s.address === selected ? 1.08 + Math.sin(clock * 3) * 0.04 : 1);
      // The picked coin's caption would repeat the chart title
      s.tag.sprite.visible = !(mode !== "galaxy" && s.address === selected) && s.size > 0.3;
    }
    if (!opts.calm) {
      starField.rotation.y += dt * 0.006;
      rings.forEach((r, i) => (r.rotation.z += dt * 0.05 * (i % 2 ? -1 : 1)));
    }

    /* Fit the current view into whatever the panels leave free */
    const free = opts.frame();
    const rect = canvas.getBoundingClientRect();
    narrow = free.w < 560;
    const [bw, bh, cy] = mode !== "galaxy" ? [narrow ? W + 6.4 : W + 9.5, 14.2, 5] : [26, 16, 4.4];
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fw = Math.max(120, free.w);
    const fh = Math.max(120, free.h);
    const fit = Math.max((bh * height) / (2 * half * fh), (bw * width) / (2 * half * camera.aspect * fw));
    dist += (fit * zoom + 4 - dist) * ease;
    aim.y += (cy - aim.y) * ease;
    shift.x += (width / 2 - (free.x - rect.left + free.w / 2) - shift.x) * ease;
    shift.y += (height / 2 - (free.y - rect.top + free.h / 2) - shift.y) * ease;
    arrival = Math.min(1, arrival + dt * 0.45);
    const far = Math.pow(1 - arrival, 3);
    swing += ((orbiting && !pointers.size ? Math.sin(clock * 0.28) * 0.65 : 0) - swing) * (1 - Math.exp(-dt * 2));
    camera.position.setFromSphericalCoords(dist * (1 + far * 2.2), phi - far * 0.7, theta + swing - far * 1.6).add(aim);

    if (beacon.visible && candles.length) {
      const i = candles.length - 1;
      const k = 1 - Math.pow(1 - THREE.MathUtils.clamp(grow, 0, 1), 3);
      beacon.position.set(xOf(i), BASE + (yOf(candles[i].c) - BASE) * k, 0.45);
      const beat = opts.calm ? 0.3 : (clock * 0.9) % 1;
      wave.scale.setScalar(1 + beat * 3);
      wave.material.opacity = 1 - beat;
    }
    if (!opts.calm) {
      grid.position.z = (clock * 0.7) % 2;
      for (let i = 0; i < MOTES; i++) {
        motePos[i * 3 + 1] += dt * (0.3 + (i % 5) * 0.12);
        motePos[i * 3] += Math.sin(clock + i) * dt * 0.25;
        if (motePos[i * 3 + 1] > 17) motePos[i * 3 + 1] = -1;
      }
      moteGeo.attributes.position.needsUpdate = true;
    }
    whale.visible = swim < 1;
    if (whale.visible) {
      swim = Math.min(1, swim + dt / 7);
      whale.position.set((swim * 2 - 1) * 26 * heading, 3.5 + Math.sin(swim * Math.PI * 3) * 1.6, 4.5 + Math.sin(swim * Math.PI) * 1.5);
      whale.rotation.set(0, heading > 0 ? -0.25 : Math.PI + 0.25, Math.cos(swim * Math.PI * 3) * 0.14);
      tail.rotation.z = Math.sin(clock * 5) * 0.35;
    }
    camera.lookAt(aim);
    camera.setViewOffset(width, height, shift.x, shift.y, width, height);
    (scene.fog as THREE.Fog).near = dist + 18;
    (scene.fog as THREE.Fog).far = dist + 90;
    renderer.render(scene, camera);
    first = false;
  });

  empty.write([{ text: "Pick a token to chart it", color: "#c9cdf5", size: 56 }]);
  drawCandles();

  return {
    pulse,
    setStyle(next) {
      style = next;
      drawCandles();
    },
    setTrend(on) {
      showTrend = on;
      drawCandles();
    },
    setOrbit(on) {
      orbiting = on && !opts.calm;
    },
    whale(buy) {
      if (opts.calm || swim < 1) return;
      swim = 0;
      heading = buy ? 1 : -1;
      whaleBody.color.set(buy ? "#3ee6c1" : "#ff5d73");
      whaleBody.emissive.set(buy ? "#0d4a3e" : "#4a0d1a");
    },
    snapshot() {
      // The drawing buffer is only readable in the same task as the render
      renderer.render(scene, camera);
      return new Promise((resolve) => renderer.domElement.toBlob(resolve, "image/png"));
    },
    setCoins(next) {
      coins = next;
      assign();
    },
    select(address) {
      if (address === selected) return;
      selected = address;
      assign();
    },
    setCandles,
    setMode(next) {
      mode = next;
      cross.visible = false;
      opts.onHover(null);
    },
    resetView() {
      theta = 0;
      phi = 1.42;
      zoom = 1;
      orbiting = false;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points || o instanceof THREE.Sprite) {
          o.geometry.dispose();
          for (const m of [o.material].flat() as (THREE.Material & { map?: THREE.Texture | null })[]) {
            m.map?.dispose();
            m.dispose();
          }
        }
      });
      for (const s of pool) {
        s.art.texture.dispose();
        s.faceMat.dispose();
      }
      disc.dispose();
      face.dispose();
      halo.dispose();
      rim.dispose();
      renderer.dispose();
    },
  };
}
