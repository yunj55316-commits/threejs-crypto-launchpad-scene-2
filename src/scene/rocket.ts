import * as THREE from "three";
import { loadImage } from "../brand/icon";
import { paintOf, type Launch } from "../lib/launch";

const HULL_BASE = 0.7;
const HULL_H = 4.5;

function hullRadius(t: number) {
  if (t < 0.38) {
    const s = t / 0.38;
    return 0.54 + 0.4 * Math.sin((s * Math.PI) / 2);
  }
  const s = (t - 0.38) / 0.62;
  return 0.94 * Math.pow(Math.max(0, 1 - s * s), 0.72);
}

function teardrop(r: number, h: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    pts.push(new THREE.Vector2(r * Math.pow(t, 0.75) * Math.sqrt(Math.max(0, 1.06 - Math.pow(t, 6))), -h * (1 - t)));
  }
  return new THREE.LatheGeometry(pts, 28);
}

export function createRocket() {
  const group = new THREE.Group();

  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1664;
  const ctx = canvas.getContext("2d")!;
  const livery = new THREE.CanvasTexture(canvas);
  livery.colorSpace = THREE.SRGBColorSpace;
  livery.anisotropy = 8;
  livery.wrapS = THREE.RepeatWrapping;

  const clay = { roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.35 };
  const hullMat = new THREE.MeshPhysicalMaterial({ map: livery, ...clay });
  const trimMat = new THREE.MeshPhysicalMaterial({ ...clay });
  const accentMat = new THREE.MeshPhysicalMaterial({ ...clay });
  const boosterMat = new THREE.MeshPhysicalMaterial({ ...clay });
  const metal = new THREE.MeshStandardMaterial({ color: "#5a5f7d", roughness: 0.4, metalness: 0.55 });
  const glass = new THREE.MeshPhysicalMaterial({ color: "#173a7a", roughness: 0.08, clearcoat: 1 });

  // Hull. Points are evenly spaced in height so the livery canvas maps linearly.
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 140; i++) {
    const t = i / 140;
    pts.push(new THREE.Vector2(hullRadius(t), HULL_BASE + t * HULL_H));
  }
  group.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 72), hullMat));

  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), accentMat);
  tip.position.y = HULL_BASE + HULL_H + 0.03;
  group.add(tip);

  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.48, 0.4, 36), metal);
  nozzle.position.y = 0.54;
  group.add(nozzle);

  for (const side of [1, -1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.085, 18, 44), accentMat);
    const pane = new THREE.Mesh(new THREE.SphereGeometry(0.32, 32, 20), glass);
    pane.scale.z = 0.35;
    const port = new THREE.Group();
    port.add(ring, pane);
    port.position.set(0, 3.42, side * 0.79);
    port.rotation.x = side * -0.24;
    group.add(port);
  }

  const fin = new THREE.Shape();
  fin.moveTo(0, 1.95);
  fin.bezierCurveTo(0.55, 1.7, 1.12, 0.95, 1.14, 0.1);
  fin.quadraticCurveTo(1.13, 0, 1.02, 0.02);
  fin.bezierCurveTo(0.8, 0.45, 0.4, 0.55, 0, 0.62);
  const finGeo = new THREE.ExtrudeGeometry(fin, {
    depth: 0.1,
    bevelEnabled: true,
    bevelSize: 0.05,
    bevelThickness: 0.05,
    bevelSegments: 5,
    curveSegments: 20,
  });
  finGeo.translate(0.46, 0.04, -0.05);
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(finGeo, trimMat);
    m.rotation.y = Math.PI / 4 + (i * Math.PI) / 2;
    group.add(m);
  }

  // Boosters, animated in and out by count.
  const boosters = Array.from({ length: 4 }, (_, i) => {
    const g = new THREE.Group();
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 1.25, 12, 28), boosterMat);
    tank.position.y = 1.6;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.045, 12, 32), accentMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 2;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 0.24, 24), metal);
    cone.position.y = 0.66;
    g.add(tank, band, cone);
    g.scale.setScalar(0.001);
    group.add(g);
    return { g, angle: i % 2 ? Math.PI : 0, size: 0 };
  });
  let boosterCount = 0;

  const flame = new THREE.Group();
  const outer = new THREE.Mesh(
    teardrop(0.44, 2.6),
    new THREE.MeshBasicMaterial({ color: "#ff7a1f", transparent: true, opacity: 0.88, depthWrite: false, toneMapped: false }),
  );
  const inner = new THREE.Mesh(
    teardrop(0.27, 1.6),
    new THREE.MeshBasicMaterial({ color: "#ffe98a", transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }),
  );
  inner.renderOrder = 2;
  outer.renderOrder = 1;
  flame.add(outer, inner);
  flame.position.y = 0.38;
  group.add(flame);
  const glow = new THREE.PointLight("#ff9a3d", 0, 14, 1.6);
  glow.position.y = -0.8;
  group.add(glow);

  group.traverse((o) => {
    if (o instanceof THREE.Mesh && o !== outer && o !== inner) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  let wanted: Launch | null = null;
  let art: { src: string; img: HTMLImageElement } | null = null;

  function paint(l: Launch) {
    wanted = l;
    if (l.icon && art?.src !== l.icon) {
      const src = l.icon;
      loadImage(src).then((img) => {
        art = { src, img };
        if (wanted?.icon === src) paint(wanted);
      }, () => {});
    }
    const p = paintOf(l.paint);
    const { width: W, height: H } = canvas;
    ctx.fillStyle = p.hull;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = p.trim;
    ctx.fillRect(0, 0, W, H * 0.235);
    ctx.fillRect(0, H * 0.93, W, H * 0.07);
    ctx.fillStyle = p.accent;
    ctx.fillRect(0, H * 0.235, W, H * 0.022);
    // Checkered band above the tail
    const n = 32;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = (i + j) % 2 ? p.hull : p.trim;
        ctx.fillRect((i * W) / n, H * 0.865 + j * 54, W / n + 1, 54);
      }
    const label = l.ticker || "?";
    ctx.fillStyle = p.trim;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const maxLen = H * 0.35;
    ctx.font = `300px "Rubik Wet Paint", sans-serif`;
    const size = Math.min(300, (300 * maxLen) / ctx.measureText(label).width);
    ctx.font = `${size}px "Rubik Wet Paint", sans-serif`;
    for (let i = 0; i <= 4; i++) {
      ctx.save();
      ctx.translate((i * W) / 4, H * 0.665);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(label, 0, size * 0.04);
      ctx.restore();
    }
    if (l.icon && art?.src === l.icon)
      for (let i = 0; i <= 4; i++) {
        const x = W / 8 + (i * W) / 4;
        const y = H * 0.4;
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, 150, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(art.img, x - 150, y - 150, 300, 300);
        ctx.restore();
      }
    livery.needsUpdate = true;
    trimMat.color.set(p.trim);
    accentMat.color.set(p.accent);
    boosterMat.color.set(p.hull);
    boosterCount = l.boosters;
  }

  function update(time: number, dt: number, thrust: number) {
    const k = 1 - Math.exp(-dt * 7);
    boosters.forEach((b, i) => {
      const side = i % 2 ? Math.PI : 0;
      const spread = boosterCount === 4 ? (i < 2 ? 0.42 : -0.42) : 0;
      b.angle += (side + spread - b.angle) * k;
      b.size += ((i < boosterCount ? 1 : 0) - b.size) * k;
      const s = Math.max(0.001, b.size);
      b.g.visible = b.size > 0.01;
      b.g.scale.setScalar(s);
      const r = 1.17 + (1 - s) * 1.2;
      b.g.position.set(Math.cos(b.angle) * r, (1 - s) * 1.4, Math.sin(b.angle) * r);
    });
    flame.visible = thrust > 0.01;
    const f = 1 + Math.sin(time * 23) * 0.06 + Math.sin(time * 37 + 1) * 0.05;
    flame.scale.set(0.5 + thrust * 0.5, Math.max(0.01, thrust * f), 0.5 + thrust * 0.5);
    glow.intensity = thrust * 26 * f;
  }

  return { group, paint, update, dispose: () => livery.dispose() };
}
