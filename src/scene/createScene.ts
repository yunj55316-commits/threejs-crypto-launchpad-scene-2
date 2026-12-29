import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Launch } from "../lib/launch";
import { clamp, smooth, track } from "../lib/track";
import { createArena } from "./arena";
import { createAlive, type Mood } from "./alive";
import { createBadge } from "./badge";
import { createEffects } from "./effects";
import { createLunar } from "./lunar";
import { createRocket } from "./rocket";
import { shotAt } from "./cutscene";
import { createSwarm } from "./swarm";
import { createWorld, MOON_R, MOON_TOP, MOON_Y, PLANET_R, PLANET_Y } from "./world";

/*
 * Chapters: 0 create (front page), 1 story, 2 ignition, 3 clouds, 4 climb, 5 lock, 6 manifest, 7 moon.
 * Every value below is a keyframe track over that chapter number.
 */
const T = {
  y: track([[0, 0], [1.5, 0], [2, 3.6], [3, 28], [4, 55], [5, 82], [6, 108], [6.35, 122], [6.65, 146], [6.84, 160], [7, MOON_TOP]]),
  x: track([[0, 0], [6, 0], [6.35, 19], [6.6, 21], [6.84, 2], [6.92, 0], [7, 0]]),
  tilt: track([[0, 0], [2.2, 0], [3, -0.16], [4, 0.2], [5, -0.24], [6, 0.12], [6.25, -0.6], [6.6, 0.35], [6.84, 0.25], [6.94, 0], [7, 0]]),
  spin: track([[0, 0], [3, 0], [4, -Math.PI], [5, -Math.PI], [6, -2 * Math.PI], [7, -2 * Math.PI]]),
  thrust: track([[0, 0], [1.68, 0], [1.85, 1], [2.6, 1.15], [6.7, 1], [6.95, 0.55], [7, 0]]),
  smoke: track([[0, 0.1], [1.5, 0.12], [1.85, 1], [3, 0.9], [3.7, 0.4], [4, 0], [6.85, 0], [6.94, 0.6], [7, 0]]),
  theta: track([[0, -0.3], [1, 0.42], [2, 0.06], [3, 0.62], [4, -0.5], [5, 0.45], [6, -0.4], [7, 0.3]]),
  phi: track([[0, 1.5], [1, 1.47], [2, 1.56], [3, 1.02], [4, 1.62], [5, 1.08], [6, 1.36], [6.6, 1.5], [7, 1.42]]),
  r: track([[0, 13], [1, 17], [2, 17], [3, 16], [4, 13], [5, 16], [6, 18], [6.6, 34], [7, 17.5]]),
  aim: track([[0, 2.85], [1, 3.5], [2, 2.2], [3, 1.8], [6, 2.4], [7, 3.7]]),
  shift: track([[0, -0.2], [1, 0.23], [2, 0], [3, 0.2], [4, -0.2], [5, 0.2], [6, -0.23], [6.6, 0], [7, 0.12]]),
  // On narrow screens the rocket sits above the copy, except on the moon.
  phoneZoom: track([[0, 2.35], [1, 1.5], [2, 1.5], [3, 1.5], [4, 2.5], [5, 1.6], [6, 1.65], [6.6, 1.42], [7, 1.5]]),
  lift: track([[0, -0.27], [1, -0.2], [2, 0], [3, -0.2], [4, -0.31], [5, -0.2], [6, -0.27], [6.6, 0], [7, 0.17]]),
};

/* The hero shot on the first screen: badge, mascot and pad, in world units */
const HERO_W = 6.8;
const HERO_H = 8.1;

/** The part of the screen, in CSS pixels, that no panel is covering. */
export type Frame = { x: number; y: number; w: number; h: number };

export type SceneHandle = {
  setLaunch: (l: Launch) => void;
  replay: () => void;
  /** A burst of thrust and sparks, fired by trades and lift off. */
  boost: (strength?: number) => void;
  /** The current frame composited over the sky, as a PNG. */
  snapshot: (sky: [string, string], caption: string) => Promise<Blob | null>;
  dispose: () => void;
  /** Stops drawing while another full-screen view covers the canvas */
  setPaused: (paused: boolean) => void;
  /** Live data that drives how the token creature feels. */
  setMood: (m: Mood) => void;
  react: (kind: "poke" | "buy" | "sell" | "born") => void;
};

export function createScene(
  canvas: HTMLCanvasElement,
  opts: {
    chapter: () => number;
    onFrame: (c: number) => void;
    calm: boolean;
    bubble: HTMLElement | null;
    onSay: (text: string) => void;
    frame: () => Frame;
  },
): SceneHandle {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const lite = Math.min(window.innerWidth, window.innerHeight) < 600;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, lite ? 1.5 : 1.75));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.06);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.5;

  // Soft key, cool sky fill, warm bounce
  scene.add(new THREE.HemisphereLight("#e3fff4", "#41665a", 1.1));
  const sun = new THREE.DirectionalLight("#fff0d6", 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 7;
  sun.shadow.normalBias = 0.05;
  sun.shadow.bias = -0.0004;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -13;
  sc.right = sc.top = 13;
  sc.near = 1;
  sc.far = 60;
  scene.add(sun, sun.target);

  const world = createWorld(scene);
  const rocket = createRocket();
  scene.add(rocket.group);

  const badge = createBadge(opts.calm);
  scene.add(badge.group);
  const effects = createEffects(scene, rocket.group, opts.calm);
  const alive = createAlive(scene, rocket.group, opts);
  const lunar = createLunar(scene, opts.calm);
  const arena = createArena(scene, { calm: opts.calm, lite });
  let shot: { d: number; x: number; y: number } | null = null;
  let kick = 0;
  let speed = 0;
  let landed = false;
  const pointer = new THREE.Vector2();
  const onPointer = (e: PointerEvent) =>
    pointer.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
  window.addEventListener("pointermove", onPointer, { passive: true });
  const side = new THREE.Vector3();
  const front = new THREE.Vector3();
  const buddy = new THREE.Vector3();

  /*
   * The badge is the star of the first two chapters, then shrinks into the
   * rocket's wingman, and stands up again beside it on the moon.
   */
  function placeBadge(t: number, c: number, narrow: boolean) {
    const lead = smooth(1.15, 1.75, c);
    const landed = smooth(6.8, 7, c);
    const theta = T.theta(c);
    side.set(Math.cos(theta), 0, -Math.sin(theta));
    front.set(Math.sin(theta), 0, Math.cos(theta));
    const g = badge.group;
    // Room for the headline below on phones, and for the whole crown on the create screen
    const create = 1 - smooth(0, 1, c);
    g.position.set(T.x(c), Math.max(3.4, T.y(c) + T.aim(c)) + (narrow ? 0.95 - 0.45 * create : 0.55 * create), 0);
    buddy
      .copy(rocket.group.position)
      .addScaledVector(side, narrow ? (landed > 0.5 ? -2 : 1.9) : 3.5 + landed * 0.15)
      .addScaledVector(front, 0.5);
    buddy.y += narrow ? 5.2 - landed * 3 : 4.3;
    g.position.lerp(buddy, lead);
    const big = narrow ? 0.72 + 0.1 * create : 1 - 0.18 * create;
    g.scale.setScalar(big + ((narrow ? 0.22 : 0.3) + landed * (narrow ? 0.05 : 0.18) - big) * lead);
    const alive = opts.calm ? 0 : badge.morph();
    g.rotation.set(
      -pointer.y * 0.07 * alive,
      theta + (-0.42 + Math.sin(t * 0.6) * 0.24 + pointer.x * 0.18) * alive,
      Math.sin(t * 0.9) * 0.025 * alive,
      "YXZ",
    );
    g.position.y += Math.sin(t * 1.4) * 0.09 * alive;
  }

  /* The wingman never leaves the frame, hides under the header, or crowds the trading panel. */
  const ndc = new THREE.Vector3();
  function keepBadgeInFrame(c: number, narrow: boolean) {
    const lead = smooth(1.15, 1.75, c);
    const g = badge.group;
    g.scale.multiplyScalar(Math.max(0.001, smooth(0.25, 0.7, Math.abs(c - 4)) * (1 - smooth(6.7, 6.95, c))));
    if (lead <= 0) return;
    camera.updateMatrixWorld();
    ndc.copy(g.position).project(camera);
    const x = clamp(ndc.x, narrow ? -0.68 : -0.8, narrow ? 0.68 : 0.72);
    const y = clamp(ndc.y, -0.7, narrow ? 0.6 : 0.64);
    if (x === ndc.x && y === ndc.y) return;
    ndc.set(x, y, ndc.z).unproject(camera);
    g.position.lerp(ndc, lead);
  }

  /* Exhaust: clay puffs that fall from the nozzle and roll out along the ground. */
  const PUFFS = 110;
  const smokeMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, emissive: "#cfe8b0", emissiveIntensity: 0.22 });
  const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), smokeMat, PUFFS);
  smoke.frustumCulled = false;
  scene.add(smoke);
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const noRot = new THREE.Quaternion();

  function updateSmoke(time: number, c: number, amount: number) {
    smoke.visible = amount > 0.01;
    if (!smoke.visible) return;
    const g = rocket.group.position;
    const floor = c > 6.5 ? MOON_TOP : 0;
    for (let i = 0; i < PUFFS; i++) {
      const phase = (time * 0.3 + i * 0.6180339) % 1;
      const ang = ((i * 0.7548777 + (i % 7) * 0.31) % 1) * Math.PI * 2;
      const fall = 0.4 + phase * (2 + amount * 11);
      const over = Math.max(0, fall - (g.y - floor) - 0.1);
      const spread = 0.12 + phase * 0.9 + over * 0.62;
      const size = Math.sin(Math.min(1, phase * 1.08) * Math.PI) * (0.25 + (i % 5) * 0.11) * (0.35 + amount * 1.35);
      pos.set(
        g.x + Math.cos(ang) * spread,
        Math.max(g.y - fall, floor + size * 0.45) + over * 0.09,
        g.z + Math.sin(ang) * spread,
      );
      smoke.setMatrixAt(i, m4.compose(pos, noRot, scl.setScalar(Math.max(0.0001, size))));
    }
    smoke.instanceMatrix.needsUpdate = true;
  }

  /*
   * Orbit controls drive a stand-in camera. Its angles are added on top of the
   * scroll-driven camera, so dragging and scrolling never fight each other.
   */
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 420);
  const stand = new THREE.PerspectiveCamera();
  stand.position.set(0, 0, 5);
  const controls = new OrbitControls(stand, canvas);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.rotateSpeed = 0.7;
  controls.minPolarAngle = Math.PI / 2 - 0.75;
  controls.maxPolarAngle = Math.PI / 2 + 0.35;
  canvas.style.touchAction = "pan-y";
  let dragging = false;
  controls.addEventListener("start", () => (dragging = true));
  controls.addEventListener("end", () => (dragging = false));

  let W = 1;
  let H = 1;
  const resize = () => {
    W = canvas.clientWidth || 1;
    H = canvas.clientHeight || 1;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  // Poke the token. A drag that orbits the view is not a poke.
  const ray = new THREE.Raycaster();
  const press = new THREE.Vector2();
  const tap = new THREE.Vector2();
  const onDown = (e: PointerEvent) => press.set(e.clientX, e.clientY);
  const onUp = (e: PointerEvent) => {
    if (press.distanceTo(tap.set(e.clientX, e.clientY)) > 8) return;
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(tap.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
    if (ray.intersectObject(alive.object, true).length) alive.react("poke");
    // Any other tap sends a shockwave across the floor
    arena.burst();
    swarm.excite(0.45);
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);

  const target = new THREE.Vector3();
  const off = new THREE.Vector3();
  const sph = new THREE.Spherical();
  const centre = new THREE.Vector3();
  const keepOut = (y: number, r: number) => {
    centre.set(0, y, 0);
    const d = camera.position.distanceTo(centre);
    if (d < r) camera.position.sub(centre).setLength(r).add(centre);
  };

  const clock = { last: performance.now(), t: 0 };
  let c = opts.chapter();
  const swarm = createSwarm(scene, camera, { calm: opts.calm, lite });
  // The opening shot swoops in from far out. Touching the page hurries it along.
  let intro = !opts.calm && c < 0.05 && !document.hidden ? 0 : 1;
  let hurry = false;
  const skipIntro = () => (hurry = true);
  const SKIP = ["pointerdown", "wheel", "keydown", "touchstart"] as const;
  SKIP.forEach((e) => window.addEventListener(e, skipIntro, { passive: true }));

  const loop = () => {
    const now = performance.now();
    const raw = Math.min(0.25, (now - clock.last) / 1000);
    const dt = Math.min(0.05, raw);
    clock.last = now;
    clock.t += opts.calm ? dt * 0.25 : dt;
    const t = clock.t;

    const goal = opts.chapter();
    const step = (goal - c) * (opts.calm ? 1 : 1 - Math.exp(-raw * 6));
    c += step;

    // Scrolling eases a dragged view back to the directed shot
    if (!dragging && Math.abs(step) > 0.0008) {
      sph.setFromVector3(stand.position);
      const k = 1 - Math.exp(-dt * 2.4);
      sph.theta -= sph.theta * k;
      sph.phi += (Math.PI / 2 - sph.phi) * k;
      stand.position.setFromSpherical(sph);
    }
    controls.update();

    const flying = clamp((c - 2) * 2) * clamp((6.9 - c) * 6);
    kick *= Math.exp(-dt * 2.2);
    speed += (Math.min(1, Math.abs(step) / Math.max(raw, 0.001)) - speed) * (1 - Math.exp(-dt * 5));
    const thrust = T.thrust(c) * (1 + kick * 0.7 + speed * 0.25);
    const shake = opts.calm ? 0 : clamp(1 - Math.abs(c - 1.95) * 2.4) * 0.035;
    const g = rocket.group;
    g.position.set(
      T.x(c) + Math.sin(t * 0.9) * 0.12 * flying + Math.sin(t * 61) * shake,
      T.y(c) + Math.sin(t * 1.3) * 0.16 * flying,
      Math.cos(t * 53) * shake,
    );
    g.rotation.set(Math.sin(t * 0.7) * 0.03 * flying, T.spin(c), T.tilt(c) + Math.sin(t * 0.8) * 0.025 * flying, "ZXY");
    rocket.update(t, dt, thrust);
    const ready = smooth(1.15, 1.6, c);
    g.visible = ready > 0.01;
    g.scale.setScalar(Math.max(0.001, ready));
    world.update(t, c, g.position, camera.position);
    updateSmoke(t, c, T.smoke(c) * ready);

    const narrow = W < 900;
    placeBadge(t, c, narrow);
    badge.update(t, raw, pointer, clamp(thrust));
    target.set(T.x(c), T.y(c) + T.aim(c), 0);
    const zoom = narrow ? (W / H < 0.75 ? T.phoneZoom(c) : 1.2) : 1;
    // First screen: fit the hero into whatever the create card leaves free
    const free = opts.frame();
    const half = Math.tan(THREE.MathUtils.degToRad(16));
    const perUnit = Math.max(1, Math.min(free.w / HERO_W, free.h / HERO_H));
    const fit = { d: clamp(H / (2 * half * perUnit), 11, 44), x: W / 2 - (free.x + free.w / 2), y: H / 2 - (free.y + free.h / 2) };
    if (!shot) shot = fit;
    else {
      const ease = opts.calm ? 1 : 1 - Math.exp(-dt * 7);
      shot.d += (fit.d - shot.d) * ease;
      shot.x += (fit.x - shot.x) * ease;
      shot.y += (fit.y - shot.y) * ease;
    }
    const hero = 1 - smooth(0, 0.9, c);
    const cut = shotAt(opts.calm ? -1 : c);
    intro = Math.min(1, intro + dt * (hurry ? 2.5 : 0.27));
    const far = Math.pow(1 - intro, 3);
    sph.set(
      THREE.MathUtils.lerp(T.r(c) * zoom, shot.d, hero) * cut.dist * (1 + far * 2.6),
      clamp(T.phi(c) + controls.getPolarAngle() - Math.PI / 2 + cut.phi - far * 0.5, 0.15, 1.9),
      T.theta(c) +
        cut.theta -
        far * 2.8 +
        controls.getAzimuthalAngle() +
        Math.sin(t * 0.22) * 0.05 +
        // A slow victory lap of the landing site
        (opts.calm ? 0 : smooth(6.93, 7, c) * Math.sin(t * 0.16) * 0.4),
    );
    camera.position.copy(target).add(off.setFromSpherical(sph));
    keepOut(PLANET_Y, PLANET_R + 1.1);
    if (c > 5) keepOut(MOON_Y, MOON_R + 1.4);
    camera.position.x += Math.sin(t * 47) * cut.shake;
    camera.position.y += Math.cos(t * 59) * cut.shake;
    camera.lookAt(target);
    camera.rotateZ(cut.roll);
    // A touch of wider lens at speed
    camera.fov = 32 + (opts.calm ? 0 : speed * 4 + kick * 2 + cut.fov + far * 12);
    camera.setViewOffset(
      W,
      H,
      THREE.MathUtils.lerp(narrow ? 0 : -T.shift(c) * W, shot.x, hero),
      THREE.MathUtils.lerp(narrow ? -T.lift(c) * H : 0, shot.y, hero),
      W,
      H,
    );

    keepBadgeInFrame(c, narrow);
    swarm.update(t, dt, g.position, pointer, cut.warp + far * 0.9);
    if (c > 6.93 && !landed) {
      effects.burst(g.position, 1);
      lunar.touchdown();
    }
    landed = c > 6.93 || (landed && c > 6.6);
    effects.update(t, dt, c, target, thrust * ready, speed);

    sun.target.position.copy(target);
    sun.position.copy(target).add(off.set(11, 19, 13));

    alive.update(t, dt, c, camera, pointer, { w: W, h: H });
    lunar.update(t, dt, c, camera);
    arena.update(t, dt, c, camera, g.position.y, H * renderer.getPixelRatio());

    opts.onFrame(c);
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(loop);

  let current: Launch | null = null;
  const repaint = () => {
    if (!current) return;
    rocket.paint(current);
    world.paint(current);
    badge.setLaunch(current);
    alive.paint(current);
    arena.paint(current);
  };
  document.fonts.load('100px "Rubik Wet Paint"').then(repaint, () => {});

  return {
    setLaunch(l) {
      current = l;
      repaint();
    },
    replay: badge.replay,
    setPaused(paused) {
      if (!paused) clock.last = performance.now();
      renderer.setAnimationLoop(paused ? null : loop);
    },
    setMood: alive.setMood,
    react(kind) {
      swarm.excite(kind === "poke" ? 0.5 : 1);
      alive.react(kind);
      arena.burst();
    },
    boost(strength = 1) {
      if (opts.calm) return;
      swarm.excite(strength);
      kick = Math.min(1.5, kick + strength);
      if (rocket.group.visible) effects.burst(rocket.group.position, strength * 0.35);
    },
    snapshot(sky, caption) {
      const out = document.createElement("canvas");
      const src = renderer.domElement;
      out.width = src.width;
      out.height = src.height;
      const g = out.getContext("2d")!;
      const fill = g.createLinearGradient(0, 0, 0, out.height);
      fill.addColorStop(0, sky[0]);
      fill.addColorStop(1, sky[1]);
      g.fillStyle = fill;
      g.fillRect(0, 0, out.width, out.height);
      // The drawing buffer is only readable in the same task as the render
      renderer.render(scene, camera);
      g.drawImage(src, 0, 0);
      const size = Math.round(Math.min(out.width, out.height) * 0.09);
      g.font = `${size}px "Rubik Wet Paint", sans-serif`;
      g.textBaseline = "top";
      g.fillStyle = "#bfe23c";
      g.fillText(caption, size * 0.5, size * 0.5, out.width - size);
      return new Promise((resolve) => out.toBlob(resolve, "image/png"));
    },
    dispose() {
      SKIP.forEach((e) => window.removeEventListener(e, skipIntro));
      renderer.setAnimationLoop(null);
      ro.disconnect();
      controls.dispose();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      alive.dispose();
      lunar.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: THREE.Material) => m.dispose());
        }
      });
      effects.dispose();
      rocket.dispose();
      badge.dispose();
      arena.dispose();
      window.removeEventListener("pointermove", onPointer);
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
