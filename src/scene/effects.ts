import * as THREE from "three";
import { clamp, smooth } from "../lib/track";

/** Deterministic scatter in 0..1. */
const hash = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,240,190,1)");
  r.addColorStop(0.3, "rgba(255,160,60,.45)");
  r.addColorStop(1, "rgba(255,120,30,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** Engine glow, speed streaks, shooting stars and confetti. */
export function createEffects(scene: THREE.Scene, rocket: THREE.Group, calm: boolean) {
  const map = glowTexture();
  const glowMat = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = new THREE.Sprite(glowMat);
  glow.position.y = -0.25;
  rocket.add(glow);

  /* Speed streaks rushing past the rocket */
  const N = 90;
  const linePos = new Float32Array(N * 6);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: "#d9ffd0", transparent: true, opacity: 0, depthWrite: false });
  const streaks = new THREE.LineSegments(lineGeo, lineMat);
  streaks.frustumCulled = false;
  scene.add(streaks);
  let travel = 0;

  /* One shooting star at a time */
  const tailGeo = new THREE.BufferGeometry();
  tailGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
  tailGeo.setAttribute("color", new THREE.Float32BufferAttribute([1, 1, 0.9, 0, 0, 0], 3));
  const tailMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const comet = new THREE.Line(tailGeo, tailMat);
  comet.frustumCulled = false;
  scene.add(comet);

  /* Confetti */
  const C = 180;
  const confettiMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
  const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.1), confettiMat, C);
  confetti.frustumCulled = false;
  const hues = ["#bfe23c", "#1f8f78", "#f8f9f4", "#ffc42b", "#ff9fc4"].map((h) => new THREE.Color(h));
  const bits = Array.from({ length: C }, (_, i) => {
    confetti.setColorAt(i, hues[i % hues.length]);
    return { p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0 };
  });
  confetti.visible = false;
  scene.add(confetti);
  let next = 0;

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();

  return {
    burst(at: THREE.Vector3, amount: number) {
      if (calm) return;
      const n = Math.min(C, Math.round(C * clamp(amount)));
      for (let i = 0; i < n; i++) {
        const b = bits[(next = (next + 1) % C)];
        const a = Math.random() * Math.PI * 2;
        const r = 1 + Math.random() * 4;
        b.p.set(at.x, at.y + 2.5, at.z);
        b.v.set(Math.cos(a) * r, 2 + Math.random() * 6, Math.sin(a) * r);
        b.life = 2 + Math.random() * 1.4;
      }
    },
    update(time: number, dt: number, chapter: number, focus: THREE.Vector3, thrust: number, speed: number) {
      glow.visible = thrust > 0.02;
      glow.scale.setScalar(1.2 + thrust * 2.2 + Math.sin(time * 31) * 0.12);
      glowMat.opacity = clamp(thrust) * 0.75;

      const rush = calm ? 0 : smooth(2.1, 2.7, chapter) * (1 - smooth(6.3, 6.8, chapter));
      streaks.visible = rush > 0.01;
      if (streaks.visible) {
        travel += dt * (7 + speed * 45);
        lineMat.opacity = rush * (0.12 + speed * 0.5);
        const len = 0.35 + speed * 3.2;
        for (let i = 0; i < N; i++) {
          const a = hash(i, 1) * Math.PI * 2;
          const r = 4.5 + hash(i, 2) * 9;
          const y = focus.y + 16 - ((hash(i, 3) * 32 + travel) % 32);
          const x = focus.x + Math.cos(a) * r;
          const z = focus.z + Math.sin(a) * r;
          linePos.set([x, y, z, x, y + len, z], i * 6);
        }
        lineGeo.attributes.position.needsUpdate = true;
      }

      const cycle = Math.floor(time / 3.7);
      const k = (time % 3.7) / 0.9;
      comet.visible = !calm && chapter > 4.2 && k < 1;
      if (comet.visible) {
        const x = focus.x - 45 + hash(cycle, 4) * 70 + k * 26;
        const y = focus.y + 8 + hash(cycle, 5) * 22 - k * 12;
        const p = tailGeo.attributes.position as THREE.BufferAttribute;
        p.setXYZ(0, x, y, -55);
        p.setXYZ(1, x - 7, y + 3.2, -55);
        p.needsUpdate = true;
        tailMat.opacity = Math.sin(k * Math.PI);
      }

      let live = false;
      bits.forEach((b, i) => {
        if (b.life > 0) {
          live = true;
          b.life -= dt;
          b.v.y -= 5 * dt;
          b.v.multiplyScalar(Math.exp(-dt * 0.9));
          b.p.addScaledVector(b.v, dt);
        }
        q.setFromEuler(e.set(time * 4 + i, time * 3 + i * 2, i));
        confetti.setMatrixAt(i, m4.compose(b.p, q, s.setScalar(clamp(b.life))));
      });
      confetti.visible = live;
      confetti.instanceMatrix.needsUpdate = true;
    },
    // Geometry and materials in the scene are freed by the scene traversal
    dispose() {
      map.dispose();
      glowMat.dispose();
      tailGeo.dispose();
      tailMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
    },
  };
}
