/*
 * Everything that makes the sky feel inhabited: a flocking swarm of light bugs
 * that follows the rocket and dodges the cursor, shooting stars, a passing UFO,
 * and the hyperspace streaks used by the cut scenes.
 */
import * as THREE from "three";

const COLORS = ["#bfe23c", "#3ee6c1", "#7b5cff", "#ffc42b", "#ff9fc4"].map((c) => new THREE.Color(c));

export function createSwarm(scene: THREE.Scene, camera: THREE.PerspectiveCamera, opts: { calm: boolean; lite: boolean }) {
  /* ---------- The swarm ---------- */
  const N = opts.lite ? 70 : 160;
  const bugs = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    N,
  );
  bugs.frustumCulled = false;
  const boids = Array.from({ length: N }, (_, i) => {
    bugs.setColorAt(i, COLORS[i % COLORS.length]);
    return {
      p: new THREE.Vector3((Math.random() - 0.5) * 20, Math.random() * 10, (Math.random() - 0.5) * 12),
      v: new THREE.Vector3().randomDirection(),
      radius: 3.6 + Math.random() * 5,
      height: (Math.random() - 0.5) * 7,
      speed: (0.12 + Math.random() * 0.45) * (i % 5 === 0 ? -1 : 1),
      phase: Math.random() * Math.PI * 2,
      size: 0.035 + Math.random() * 0.055,
    };
  });
  scene.add(bugs);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const away = new THREE.Vector3();
  const forward = new THREE.Vector3(0, 0, 1);
  const dir = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  let excitement = 0;

  /* ---------- Camera-space effects ---------- */
  const rig = new THREE.Group();
  scene.add(rig);

  const STREAKS = opts.lite ? 260 : 520;
  const streakPos = new Float32Array(STREAKS * 6);
  const streakCol = new Float32Array(STREAKS * 6);
  const seeds = Array.from({ length: STREAKS }, (_, i) => {
    const a = Math.random() * Math.PI * 2;
    const r = 2.5 + Math.random() * 14;
    const c = COLORS[i % 3];
    streakCol.set([c.r, c.g, c.b, 0, 0, 0], i * 6); // bright head, fading tail
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, z: Math.random() * 80 };
  });
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute("position", new THREE.BufferAttribute(streakPos, 3));
  streakGeo.setAttribute("color", new THREE.BufferAttribute(streakCol, 3));
  const streakMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const streaks = new THREE.LineSegments(streakGeo, streakMat);
  streaks.frustumCulled = false;
  streaks.renderOrder = 20;
  rig.add(streaks);

  const cometGeo = new THREE.BufferGeometry();
  cometGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
  cometGeo.setAttribute("color", new THREE.Float32BufferAttribute([1, 1, 1, 0, 0, 0], 3));
  const comets = Array.from({ length: 3 }, (_, i) => {
    const line = new THREE.Line(cometGeo.clone(), new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    line.frustumCulled = false;
    line.visible = false;
    rig.add(line);
    return { line, from: new THREE.Vector3(), vel: new THREE.Vector3(), t: 1, wait: 1.5 + i * 3 };
  });

  /* ---------- The visitor from elsewhere ---------- */
  const ufo = new THREE.Group();
  const saucer = new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 12), new THREE.MeshStandardMaterial({ color: "#cfd4ff", metalness: 0.8, roughness: 0.2, emissive: "#2a2f6e" }));
  saucer.scale.y = 0.28;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#3ee6c1", emissive: "#1f8f78", transparent: true, opacity: 0.85 }));
  dome.position.y = 0.14;
  const lamps = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: COLORS[i % COLORS.length] }));
    lamp.position.set(Math.cos((i / 8) * Math.PI * 2) * 0.72, 0, Math.sin((i / 8) * Math.PI * 2) * 0.72);
    lamps.add(lamp);
  }
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(0.8, 2.6, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: "#bfe23c", transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  beam.position.y = -1.4;
  ufo.add(saucer, dome, lamps, beam);
  ufo.visible = false;
  scene.add(ufo);
  let ufoT = -5; // seconds; a pass takes nine, then it is away for a while

  return {
    /** Trades and taps stir the swarm up */
    excite(strength = 1) {
      excitement = Math.min(1.6, excitement + strength);
    },
    update(t: number, dt: number, rocket: THREE.Vector3, pointer: THREE.Vector2, warp: number) {
      excitement *= Math.exp(-dt * 1.1);
      ray.setFromCamera(pointer, camera);
      const pace = opts.calm ? 0.25 : 1 + excitement * 2.2;

      boids.forEach((b, i) => {
        const a = b.phase + t * b.speed * pace;
        const r = b.radius * (1 + excitement * 0.35);
        goal.set(
          rocket.x + Math.cos(a) * r,
          Math.max(0.6, rocket.y + 3 + b.height + Math.sin(t * 1.3 + b.phase) * 0.8),
          rocket.z + Math.sin(a) * r * 0.7,
        );
        b.v.addScaledVector(goal.sub(b.p), dt * 2.2);
        // Keep clear of the cursor
        ray.ray.closestPointToPoint(b.p, away);
        away.subVectors(b.p, away);
        const d = away.length();
        if (d < 2.2 && d > 0.001) b.v.addScaledVector(away, ((2.2 - d) / d) * dt * 34);
        b.v.multiplyScalar(Math.exp(-dt * 1.8));
        // A rocket at full speed must not leave the swarm behind
        if (b.p.distanceToSquared(rocket) > 900) b.p.copy(rocket).add(away.randomDirection().multiplyScalar(6));
        b.p.addScaledVector(b.v, dt);
        dir.copy(b.v).normalize();
        q.setFromUnitVectors(forward, dir);
        const flicker = 0.8 + Math.sin(t * 7 + b.phase * 3) * 0.2 + excitement * 0.5;
        const s = b.size * flicker;
        bugs.setMatrixAt(i, m4.compose(b.p, q, scl.set(s, s, s * (1 + Math.min(4, b.v.length() * 0.45)))));
      });
      bugs.instanceMatrix.needsUpdate = true;

      rig.position.copy(camera.position);
      rig.quaternion.copy(camera.quaternion);

      streaks.visible = warp > 0.01 && !opts.calm;
      if (streaks.visible) {
        streakMat.opacity = Math.min(1, warp);
        seeds.forEach((s, i) => {
          s.z = (s.z + dt * (25 + warp * 90)) % 80;
          const z = -82 + s.z;
          streakPos.set([s.x, s.y, z, s.x, s.y, z - 1 - warp * 9], i * 6);
        });
        streakGeo.attributes.position.needsUpdate = true;
      }

      for (const c of comets) {
        if (opts.calm) break;
        if (c.t >= 1) {
          c.line.visible = false;
          c.wait -= dt;
          if (c.wait > 0) continue;
          c.wait = 2 + Math.random() * 7;
          c.t = 0;
          c.from.set((Math.random() - 0.3) * 50, 8 + Math.random() * 14, -70);
          c.vel.set(-18 - Math.random() * 20, -8 - Math.random() * 9, 0);
        }
        c.t += dt * 0.8;
        c.line.visible = true;
        const p = c.line.geometry.attributes.position as THREE.BufferAttribute;
        const head = c.from.clone().addScaledVector(c.vel, c.t);
        p.setXYZ(0, head.x, head.y, head.z);
        p.setXYZ(1, head.x - c.vel.x * 0.22, head.y - c.vel.y * 0.22, head.z);
        p.needsUpdate = true;
        (c.line.material as THREE.LineBasicMaterial).opacity = Math.sin(Math.min(1, c.t) * Math.PI);
      }

      if (!opts.calm) {
        ufoT += dt * (1 + excitement);
        if (ufoT > 9) ufoT = -14;
        ufo.visible = ufoT > 0;
        if (ufo.visible) {
          const u = ufoT / 9;
          ufo.position.set(rocket.x + 17 - u * 34, rocket.y + 7.5 + Math.sin(u * Math.PI * 5) * 0.9, rocket.z - 7 + Math.sin(u * Math.PI) * 4);
          ufo.rotation.z = Math.sin(t * 3) * 0.14;
          lamps.rotation.y = t * 4;
          beam.visible = Math.sin(u * Math.PI * 7) > 0;
        }
      }
    },
  };
}
