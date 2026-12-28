import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { paintOf, type Launch } from "../lib/launch";
import { smooth } from "../lib/track";

export const PLANET_R = 40;
export const PLANET_Y = -40.35;
export const MOON_R = 14;
export const MOON_TOP = 150;
export const MOON_Y = MOON_TOP - MOON_R;

/** Small seeded generator so the world is identical on every visit. */
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const matte = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });

const UP = new THREE.Vector3(0, 1, 0);

export function createWorld(scene: THREE.Scene) {
  const rand = rng(77);
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  /* ---------- Home planet ---------- */
  const home = new THREE.Group();
  scene.add(home);
  const ground = add(home, new THREE.SphereGeometry(PLANET_R, 128, 96), matte("#101c3a"), 0, PLANET_Y, 0);
  ground.castShadow = false;

  const onPlanet = (o: THREE.Object3D, angle: number, dist: number, lift = 0) => {
    const a = dist / PLANET_R;
    const dir = new THREE.Vector3(Math.sin(a) * Math.cos(angle), Math.cos(a), Math.sin(a) * Math.sin(angle));
    o.position.copy(dir).multiplyScalar(PLANET_R + lift).add(new THREE.Vector3(0, PLANET_Y, 0));
    o.quaternion.setFromUnitVectors(UP, dir);
  };

  const concrete = matte("#2a3658", 0.5);
  const red = matte("#1f8f78", 0.5);
  const yellow = matte("#bfe23c", 0.5);
  const navy = matte("#0d1328", 0.6);

  add(home, new THREE.CylinderGeometry(4.1, 4.5, 0.6, 72), concrete, 0, -0.42, 0);
  add(home, new THREE.CylinderGeometry(2.3, 2.3, 0.12, 64), navy, 0, -0.07, 0);
  const padRing = add(home, new THREE.TorusGeometry(3.2, 0.07, 12, 80), yellow, 0, -0.11, 0);
  padRing.rotation.x = Math.PI / 2;

  // Gantry tower
  const tower = new THREE.Group();
  tower.position.set(-3.45, -0.1, -2.3);
  tower.rotation.y = -0.4;
  home.add(tower);
  const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) => {
    const m = add(tower, new THREE.CapsuleGeometry(r, a.distanceTo(b), 4, 10), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const w = 0.5;
  const corners = [[-w, -w], [w, -w], [w, w], [-w, w]];
  for (const [x, z] of corners) bar(v(x, 0, z), v(x, 5.6, z), 0.07, red);
  for (let l = 0; l < 5; l++)
    corners.forEach(([x, z], i) => {
      const [nx, nz] = corners[(i + 1) % 4];
      const y = l * 1.12;
      bar(v(x, y + 1.12, z), v(nx, y + 1.12, nz), 0.05, red);
      bar(v(x, y, z), v(nx, y + 1.12, nz), 0.035, red);
    });
  add(tower, new THREE.BoxGeometry(1.3, 0.14, 1.3), yellow, 0, 5.72, 0);
  const arm = new THREE.Group();
  arm.position.set(w, 3.9, 0);
  tower.add(arm);
  const armBeam = add(arm, new THREE.CapsuleGeometry(0.1, 1.2, 6, 14), yellow, 0.65, 0, 0);
  armBeam.rotation.z = Math.PI / 2;

  // Fuel tanks, hangar and trees
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Group();
    add(t, new THREE.CapsuleGeometry(0.75, 0.9, 12, 32), i === 1 ? yellow : concrete, 0, 1.1, 0);
    onPlanet(t, 0.35 - i * 0.26, 8.6 + i * 0.5);
    home.add(t);
  }
  const hangar = new THREE.Group();
  const shed = add(hangar, new THREE.CylinderGeometry(1.7, 1.7, 4, 40, 1, false, 0, Math.PI), red);
  shed.rotation.z = Math.PI / 2;
  onPlanet(hangar, -2.35, 12, -0.05);
  home.add(hangar);

  const leafA = matte("#2c7a78");
  const leafB = matte("#2a4a86");
  const trunk = matte("#3a3054");
  for (let i = 0; i < 80; i++) {
    const t = new THREE.Group();
    const s = 0.6 + rand() * 0.8;
    add(t, new THREE.CylinderGeometry(0.1, 0.13, 0.7, 8), trunk, 0, 0.3, 0);
    if (rand() > 0.45) add(t, new THREE.IcosahedronGeometry(0.62, 3), leafA, 0, 1.1, 0);
    else add(t, new THREE.ConeGeometry(0.6, 1.6, 20), leafB, 0, 1.3, 0);
    t.scale.setScalar(s);
    // Leave the front of the pad open for the camera
    const ang = Math.PI + 0.8 + rand() * (Math.PI - 0.8);
    onPlanet(t, i % 6 === 0 ? rand() * 6.28 : ang, i % 6 === 0 ? 27 + rand() * 12 : 9.5 + rand() * 24);
    home.add(t);
  }

  /* ---------- Clouds ---------- */
  const cloudMat = matte("#c9cdfa", 1);
  cloudMat.emissive.set("#5a4fa8");
  cloudMat.emissiveIntensity = 0.28;
  const clouds: { g: THREE.Group; x: number; s: number; base: number }[] = [];
  const puffGeo = new THREE.IcosahedronGeometry(1, 4);
  for (let i = 0; i < 26; i++) {
    const g = new THREE.Group();
    const n = 4 + Math.floor(rand() * 3);
    for (let j = 0; j < n; j++) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      const k = (j / (n - 1)) * 2 - 1;
      m.position.set(k * 1.9, (1 - k * k) * 0.45, (rand() - 0.5) * 0.9);
      m.scale.setScalar(0.65 + (1 - Math.abs(k)) * 0.6 + rand() * 0.2);
      m.scale.y *= 0.8;
      g.add(m);
    }
    const ang = rand() * Math.PI * 2;
    const low = i < 7;
    const dist = low ? 19 + rand() * 14 : 6 + rand() * 13;
    const y = low ? 6 + rand() * 6 : 14 + rand() * 27;
    g.position.set(Math.cos(ang) * dist, y, low ? -Math.abs(Math.sin(ang) * dist) - 9 : Math.sin(ang) * dist);
    g.scale.setScalar(0.7 + rand() * 0.8);
    scene.add(g);
    clouds.push({ g, x: g.position.x, s: rand() * 6, base: g.scale.x });
  }

  /* ---------- Stars ---------- */
  const starPos = new Float32Array(1500 * 3);
  for (let i = 0; i < 1500; i++) {
    const u = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const r = 170;
    const q = Math.sqrt(1 - u * u);
    starPos.set([Math.cos(a) * q * r, u * r, Math.sin(a) * q * r], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const dot = document.createElement("canvas");
  dot.width = dot.height = 32;
  const dctx = dot.getContext("2d")!;
  dctx.fillStyle = "#fff";
  dctx.arc(16, 16, 14, 0, 7);
  dctx.fill();
  const starMat = new THREE.PointsMaterial({
    color: "#efffc2",
    map: new THREE.CanvasTexture(dot),
    size: 0.75,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  /* ---------- Coin belt ---------- */
  const flat = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
  const rimA = new THREE.TorusGeometry(0.44, 0.065, 10, 36);
  rimA.rotateX(Math.PI / 2);
  rimA.translate(0, 0.07, 0);
  const rimB = rimA.clone().translate(0, -0.14, 0);
  const bolt = new THREE.CylinderGeometry(0.2, 0.2, 0.2, 4);
  const coinGeo = mergeGeometries([new THREE.CylinderGeometry(0.48, 0.48, 0.14, 36), rimA, rimB, bolt].map(flat))!;
  const coinMat = new THREE.MeshPhysicalMaterial({
    color: "#bfe23c",
    roughness: 0.28,
    metalness: 0.35,
    clearcoat: 0.6,
  });
  const COINS = 130;
  const coins = new THREE.InstancedMesh(coinGeo, coinMat, COINS);
  coins.frustumCulled = false;
  const belt = Array.from({ length: COINS }, (_, i) => ({
    a: (i / COINS) * Math.PI * 2 + rand() * 0.1,
    r: 5.6 + rand() * 3,
    y: (rand() - 0.5) * 1.5,
    s: 0.45 + rand() * 0.75,
    spin: 0.3 + rand() * 0.8,
  }));
  const beltGroup = new THREE.Group();
  beltGroup.position.set(0, 109.5, 0);
  beltGroup.rotation.set(0.24, 0, -0.2);
  beltGroup.add(coins);
  scene.add(beltGroup);

  /* ---------- Ringed neighbour ---------- */
  const neighbour = new THREE.Group();
  add(neighbour, new THREE.SphereGeometry(5, 64, 48), matte("#1f8f78", 0.7));
  const ring = add(neighbour, new THREE.TorusGeometry(8, 0.7, 12, 120), matte("#bfe23c", 0.7));
  ring.scale.z = 0.12;
  ring.rotation.set(1.25, 0.3, 0);
  neighbour.position.set(26, 92, -62);
  scene.add(neighbour);

  /* ---------- Moon ---------- */
  const moonGeo = new THREE.SphereGeometry(MOON_R, 220, 160);
  const craters = Array.from({ length: 46 }, () => {
    const u = rand() * 2 - 1;
    const a = rand() * 6.28;
    const q = Math.sqrt(1 - u * u);
    return { d: new THREE.Vector3(q * Math.cos(a), u, q * Math.sin(a)), r: 0.07 + rand() * 0.16 };
  }).filter((c) => c.d.y < 0.93);
  const pos = moonGeo.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).normalize();
    let h = 0;
    for (const c of craters) {
      const d = p.distanceTo(c.d) / c.r;
      if (d < 1) h -= (1 - d * d) * c.r * 2.6;
      else if (d < 1.35) h += Math.sin(((d - 1) / 0.35) * Math.PI) * c.r * 0.7;
    }
    p.multiplyScalar(MOON_R + h);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  moonGeo.computeVertexNormals();
  const moon = add(scene, moonGeo, matte("#dcef9a", 0.95), 0, MOON_Y, 0);
  moon.castShadow = false;

  /* ---------- Flag ---------- */
  const flag = new THREE.Group();
  flag.position.set(2.15, MOON_TOP - 0.3, -0.3);
  flag.scale.setScalar(0.85);
  scene.add(flag);
  const pole = add(flag, new THREE.CapsuleGeometry(0.05, 3, 6, 12), concrete, 0, 1.5, 0);
  pole.castShadow = true;
  const flagCanvas = document.createElement("canvas");
  flagCanvas.width = 768;
  flagCanvas.height = 480;
  const fctx = flagCanvas.getContext("2d")!;
  const flagTex = new THREE.CanvasTexture(flagCanvas);
  flagTex.colorSpace = THREE.SRGBColorSpace;
  const clothGeo = new THREE.PlaneGeometry(1.9, 1.18, 24, 8);
  clothGeo.translate(0.98, 0, 0);
  const cloth = add(
    flag,
    clothGeo,
    new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.8 }),
    0,
    2.4,
    0,
  );

  function paint(l: Launch) {
    const c = paintOf(l.paint);
    fctx.fillStyle = c.trim;
    fctx.fillRect(0, 0, 768, 480);
    fctx.fillStyle = c.hull;
    fctx.textAlign = "center";
    fctx.textBaseline = "middle";
    fctx.font = `240px "Rubik Wet Paint", sans-serif`;
    const size = Math.min(240, (240 * 660) / fctx.measureText(l.ticker || "?").width);
    fctx.font = `${size}px "Rubik Wet Paint", sans-serif`;
    fctx.fillText(l.ticker || "?", 384, 250);
    flagTex.needsUpdate = true;
  }

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const sc = new THREE.Vector3();
  const at = new THREE.Vector3();

  function update(time: number, chapter: number, focus: THREE.Vector3, eye: THREE.Vector3) {
    const inFlight = smooth(2.15, 2.7, chapter);
    const reach = eye.distanceTo(focus);
    home.visible = chapter < 5.2;
    moon.visible = flag.visible = chapter > 4;
    neighbour.visible = chapter > 3.4;
    neighbour.rotation.y = time * 0.05;
    beltGroup.visible = chapter > 4.6;
    arm.rotation.y = Math.min(1, Math.max(0, (chapter - 1.25) / 0.4)) * 1.7;
    for (const c of clouds) {
      c.g.visible = chapter < 5;
      c.g.position.x = c.x + Math.sin(time * 0.12 + c.s) * 1.1;
      // In flight, clouds between the camera and the rocket melt away so they never bury the copy
      const behind = smooth(reach - 1, reach + 7, eye.distanceTo(c.g.position));
      c.g.scale.setScalar(Math.max(0.001, c.base * (1 - inFlight * (1 - behind))));
    }
    stars.position.copy(focus);
    stars.rotation.y = time * 0.004;
    starMat.opacity = Math.min(1, Math.max(0, (chapter - 3.5) / 1.2)) * 0.95;
    if (beltGroup.visible) {
      belt.forEach((b, i) => {
        const a = b.a + time * 0.07;
        at.set(Math.cos(a) * b.r, b.y + Math.sin(time * 0.6 + b.a * 5) * 0.16, Math.sin(a) * b.r);
        q.setFromEuler(e.set(time * b.spin + i, i * 1.7, time * b.spin * 0.4));
        coins.setMatrixAt(i, m4.compose(at, q, sc.setScalar(b.s)));
      });
      coins.instanceMatrix.needsUpdate = true;
    }
    if (flag.visible) {
      const cp = clothGeo.attributes.position;
      for (let i = 0; i < cp.count; i++) {
        const x = cp.getX(i);
        cp.setZ(i, Math.sin(x * 3.4 - time * 2.4) * 0.09 * x);
      }
      cp.needsUpdate = true;
      clothGeo.computeVertexNormals();
      cloth.rotation.y = Math.sin(time * 0.3) * 0.08;
    }
  }

  return { update, paint };
}
