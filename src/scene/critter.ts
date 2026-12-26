/*
 * The little guy. By default he is the Crypto Junkie mascot from the logo, in 3D.
 * Upload a picture and he becomes that picture as a 3D icon, with no house branding.
 * His origin is at his feet.
 */
import * as THREE from "three";
import { BRAND as C } from "../brand/logo";
import { paintOf, type Launch } from "../lib/launch";
import { createIcon3D } from "./icon3d";

export type Act = "idle" | "walk" | "wave" | "cheer" | "fly" | "sleep" | "sad" | "dance" | "spin";

export function createCritter() {
  const group = new THREE.Group();
  const body = new THREE.Group(); // everything above the hips
  group.add(body);

  const toon = (color: string, roughness = 0.55) => new THREE.MeshStandardMaterial({ color, roughness });
  const skin = toon(C.skin, 0.65);
  const shade = toon(C.skinShade, 0.8);
  const hair = toon(C.hair, 0.75);
  const lime = new THREE.MeshPhysicalMaterial({ color: C.lime, roughness: 0.28, metalness: 0.3, clearcoat: 0.8, side: THREE.DoubleSide });
  const teal = toon(C.teal);
  const ink = toon(C.line, 0.5);
  const white = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.3, emissive: "#ffffff", emissiveIntensity: 0.18 });
  const shoe = new THREE.MeshPhysicalMaterial({ color: "#ee3f27", roughness: 0.4, clearcoat: 0.6 });
  const pink = toon("#ff8f8f", 0.8);
  const sleeve = toon(C.teal);

  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const ball = (r: number) => new THREE.SphereGeometry(r, 28, 20);
  const capsule = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 14);

  /* ---------- Eyes, shared by both looks ---------- */
  type Eye = { eye: THREE.Group; pupil: THREE.Mesh };
  const makeEye = (parent: THREE.Object3D, x: number, y: number, z: number, r: number): Eye => {
    const eye = new THREE.Group();
    eye.position.set(x, y, z);
    parent.add(eye);
    add(eye, ball(r), white).scale.z = 0.6;
    const pupil = add(eye, ball(r * 0.5), ink, 0, 0, r * 0.5);
    add(pupil, ball(r * 0.17), white, r * 0.18, r * 0.2, r * 0.45);
    return { eye, pupil };
  };

  /* ---------- The Junkie: hoodie, head, hair and crown ---------- */
  const junkie = new THREE.Group();
  body.add(junkie);
  add(junkie, capsule(0.27, 0.18), teal, 0, 0.72, 0).scale.z = 0.82;
  // Brand badge on his chest: the ringed T
  add(junkie, new THREE.BoxGeometry(0.21, 0.055, 0.04), white, 0, 0.82, 0.235);
  add(junkie, new THREE.BoxGeometry(0.06, 0.18, 0.04), white, 0, 0.71, 0.235);
  add(junkie, new THREE.TorusGeometry(0.155, 0.016, 8, 40), lime, 0, 0.77, 0.24).scale.y = 0.32;
  add(junkie, new THREE.TorusGeometry(0.17, 0.065, 10, 32), lime, 0, 0.98, 0).rotation.x = Math.PI / 2;

  const head = new THREE.Group(); // pivots at the neck
  head.position.set(0, 1.02, 0);
  junkie.add(head);
  const skull = new THREE.Group();
  skull.position.y = 0.4;
  head.add(skull);
  add(skull, ball(0.43), skin).scale.set(1, 0.98, 0.94);
  for (const s of [-1, 1]) {
    add(skull, ball(0.11), skin, s * 0.43, -0.02, 0).scale.set(0.7, 1, 0.6);
    add(skull, ball(0.05), shade, s * 0.465, -0.02, 0.04).scale.set(0.5, 1, 0.5);
    add(skull, ball(0.07), pink, s * 0.27, -0.1, 0.31).scale.set(1.2, 0.7, 0.35);
  }
  // Stubble along the chin
  add(skull, new THREE.SphereGeometry(0.434, 28, 16, 0, Math.PI * 2, Math.PI * 0.74, Math.PI * 0.26), shade).scale.set(1, 0.98, 0.945);
  const eyes = [makeEye(skull, -0.15, 0.03, 0.36, 0.115), makeEye(skull, 0.15, 0.04, 0.36, 0.105)];
  const brows = [-1, 1].map((s) => add(skull, capsule(0.022, 0.14), hair, s * 0.15, 0.19, 0.41));
  add(skull, ball(0.05), shade, 0.02, -0.07, 0.41).scale.set(0.9, 0.75, 0.8);
  const smirk = add(skull, new THREE.TorusGeometry(0.11, 0.022, 8, 24, Math.PI), ink, 0.04, -0.15, 0.385);
  const mouthOpen = add(skull, ball(0.075), ink, 0.04, -0.21, 0.36);
  mouthOpen.visible = false;

  // Messy hair: a cap, a fringe of spikes and sideburns
  const mop = new THREE.Group();
  skull.add(mop);
  add(mop, new THREE.SphereGeometry(0.455, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.36), hair, 0, 0.01, -0.02).rotation.x = -0.28;
  add(mop, new THREE.SphereGeometry(0.45, 28, 16, Math.PI, Math.PI, Math.PI * 0.2, Math.PI * 0.48), hair);
  const spike = (x: number, y: number, z: number, rx: number, rz: number, len: number) =>
    add(mop, new THREE.ConeGeometry(0.1, len, 10), hair, x, y, z).rotation.set(rx, 0, rz);
  spike(-0.25, 0.3, 0.3, 2.5, -0.5, 0.28);
  spike(-0.07, 0.35, 0.34, 2.3, -0.25, 0.25);
  spike(0.14, 0.35, 0.32, 2.2, 0.55, 0.3);
  spike(-0.42, 0.22, 0.05, 0.2, 1.9, 0.3);
  spike(0.42, 0.22, 0.02, 0.1, -1.9, 0.3);
  spike(-0.3, 0.3, -0.28, -1, 0.9, 0.3);
  spike(0.28, 0.3, -0.3, -1, -0.9, 0.3);
  for (const s of [-1, 1]) add(mop, capsule(0.04, 0.14), hair, s * 0.4, 0.09, 0.14);

  // The crown, tipped to one side as in the logo
  const crown = new THREE.Group();
  skull.add(crown);
  add(crown, new THREE.CylinderGeometry(0.24, 0.22, 0.1, 32, 1, true), lime);
  add(crown, new THREE.TorusGeometry(0.225, 0.022, 8, 40), ink, 0, -0.05, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    add(crown, new THREE.ConeGeometry(0.075, 0.2, 8), lime, Math.sin(a) * 0.205, 0.14, Math.cos(a) * 0.205);
    add(crown, ball(0.035), lime, Math.sin(a) * 0.205, 0.265, Math.cos(a) * 0.205);
  }

  /* ---------- The uploaded look: your picture, in 3D ---------- */
  const custom = new THREE.Group();
  custom.visible = false;
  body.add(custom);
  const icon = createIcon3D(1.15, 0.22);
  const iconHolder = new THREE.Group();
  iconHolder.position.y = 1.08;
  iconHolder.add(icon.group);
  custom.add(iconHolder);
  // Eyes perch on top so the artwork itself is never covered
  const iconEyes = [makeEye(iconHolder, -0.17, 0.63, 0.02, 0.13), makeEye(iconHolder, 0.17, 0.63, 0.02, 0.13)];

  /* ---------- Limbs swing from a pivot at the shoulder or hip ---------- */
  const limb = (parent: THREE.Object3D, x: number, y: number, length: number, mat: THREE.Material) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    parent.add(pivot);
    add(pivot, capsule(0.07, length), mat, 0, -length / 2, 0);
    return pivot;
  };
  const arms = [-1, 1].map((s) => {
    const a = limb(body, s * 0.3, 0.88, 0.32, sleeve);
    add(a, ball(0.095), skin, 0, -0.4, 0);
    return a;
  });
  const legs = [-1, 1].map((s) => {
    const l = limb(group, s * 0.15, 0.5, 0.34, ink);
    add(l, capsule(0.11, 0.12), shoe, 0, -0.39, 0.07).rotation.x = Math.PI / 2;
    add(l, capsule(0.045, 0.2), white, 0, -0.46, 0.08).rotation.x = Math.PI / 2;
    return l;
  });

  let isCustom = false;

  function paint(l: Launch) {
    isCustom = !!l.icon;
    junkie.visible = !isCustom;
    custom.visible = isCustom;
    icon.set(l.icon);
    // Arms attach to the edge of whichever body is showing
    arms.forEach((a, i) => a.position.set((i ? 1 : -1) * (isCustom ? 0.54 : 0.3), isCustom ? 1.02 : 0.88, 0));
    sleeve.color.set(isCustom ? C.line : C.teal);
    shoe.color.set(paintOf(l.paint).accent);
  }

  let phase = 0;
  let blink = 2;
  let glance = 0;
  const wander = new THREE.Vector2();
  const gaze = new THREE.Vector2();

  function update(t: number, dt: number, act: Act, look: THREE.Vector2, energy: number, talking: boolean) {
    phase += dt * (act === "walk" ? 8 * energy : act === "dance" ? 7 : 2);
    const walk = act === "walk" ? Math.sin(phase) : 0;
    const beat = act === "dance" ? Math.sin(phase) : 0;
    const k = 1 - Math.exp(-dt * 12);
    const ease = (o: THREE.Object3D, x: number, z: number) => {
      o.rotation.x += (x - o.rotation.x) * k;
      o.rotation.z += (z - o.rotation.z) * k;
    };
    legs.forEach((l, i) => {
      const s = i ? 1 : -1;
      const spread = act === "cheer" || act === "fly" ? s * 0.35 : act === "dance" ? s * 0.12 + beat * 0.2 : 0;
      ease(l, act === "fly" ? 0.5 * s : walk * 0.75 * s, spread);
    });
    arms.forEach((a, i) => {
      const s = i ? 1 : -1;
      if (act === "cheer" || act === "fly") ease(a, 0, s * (2.5 + Math.sin(t * 14 + i) * 0.25));
      else if (act === "wave" && i) ease(a, 0, 2.3 + Math.sin(t * 9) * 0.45);
      else if (act === "dance") ease(a, -0.3, s * (1.5 + beat * s * 1.1));
      else if (talking && i) ease(a, -0.8 + Math.sin(t * 7) * 0.25, 0.7);
      else ease(a, -walk * 0.7 * s, s * (act === "sad" || act === "sleep" ? 0.12 : 0.42 + Math.sin(t * 2.2) * 0.06));
    });
    body.position.y = act === "walk" ? Math.abs(Math.cos(phase)) * 0.09 : act === "dance" ? Math.abs(beat) * 0.13 : Math.sin(t * 2.2) * 0.022;
    body.scale.y = 1 + Math.sin(t * 2.2) * 0.018; // breathing
    body.rotation.x += ((act === "sleep" ? 0.2 : act === "sad" ? 0.14 : 0) - body.rotation.x) * k;
    body.rotation.z = walk * 0.07 + beat * 0.16;

    // He follows your pointer, and glances about on his own now and then
    glance -= dt;
    if (glance <= 0) {
      glance = 1.2 + Math.random() * 2.5;
      if (Math.random() < 0.55) wander.set(0, 0);
      else wander.set(Math.random() * 1.6 - 0.8, Math.random() * 0.8 - 0.4);
    }
    gaze.lerp(wander.lengthSq() ? wander : look, 1 - Math.exp(-dt * 7));
    const asleep = act === "sleep";
    head.rotation.set(
      asleep ? 0.3 : act === "sad" ? 0.2 : -gaze.y * 0.25 + (talking ? Math.sin(t * 9) * 0.04 : 0),
      asleep ? 0 : gaze.x * 0.45,
      asleep ? 0.2 : Math.sin(t * 1.1) * 0.05 + beat * 0.2,
    );
    iconHolder.rotation.set(-gaze.y * 0.15, gaze.x * 0.35, Math.sin(t * 1.3) * 0.05 + beat * 0.15);

    // Hair and crown have a little bounce of their own
    const bounce = act === "walk" || act === "dance" ? Math.abs(Math.sin(phase)) : 0;
    mop.scale.y = 1 + bounce * 0.05;
    crown.position.set(0.1, 0.46 + bounce * 0.06 + (act === "cheer" ? Math.abs(Math.sin(t * 8)) * 0.18 : 0), -0.02);
    crown.rotation.set(0.05, act === "cheer" || act === "spin" ? t * 5 : 0, -0.25 + Math.sin(t * 2.6) * 0.04);

    blink -= dt;
    if (blink < -0.13) blink = Math.random() < 0.2 ? 0.15 : 1.6 + Math.random() * 3; // sometimes twice
    const lid = asleep || blink < 0 ? 0.08 : act === "cheer" ? 1.15 : 1;
    for (const { eye, pupil } of isCustom ? iconEyes : eyes) {
      eye.scale.y += (lid - eye.scale.y) * Math.min(1, dt * 30);
      pupil.position.x = gaze.x * 0.045;
      pupil.position.y = gaze.y * 0.035;
    }
    brows.forEach((b, i) => {
      const s = i ? 1 : -1;
      const lift = act === "cheer" || talking ? 0.04 : asleep ? -0.02 : 0;
      b.position.y += (0.19 + lift - b.position.y) * k;
      b.rotation.z = Math.PI / 2 + (act === "sad" ? -s * 0.35 : s * 0.2);
    });
    const open = talking || act === "cheer";
    mouthOpen.visible = open;
    smirk.visible = !open;
    mouthOpen.scale.set(1.15, act === "cheer" ? 0.9 : 0.25 + Math.abs(Math.sin(t * 15)) * 0.65, 0.5);
    smirk.rotation.z = act === "sad" ? 0 : Math.PI + 0.18;
  }

  return { group, paint, update, dispose: () => icon.dispose() };
}
