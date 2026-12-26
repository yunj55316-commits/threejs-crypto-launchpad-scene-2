/* The living token: a coin with a face, arms and legs. Its origin is at its feet. */
import * as THREE from "three";
import { loadImage } from "../brand/icon";
import { paintOf, type Launch } from "../lib/launch";

export type Act = "idle" | "walk" | "wave" | "cheer" | "fly" | "sleep" | "sad";

export function createCritter() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const face = new THREE.CanvasTexture(canvas);
  face.colorSpace = THREE.SRGBColorSpace;

  const gold = new THREE.MeshPhysicalMaterial({ color: "#bfe23c", roughness: 0.3, metalness: 0.35, clearcoat: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: "#10191d", roughness: 0.6 });
  const white = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.3, emissive: "#ffffff", emissiveIntensity: 0.15 });
  const shoe = new THREE.MeshPhysicalMaterial({ color: "#ee3f27", roughness: 0.4, clearcoat: 0.6 });
  const pink = new THREE.MeshStandardMaterial({ color: "#ff8fae", roughness: 0.8 });

  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  const R = 0.56;
  const coin = new THREE.Group();
  coin.position.y = 0.98;
  body.add(coin);
  add(coin, new THREE.CylinderGeometry(R, R, 0.24, 48), gold).rotation.x = Math.PI / 2;
  add(coin, new THREE.TorusGeometry(R, 0.065, 14, 56), gold, 0, 0, 0.11);
  add(coin, new THREE.TorusGeometry(R, 0.065, 14, 56), gold, 0, 0, -0.11);
  const faceMat = new THREE.MeshStandardMaterial({ map: face, roughness: 0.5 });
  add(coin, new THREE.CircleGeometry(R - 0.04, 48), faceMat, 0, 0, 0.125);
  add(coin, new THREE.CircleGeometry(R - 0.04, 48), faceMat, 0, 0, -0.125).rotation.y = Math.PI;

  const eyes = [-0.18, 0.18].map((x) => {
    const eye = new THREE.Group();
    eye.position.set(x, 0.14, 0.17);
    coin.add(eye);
    add(eye, new THREE.SphereGeometry(0.13, 24, 16), white).scale.z = 0.55;
    const pupil = add(eye, new THREE.SphereGeometry(0.066, 18, 12), skin, 0, 0, 0.075);
    add(pupil, new THREE.SphereGeometry(0.022, 10, 8), white, 0.022, 0.026, 0.056);
    return { eye, pupil };
  });
  const smile = add(coin, new THREE.TorusGeometry(0.12, 0.028, 10, 24, Math.PI), skin, 0, -0.07, 0.17);
  smile.rotation.z = Math.PI;
  for (const x of [-0.32, 0.32]) add(coin, new THREE.SphereGeometry(0.06, 14, 10), pink, x, -0.04, 0.13).scale.set(1.2, 0.8, 0.3);

  // Limbs swing from a pivot at the shoulder or hip
  const limb = (parent: THREE.Object3D, x: number, y: number, length: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    parent.add(pivot);
    add(pivot, new THREE.CapsuleGeometry(0.06, length, 6, 12), skin, 0, -length / 2, 0);
    return pivot;
  };
  const arms = [-1, 1].map((s) => {
    const a = limb(body, s * 0.6, 1, 0.36);
    add(a, new THREE.SphereGeometry(0.1, 16, 12), white, 0, -0.42, 0);
    return a;
  });
  const legs = [-1, 1].map((s) => {
    const l = limb(group, s * 0.2, 0.48, 0.34);
    add(l, new THREE.CapsuleGeometry(0.1, 0.12, 6, 14), shoe, 0, -0.39, 0.07).rotation.x = Math.PI / 2;
    return l;
  });

  let art: { src: string; img: HTMLImageElement } | null = null;
  let wanted: Launch | null = null;

  function paint(l: Launch) {
    wanted = l;
    if (l.icon && art?.src !== l.icon) {
      const src = l.icon;
      loadImage(src).then(
        (img) => {
          art = { src, img };
          if (wanted?.icon === src) paint(wanted);
        },
        () => {},
      );
    }
    const p = paintOf(l.paint);
    ctx.fillStyle = p.trim;
    ctx.fillRect(0, 0, 512, 512);
    if (l.icon && art?.src === l.icon) ctx.drawImage(art.img, 0, 0, 512, 512);
    else {
      const label = `$${l.ticker || "?"}`;
      ctx.fillStyle = p.hull;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `120px "Rubik Wet Paint", sans-serif`;
      const size = Math.min(120, (120 * 340) / ctx.measureText(label).width);
      ctx.font = `${size}px "Rubik Wet Paint", sans-serif`;
      ctx.fillText(label, 256, 408);
    }
    face.needsUpdate = true;
    shoe.color.set(p.accent);
  }

  let phase = 0;
  let blink = 2;

  function update(t: number, dt: number, act: Act, look: THREE.Vector2, energy: number) {
    phase += dt * (act === "walk" ? 8 * energy : 2);
    const walk = act === "walk" ? Math.sin(phase) : 0;
    const k = 1 - Math.exp(-dt * 12);
    const ease = (o: THREE.Object3D, x: number, z: number) => {
      o.rotation.x += (x - o.rotation.x) * k;
      o.rotation.z += (z - o.rotation.z) * k;
    };
    legs.forEach((l, i) => {
      const s = i ? 1 : -1;
      ease(l, act === "fly" ? 0.5 * s : walk * 0.75 * s, act === "cheer" || act === "fly" ? s * 0.35 : 0);
    });
    arms.forEach((a, i) => {
      const s = i ? 1 : -1;
      if (act === "cheer" || act === "fly") ease(a, 0, s * (2.5 + Math.sin(t * 14 + i) * 0.25));
      else if (act === "wave" && i) ease(a, 0, 2.3 + Math.sin(t * 9) * 0.45);
      else ease(a, -walk * 0.7 * s, s * (act === "sad" || act === "sleep" ? 0.08 : 0.38));
    });
    body.position.y = act === "walk" ? Math.abs(Math.cos(phase)) * 0.09 : Math.sin(t * 2.2) * 0.022;
    coin.scale.y = 1 + Math.sin(t * 2.2) * 0.018; // breathing
    body.rotation.x += ((act === "sleep" ? 0.22 : act === "sad" ? 0.14 : 0) - body.rotation.x) * k;
    body.rotation.z = walk * 0.07;

    blink -= dt;
    if (blink < -0.13) blink = 1.6 + Math.random() * 3;
    const lid = act === "sleep" || blink < 0 ? 0.08 : 1;
    for (const { eye, pupil } of eyes) {
      eye.scale.y += (lid - eye.scale.y) * Math.min(1, dt * 30);
      pupil.position.x = look.x * 0.04;
      pupil.position.y = look.y * 0.035;
    }
    smile.rotation.z = act === "sad" ? 0 : Math.PI;
    smile.scale.setScalar(act === "cheer" ? 1.35 : 1);
  }

  return { group, paint, update, dispose: () => face.dispose() };
}
