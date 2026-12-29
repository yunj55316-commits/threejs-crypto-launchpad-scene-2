/*
 * The 3D trading floor: a candlestick wall, a ring of token coins and a "galaxy"
 * view where every coin is a planet sized by volume and lit by its price change.
 */
import * as THREE from "three";
import { money, percent, type Candle, type Coin } from "./data";

export type Mode = "chart" | "galaxy";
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
  chart.add(lastTag.sprite, title.sprite, empty.sprite);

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
    trend.visible = lastLine.visible = lastTag.sprite.visible = n > 0;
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
    if (mode === "chart") {
      if (picked) {
        // Beside the chart on wide screens, above it on phones
        if (narrow) goal.set(0, BASE + H + 4.1, 0.5);
        else goal.set(-W / 2 - 2.6, BASE + H - 0.4, 1);
        size = 1.35;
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
  let theta = 0;
  let phi = 1.42;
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
      s.tag.sprite.visible = !(mode === "chart" && s.address === selected) && s.size > 0.3;
    }
    if (!opts.calm) {
      starField.rotation.y += dt * 0.006;
      rings.forEach((r, i) => (r.rotation.z += dt * 0.05 * (i % 2 ? -1 : 1)));
    }

    /* Fit the current view into whatever the panels leave free */
    const free = opts.frame();
    const rect = canvas.getBoundingClientRect();
    narrow = free.w < 560;
    const [bw, bh, cy] = mode === "chart" ? [narrow ? W + 6.4 : W + 9.5, 14.2, 5] : [26, 16, 4.4];
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fw = Math.max(120, free.w);
    const fh = Math.max(120, free.h);
    const fit = Math.max((bh * height) / (2 * half * fh), (bw * width) / (2 * half * camera.aspect * fw));
    dist += (fit * zoom + 4 - dist) * ease;
    aim.y += (cy - aim.y) * ease;
    shift.x += (width / 2 - (free.x - rect.left + free.w / 2) - shift.x) * ease;
    shift.y += (height / 2 - (free.y - rect.top + free.h / 2) - shift.y) * ease;
    camera.position.setFromSphericalCoords(dist, phi, theta).add(aim);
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
