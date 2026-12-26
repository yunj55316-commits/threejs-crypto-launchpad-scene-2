import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { BRAND as C, CROWN_DOTS, DRIPS, EARS, EYES, isHouseBrand, LINES, PATHS, RING } from "../brand/logo";
import type { Launch } from "../lib/launch";
import { clamp, smooth } from "../lib/track";
import { createIcon3D } from "./icon3d";

/* Artboard pixels to world units, y flipped. */
const K = 1 / 260;
const X = (x: number) => (x - 968) * K;
const Y = (y: number) => (940 - y) * K;

const parse = (d: string) => new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`).paths[0];
const toShapes = (d: string) =>
  SVGLoader.createShapes(parse(d)).map((s) => new THREE.Shape(s.getPoints(14).map((p) => new THREE.Vector2(X(p.x), Y(p.y)))));

/*
 * Cartoon shading without lights: faces keep the exact logo colour, sides darken
 * as the badge gains depth. At zero depth it is indistinguishable from 2D art.
 */
export function createBadge(calm: boolean) {
  const group = new THREE.Group();
  const depth = new THREE.Group(); // squashed along z while the art is "2D"
  group.add(depth);

  const sides: { mat: THREE.MeshBasicMaterial; base: THREE.Color }[] = [];
  const skin = (color: string) => {
    const face = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const side = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    sides.push({ mat: side, base: new THREE.Color(color) });
    return [face, side];
  };

  /** An extruded layer whose front face sits at `front`. */
  const slab = (parent: THREE.Object3D, shapes: THREE.Shape | THREE.Shape[], color: string, front: number, thick: number) => {
    const bevel = Math.min(0.035, thick / 3);
    const geo = new THREE.ExtrudeGeometry(shapes, {
      depth: thick,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel * 0.6,
      bevelSegments: 3,
    });
    geo.translate(0, 0, front - thick - bevel);
    const mesh = new THREE.Mesh(geo, skin(color));
    parent.add(mesh);
    return mesh;
  };

  const inkMat = new THREE.MeshBasicMaterial({ color: C.line, toneMapped: false });

  /** Ink outline that follows an SVG path. */
  const stroke = (parent: THREE.Object3D, d: string, z: number, radius = 5.5 * K) => {
    for (const sub of parse(d).subPaths) {
      const pts = sub.getPoints(10).map((p) => new THREE.Vector3(X(p.x), Y(p.y), z));
      const curve = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 1; i < pts.length; i++)
        if (pts[i].distanceTo(pts[i - 1]) > 1e-4) curve.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
      parent.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(24, pts.length * 3), radius, 6), inkMat));
    }
  };

  const oval = (cx: number, cy: number, rx: number, ry: number) => {
    const s = new THREE.Shape();
    s.absellipse(X(cx), Y(cy), rx * K, ry * K, 0, Math.PI * 2);
    return s;
  };

  /* ---------- Shield ---------- */
  const shield = new THREE.Group();
  depth.add(shield);
  slab(shield, toShapes(PATHS.shield), C.lime, 0, 0.55);
  slab(shield, toShapes(PATHS.field), C.teal, 0.1, 0.08);
  stroke(shield, PATHS.shield, 0.02);

  /* ---------- The T and its ring ---------- */
  const emblem = new THREE.Group();
  depth.add(emblem);
  slab(emblem, [...toShapes(PATHS.tBar), ...toShapes(PATHS.tStem)], C.white, 0.3, 0.2);
  const ringTilt = Math.acos(RING.ry / RING.rx);
  const ring = new THREE.Group();
  ring.position.set(X(RING.x), Y(RING.y), 0.2);
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(RING.rx * K, (RING.width / 2) * K, 12, 96),
    new THREE.MeshBasicMaterial({ color: C.white, toneMapped: false }),
  );
  const moonlet = new THREE.Mesh(new THREE.SphereGeometry(30 * K, 20, 14), skin(C.lime)[0]);
  ring.add(torus, moonlet);
  emblem.add(ring);

  /* ---------- Uploaded picture as a 3D icon. It replaces the whole house logo. ---------- */
  const coin = createIcon3D(1060 * K, 0.55);
  coin.group.position.set(0, Y(850), 0.3);
  depth.add(coin.group);

  /* ---------- Crown ---------- */
  const crown = new THREE.Group();
  depth.add(crown);
  slab(crown, toShapes(PATHS.crownBack), C.line, 0.45, 0.2);
  slab(crown, [...toShapes(PATHS.crown), ...toShapes(PATHS.crownBand)], C.lime, 0.56, 0.16);
  for (const d of CROWN_DOTS) {
    slab(crown, oval(d.x, d.y, d.r + 6, d.r + 6), C.line, 0.45, 0.18);
    slab(crown, oval(d.x, d.y, d.r, d.r), C.lime, 0.56, 0.16);
  }
  const tagCanvas = document.createElement("canvas");
  tagCanvas.width = 512;
  tagCanvas.height = 160;
  const tagTex = new THREE.CanvasTexture(tagCanvas);
  tagTex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Mesh(
    new THREE.PlaneGeometry(256 * K, 80 * K),
    new THREE.MeshBasicMaterial({ map: tagTex, transparent: true, depthWrite: false, toneMapped: false }),
  );
  tag.position.set(X(1092), Y(345), 0.62);
  tag.rotation.z = -0.32;
  crown.add(tag);

  /* ---------- The junkie ---------- */
  const PIVOT = new THREE.Vector3(X(840), Y(1350), 0);
  const neck = new THREE.Group();
  neck.position.copy(PIVOT);
  const head = new THREE.Group(); // children keep artboard positions
  head.position.copy(PIVOT).negate();
  neck.add(head);
  depth.add(neck);
  for (const e of EARS) {
    slab(head, oval(e.x, e.y, e.rx + 6, e.ry + 6), C.line, 0.58, 0.14);
    slab(head, oval(e.x, e.y, e.rx, e.ry), C.skin, 0.64, 0.12);
  }
  slab(head, toShapes(PATHS.face), C.skin, 0.72, 0.34);
  stroke(head, PATHS.face, 0.71);
  slab(head, toShapes(PATHS.stubble), C.skinShade, 0.74, 0.03);
  slab(head, toShapes(PATHS.hair), C.hair, 0.86, 0.34);
  stroke(head, PATHS.hair, 0.86);

  const eyes = [
    { d: PATHS.eyeL, pupil: EYES.left },
    { d: PATHS.eyeR, pupil: EYES.right },
  ].map(({ d, pupil }) => {
    const eye = new THREE.Group();
    const inner = new THREE.Group();
    eye.position.y = Y(pupil.y);
    inner.position.y = -Y(pupil.y);
    eye.add(inner);
    head.add(eye);
    slab(inner, toShapes(d), C.white, 0.9, 0.08);
    stroke(inner, d, 0.9);
    const dot = slab(inner, oval(pupil.x, pupil.y, pupil.r, pupil.r), C.line, 0.95, 0.04);
    return { eye, dot };
  });
  Object.values(LINES).forEach((d) => stroke(head, d, 0.93, 6 * K));

  /* ---------- Dripping wordmark ---------- */
  const wordCanvas = document.createElement("canvas");
  wordCanvas.width = 2048;
  wordCanvas.height = 420;
  const wordTex = new THREE.CanvasTexture(wordCanvas);
  wordTex.colorSpace = THREE.SRGBColorSpace;
  wordTex.anisotropy = 8;
  const word = new THREE.Group();
  word.position.set(0, Y(1645), 0);
  depth.add(word);
  const wordGeo = new THREE.PlaneGeometry(1500 * K, (1500 * K * 420) / 2048);
  const LAYERS = 10;
  for (let i = 0; i < LAYERS; i++) {
    const front = i === LAYERS - 1;
    const mat = new THREE.MeshBasicMaterial({ map: wordTex, alphaTest: 0.5, toneMapped: false });
    if (!front) sides.push({ mat, base: new THREE.Color("#ffffff") });
    const plane = new THREE.Mesh(wordGeo, mat);
    plane.position.z = 0.1 + i * 0.028;
    word.add(plane);
  }

  /* ---------- Falling slime ---------- */
  const dropMat = skin(C.lime)[0];
  const dropGeo = new THREE.SphereGeometry(17 * K, 14, 12);
  const drops = DRIPS.map((d, i) => {
    const m = new THREE.Mesh(dropGeo, dropMat);
    depth.add(m);
    return { m, x: X(d.x), y: Y(d.y), offset: (i * 0.618) % 1 };
  });

  /* ---------- Painting ---------- */
  let current: Launch | null = null;

  function lettering() {
    if (!current) return;
    const text = (current.name.trim() || current.ticker || "?").toUpperCase();
    const g = wordCanvas.getContext("2d")!;
    g.clearRect(0, 0, 2048, 420);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `250px "Rubik Wet Paint", sans-serif`;
    const px = Math.min(250, (250 * 1940) / g.measureText(text).width);
    g.font = `${px}px "Rubik Wet Paint", sans-serif`;
    g.lineJoin = "round";
    g.strokeStyle = C.line;
    g.lineWidth = 22;
    g.strokeText(text, 1024, 215);
    g.fillStyle = C.lime;
    g.fillText(text, 1024, 215);
    wordTex.needsUpdate = true;

    const t = tagCanvas.getContext("2d")!;
    t.clearRect(0, 0, 512, 160);
    t.textAlign = "center";
    t.textBaseline = "middle";
    t.fillStyle = C.line;
    t.font = `110px "Rubik Wet Paint", sans-serif`;
    t.fillText(isHouseBrand(current.ticker, current.icon) ? "DrMax" : current.ticker || "?", 256, 85, 490);
    tagTex.needsUpdate = true;
  }
  document.fonts.load('200px "Rubik Wet Paint"').then(lettering, () => {});

  let age = calm ? 10 : 0;
  const look = new THREE.Vector2();

  return {
    group,
    setLaunch(l: Launch) {
      const changed = current !== null && current.icon !== l.icon;
      current = l;
      // With their own picture, none of the house logo is shown
      shield.visible = emblem.visible = crown.visible = neck.visible = !l.icon;
      coin.set(l.icon);
      if (changed && !calm) age = 0;
      lettering();
    },
    replay() {
      if (!calm) age = 0;
    },
    /** How far the art has stood up, 0 = flat, 1 = fully 3D. */
    morph: () => smooth(0.8, 2.6, age),
    update(time: number, dt: number, pointer: THREE.Vector2, excite: number) {
      age += dt;
      const m = smooth(0.8, 2.6, age);
      const pop = Math.sin(clamp((age - 0.8) / 2.2) * Math.PI * 3) * (1 - clamp((age - 0.8) / 2.2)) * 0.07;
      depth.scale.set(1 + pop, 1 + pop, 0.02 + 0.98 * m);
      for (const s of sides) s.mat.color.copy(s.base).multiplyScalar(1 - 0.5 * m);

      // Layers pull apart into a diorama
      const bob = calm ? 0 : m;
      emblem.position.z = 1.3 * m;
      crown.position.set(0, Math.sin(time * 2.1) * 0.05 * bob + Math.sin(clamp((age - 1.6) / 1.1) * Math.PI) * 0.9, 0.7 * m);
      neck.position.z = 1.35 * m;
      neck.position.y = PIVOT.y + Math.sin(time * 1.7) * 0.06 * bob;
      word.position.z = 0.9 * m;

      look.lerp(pointer, 1 - Math.exp(-dt * 6));
      neck.rotation.set(-look.y * 0.22 * m, look.x * 0.35 * m, Math.sin(time * 1.1) * 0.035 * bob);
      const blink = !calm && time % 3.4 < 0.13 ? 0.12 : 1;
      for (const e of eyes) {
        const wink = !calm && e === eyes[1] && time % 7.3 > 7 ? 0.12 : 1;
        e.eye.scale.y = Math.min(blink, wink) * (1 + excite * 0.55 * m);
        e.dot.position.set(look.x * 14 * K * m, look.y * 6 * K * m, 0);
      }

      ring.rotation.set(-ringTilt * m, Math.sin(time * 0.9) * 0.16 * bob, 0);
      ring.scale.y = Math.cos(ringTilt * (1 - m));
      const a = time * 1.6;
      moonlet.visible = m > 0.6;
      moonlet.position.set(Math.cos(a) * RING.rx * K, Math.sin(a) * RING.rx * K, 0);

      coin.group.rotation.set(-look.y * 0.25 * m, look.x * 0.45 * m + Math.sin(time * 0.8) * 0.3 * bob, Math.sin(time * 1.2) * 0.03 * bob);
      coin.group.position.y = Y(850) + Math.sin(time * 1.6) * 0.07 * bob;

      for (const d of drops) {
        const p = (time * 0.55 + d.offset) % 1;
        const grow = Math.min(1, p * 3);
        d.m.visible = m > 0.7 && !calm && !current?.icon;
        d.m.position.set(d.x, d.y - Math.max(0, p - 0.33) ** 2 * 3.4, 0);
        d.m.scale.set(grow, grow * (1 + p * 0.8), grow * (1 - smooth(0.85, 1, p)));
      }
    },
    dispose() {
      coin.dispose();
      wordTex.dispose();
      tagTex.dispose();
    },
  };
}
