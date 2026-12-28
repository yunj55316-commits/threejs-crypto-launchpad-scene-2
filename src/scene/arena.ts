/*
 * The neon launch arena: aurora sky, holographic floor, portal, orbiting token coins,
 * particle vortex, light pylons, a ticker ribbon and the gates the rocket flies through.
 * Everything takes its colours, symbol and picture from the token being created.
 * Big pieces sit behind or below the hero, so the badge and mascot stay readable.
 */
import * as THREE from "three";
import { loadImage } from "../brand/icon";
import { paintOf, type Launch } from "../lib/launch";
import { clamp, smooth } from "../lib/track";
import { PLANET_R, PLANET_Y } from "./world";

const VERT_UV = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vPos;
  void main() {
    vUv = uv;
    vPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const shader = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, side: THREE.Side = THREE.DoubleSide) =>
  new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT_UV,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    side,
  });

export function createArena(scene: THREE.Scene, { calm, lite }: { calm: boolean; lite: boolean }) {
  const time = { value: 0 };
  const glow = { value: new THREE.Color("#bfe23c") };
  const second = { value: new THREE.Color("#1f8f78") };
  const violet = { value: new THREE.Color("#7b5cff") };
  const fade = { value: 1 };
  const sky = { value: 1 };
  const pulse = { value: 9 };
  const textures: THREE.Texture[] = [];

  /* ---------- Aurora sky ---------- */
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(185, 48, 32),
    shader(
      { time, glow, second, violet, power: sky },
      /* glsl */ `
        uniform float time, power;
        uniform vec3 glow, second, violet;
        varying vec3 vPos;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
        }
        void main() {
          vec3 d = normalize(vPos);
          // Sampling by direction keeps the ribbons seamless all the way round
          vec2 p = d.xz * 3.0;
          float n = noise(p + time * 0.05) * 0.65 + noise(p * 2.7 - time * 0.08) * 0.35;
          float a = exp(-pow((d.y - 0.12 - n * 0.22) * 9.0, 2.0));
          float b = exp(-pow((d.y - 0.3 - noise(p * 1.4 + 7.0 - time * 0.04) * 0.3) * 7.0, 2.0));
          float rays = 0.65 + 0.35 * noise(vec2(atan(d.x, d.z) * 26.0, time * 0.35));
          vec3 col = mix(second, glow, n) * a * rays + violet * b * rays;
          float alpha = clamp((a * 0.55 + b * 0.5) * rays * power, 0.0, 0.8);
          gl_FragColor = vec4(col / max(a * rays + b * rays, 0.001), alpha);
          #include <colorspace_fragment>
        }
      `,
      THREE.BackSide,
    ),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  /* Everything on the ground hides together once the rocket has left */
  const pad = new THREE.Group();
  scene.add(pad);

  /* ---------- Holographic floor, wrapped on the planet ---------- */
  const floor = new THREE.Mesh(
    new THREE.SphereGeometry(PLANET_R + 0.04, 160, 40, 0, Math.PI * 2, 0, 0.55),
    shader(
      { time, glow, second, violet, fade, pulse },
      /* glsl */ `
        uniform float time, fade, pulse;
        uniform vec3 glow, second, violet;
        varying vec3 vPos;
        void main() {
          float r = length(vPos.xz);
          float a = atan(vPos.z, vPos.x);
          float rings = smoothstep(0.93, 1.0, cos(r * 4.2 - time * 1.6));
          float spokes = smoothstep(0.985, 1.0, cos(a * 36.0));
          float sweep = pow(fract((a + time * 0.6) / 6.2831853), 7.0);
          float shock = exp(-pow((r - 3.0 - pulse * 11.0) * 1.6, 2.0)) * max(0.0, 1.0 - pulse);
          float edge = smoothstep(21.0, 6.0, r) * smoothstep(4.3, 5.0, r);
          vec3 col = mix(glow, violet, smoothstep(5.0, 16.0, r));
          col = mix(col, second, sweep);
          float alpha = (max(rings, spokes) * 0.6 + sweep * 0.35 + 0.04) * edge + shock;
          gl_FragColor = vec4(mix(col, glow, clamp(shock, 0.0, 1.0)), clamp(alpha, 0.0, 1.0) * fade);
          #include <colorspace_fragment>
        }
      `,
      THREE.FrontSide,
    ),
  );
  floor.position.y = PLANET_Y;
  pad.add(floor);

  /* ---------- Light pylons around the back of the pad ---------- */
  const beamMat = shader(
    { time, glow, violet, fade },
    /* glsl */ `
      uniform float time, fade;
      uniform vec3 glow, violet;
      varying vec2 vUv;
      void main() {
        float flow = 0.7 + 0.3 * sin(vUv.y * 40.0 - time * 7.0);
        float alpha = pow(1.0 - vUv.y, 2.0) * flow * 0.5 * fade;
        gl_FragColor = vec4(mix(glow, violet, vUv.y), alpha);
        #include <colorspace_fragment>
      }
    `,
  );
  const beamGeo = new THREE.CylinderGeometry(0.11, 0.2, 9, 12, 1, true).translate(0, 4.5, 0);
  const capGeo = new THREE.OctahedronGeometry(0.3);
  const baseGeo = new THREE.CylinderGeometry(0.34, 0.46, 0.5, 6);
  const baseMat = new THREE.MeshStandardMaterial({ color: "#18233f", metalness: 0.7, roughness: 0.3 });
  const capMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const caps: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.62 + (i / 8) * 1.76);
    const r = 7.2;
    const y = Math.sqrt(PLANET_R * PLANET_R - r * r) + PLANET_Y;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(x, y, z);
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.set(x, y + 0.2, z);
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(x, y + 0.85, z);
    caps.push(cap);
    pad.add(beam, base, cap);
  }

  /* ---------- Particle vortex ---------- */
  const N = lite ? 550 : 1600;
  const seeds = new Float32Array(N * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = (Math.sin(i * 91.7 + 13.1) * 43758.5453) % 1;
  const swarmGeo = new THREE.BufferGeometry();
  swarmGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  swarmGeo.setAttribute("seed", new THREE.BufferAttribute(seeds.map(Math.abs), 3));
  const scale = { value: 1 };
  const swarm = new THREE.Points(
    swarmGeo,
    new THREE.ShaderMaterial({
      uniforms: { time, glow, violet, fade, scale },
      vertexShader: /* glsl */ `
        uniform float time, scale;
        attribute vec3 seed;
        varying float vLife;
        varying float vMix;
        void main() {
          float life = fract(seed.y + time * (0.025 + seed.x * 0.04));
          float a = seed.z * 6.2831853 + time * (0.12 + seed.y * 0.18) + life * 4.0;
          float r = 3.6 + seed.x * 6.0 - life * 1.2;
          vec4 mv = modelViewMatrix * vec4(cos(a) * r, life * 11.0 - 0.6, sin(a) * r, 1.0);
          gl_PointSize = min((0.028 + seed.x * 0.045) * scale / -mv.z, 14.0);
          gl_Position = projectionMatrix * mv;
          vLife = sin(life * 3.14159);
          vMix = seed.z;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float fade;
        uniform vec3 glow, violet;
        varying float vLife;
        varying float vMix;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          gl_FragColor = vec4(mix(glow, violet, step(0.6, vMix)), smoothstep(0.5, 0.05, d) * vLife * fade);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  swarm.frustumCulled = false;
  pad.add(swarm);

  /* ---------- Ticker ribbon circling the pad ---------- */
  const ribbonCanvas = document.createElement("canvas");
  ribbonCanvas.width = 2048;
  ribbonCanvas.height = 96;
  const rctx = ribbonCanvas.getContext("2d")!;
  const ribbonTex = new THREE.CanvasTexture(ribbonCanvas);
  ribbonTex.colorSpace = THREE.SRGBColorSpace;
  ribbonTex.wrapS = THREE.RepeatWrapping;
  ribbonTex.repeat.x = 2;
  textures.push(ribbonTex);
  const ribbonMat = new THREE.MeshBasicMaterial({ map: ribbonTex, transparent: true, depthWrite: false, toneMapped: false });
  const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(4.55, 4.55, 0.42, 96, 1, true), ribbonMat);
  ribbon.position.y = 0.22;
  pad.add(ribbon);

  /* ---------- Portal behind the badge ---------- */
  const portal = new THREE.Group();
  scene.add(portal);
  const vortex = new THREE.Mesh(
    new THREE.CircleGeometry(4.3, 72),
    shader(
      { time, glow, violet, fade },
      /* glsl */ `
        uniform float time, fade;
        uniform vec3 glow, violet;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float a = atan(p.y, p.x);
          float arms = 0.5 + 0.5 * sin(a * 5.0 + log(r + 0.05) * 9.0 - time * 2.2);
          float alpha = (pow(arms, 3.0) * smoothstep(1.0, 0.45, r) * 0.34 + exp(-pow((r - 0.86) * 14.0, 2.0)) * 0.5) * fade;
          gl_FragColor = vec4(mix(violet, glow, smoothstep(0.2, 0.95, r)), alpha);
          #include <colorspace_fragment>
        }
      `,
    ),
  );
  portal.add(vortex);
  const ringMats = [glow, violet, second].map(
    (c) => new THREE.MeshBasicMaterial({ color: c.value, transparent: true, toneMapped: false }),
  );
  const rings = ringMats.map((mat, i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.85 + i * 0.42, 0.035 + (i === 0 ? 0.03 : 0), 8, 120, i ? Math.PI * 1.55 : Math.PI * 2), mat);
    portal.add(ring);
    return ring;
  });

  /* ---------- Token coins in orbit ---------- */
  const faceCanvas = document.createElement("canvas");
  faceCanvas.width = faceCanvas.height = 256;
  const cctx = faceCanvas.getContext("2d")!;
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  faceTex.anisotropy = 4;
  textures.push(faceTex);
  const edgeMat = new THREE.MeshStandardMaterial({ color: glow.value, metalness: 0.8, roughness: 0.25, emissive: glow.value, emissiveIntensity: 0.25 });
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, metalness: 0.25, roughness: 0.35, emissive: "#ffffff", emissiveMap: faceTex, emissiveIntensity: 0.35 });
  const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 40).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
  const COINS = lite ? 8 : 13;
  const orbit = new THREE.Group();
  scene.add(orbit);
  const coins = Array.from({ length: COINS }, () => {
    const coin = new THREE.Mesh(coinGeo, [edgeMat, faceMat, faceMat]);
    orbit.add(coin);
    return coin;
  });

  /* ---------- Gates along the flight ---------- */
  const gateGeo = new THREE.TorusGeometry(5.4, 0.08, 6, 6).rotateX(Math.PI / 2);
  const gates = Array.from({ length: 11 }, (_, i) => {
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false });
    const gate = new THREE.Mesh(gateGeo, mat);
    gate.position.y = 13 + i * 8.2;
    gate.rotation.y = i * 0.3;
    scene.add(gate);
    return { gate, mat, i };
  });

  /* ---------- Painting ---------- */
  let art: string | undefined;
  let picture: HTMLImageElement | null = null;
  let token: Launch | null = null;
  let spin = 0;

  function drawFaces() {
    if (!token) return;
    const c = paintOf(token.paint);
    const symbol = token.ticker || "?";

    cctx.fillStyle = c.trim;
    cctx.fillRect(0, 0, 256, 256);
    cctx.strokeStyle = c.accent;
    cctx.lineWidth = 16;
    cctx.beginPath();
    cctx.arc(128, 128, 112, 0, Math.PI * 2);
    cctx.stroke();
    if (picture) {
      cctx.save();
      cctx.beginPath();
      cctx.arc(128, 128, 102, 0, Math.PI * 2);
      cctx.clip();
      cctx.drawImage(picture, 26, 26, 204, 204);
      cctx.restore();
    } else {
      cctx.fillStyle = "#fff";
      cctx.textAlign = "center";
      cctx.textBaseline = "middle";
      cctx.font = '100px "Rubik Wet Paint", sans-serif';
      const size = Math.min(100, (100 * 180) / cctx.measureText(symbol).width);
      cctx.font = `${size}px "Rubik Wet Paint", sans-serif`;
      cctx.fillText(symbol, 128, 134);
    }
    faceTex.needsUpdate = true;

    rctx.clearRect(0, 0, 2048, 96);
    rctx.fillStyle = "rgba(8,10,30,.72)";
    rctx.fillRect(0, 10, 2048, 76);
    rctx.fillStyle = `#${glow.value.getHexString()}`;
    rctx.fillRect(0, 8, 2048, 4);
    rctx.fillRect(0, 84, 2048, 4);
    rctx.font = '52px "Rubik Wet Paint", sans-serif';
    rctx.textBaseline = "middle";
    rctx.textAlign = "center";
    for (let i = 0; i < 4; i++) rctx.fillText(`$${symbol}  ✦  TO THE MOON`, 256 + i * 512, 50, 470);
    ribbonTex.needsUpdate = true;
  }

  function paint(l: Launch) {
    const changed = token && (token.paint !== l.paint || token.icon !== l.icon);
    token = l;
    const c = paintOf(l.paint);
    // Dark trims would vanish against the night sky, so lift them
    glow.value.set(c.accent);
    second.value.set(c.trim).offsetHSL(0, 0.1, 0.12);
    ringMats[0].color.copy(glow.value);
    ringMats[2].color.copy(second.value);
    edgeMat.color.copy(glow.value);
    edgeMat.emissive.copy(glow.value);
    capMat.color.copy(glow.value);
    if (l.icon !== art) {
      art = l.icon;
      picture = null;
      if (l.icon) {
        const wanted = l.icon;
        loadImage(wanted).then(
          (img) => {
            if (wanted !== art) return;
            picture = img;
            drawFaces();
          },
          () => {},
        );
      }
    }
    drawFaces();
    if (changed) burst();
  }

  /** A shockwave over the floor and a kick to the coins. */
  function burst() {
    if (calm) return;
    pulse.value = 0;
    spin = 3.5;
  }

  let angle = 0;
  function update(t: number, dt: number, c: number, camera: THREE.Camera, rocketY: number, height: number) {
    time.value = t;
    scale.value = height * 1.7;
    const near = 1 - smooth(1.5, 2.6, c);
    fade.value = near;
    sky.value = 0.95 - 0.55 * smooth(5.5, 7, c);
    pulse.value = Math.min(9, pulse.value + dt * 0.9);
    spin *= Math.exp(-dt * 1.8);
    angle += dt * (calm ? 0.04 : 0.18 + spin);
    dome.position.copy(camera.position);

    pad.visible = near > 0.01;
    if (pad.visible) {
      ribbon.rotation.y = -angle * 0.8;
      caps.forEach((cap, i) => {
        cap.rotation.y = t + i;
        cap.scale.setScalar(1 + Math.sin(t * 2.4 - i * 0.7) * 0.2);
      });
    }

    // The portal and coins frame the badge on the first screens, then bow out
    const hero = 1 - smooth(0.3, 0.9, c);
    portal.visible = orbit.visible = hero > 0.01;
    if (portal.visible) {
      const yaw = Math.atan2(camera.position.x, camera.position.z);
      portal.position.set(-Math.sin(yaw) * 2.4, 3.7, -Math.cos(yaw) * 2.4);
      portal.rotation.y = yaw;
      portal.scale.setScalar(Math.max(0.001, hero));
      rings[0].rotation.z = t * 0.1;
      rings[1].rotation.set(Math.sin(t * 0.5) * 0.28, Math.cos(t * 0.4) * 0.28, -t * 0.5);
      rings[2].rotation.set(Math.cos(t * 0.45) * 0.34, Math.sin(t * 0.55) * 0.34, t * 0.35);

      orbit.rotation.y = yaw;
      coins.forEach((coin, i) => {
        const a = angle + (i / COINS) * Math.PI * 2;
        const front = Math.sin(a);
        // Coins pass low in front of the badge and high behind it
        coin.position.set(Math.cos(a) * 4.5, 3.4 - front * 2.7 + Math.sin(t * 1.3 + i) * 0.14, -1.2 + front * 2.6);
        coin.rotation.set(Math.sin(t + i) * 0.18, Math.sin(t * 0.8 + i * 1.7) * 0.7 + spin * t, 0);
        coin.scale.setScalar(Math.max(0.001, hero * (0.72 + (i % 3) * 0.14)));
      });
    }

    const flight = smooth(1.9, 2.4, c) * (1 - smooth(5.9, 6.4, c));
    for (const g of gates) {
      g.gate.visible = flight > 0.01;
      if (!g.gate.visible) continue;
      const hit = clamp(1 - Math.abs(rocketY + 2.5 - g.gate.position.y) / 4);
      g.mat.color.copy(g.i % 2 ? violet.value : glow.value);
      g.mat.opacity = flight * (0.16 + hit * 0.8);
      g.gate.scale.setScalar(1 + hit * 0.16);
      g.gate.rotation.y += dt * (g.i % 2 ? -0.25 : 0.25);
    }
  }

  return {
    paint,
    burst,
    update,
    // Meshes are freed by the scene traversal
    dispose() {
      textures.forEach((t) => t.dispose());
    },
  };
}
