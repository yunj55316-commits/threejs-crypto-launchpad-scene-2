/* Everything that greets a landing: home planet in the sky, a moon base, shockwaves and fireworks. */
import * as THREE from "three";
import { MOON_R, MOON_TOP, MOON_Y } from "./world";

export function createLunar(scene: THREE.Scene, calm: boolean) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(geo, m);
    parent.add(mesh);
    return mesh;
  };
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const UP = new THREE.Vector3(0, 1, 0);
  const onMoon = (o: THREE.Object3D, angle: number, dist: number, lift = 0) => {
    const a = dist / MOON_R;
    const dir = new THREE.Vector3(Math.sin(a) * Math.sin(angle), Math.cos(a), Math.sin(a) * Math.cos(angle));
    o.position.copy(dir).multiplyScalar(MOON_R + lift);
    o.position.y += MOON_Y;
    o.quaternion.setFromUnitVectors(UP, dir);
  };

  // Home, seen from far away
  const map = document.createElement("canvas");
  map.width = 512;
  map.height = 256;
  const g = map.getContext("2d")!;
  g.fillStyle = "#2378c9";
  g.fillRect(0, 0, 512, 256);
  const blobs = (color: string, n: number, size: number) => {
    g.fillStyle = color;
    for (let i = 0; i < n; i++) {
      g.beginPath();
      g.ellipse(rand() * 512, 30 + rand() * 196, size * (0.4 + rand()), size * (0.2 + rand() * 0.5), rand() * 3, 0, 7);
      g.fill();
    }
  };
  blobs("#4fae5a", 34, 30);
  blobs("rgba(255,255,255,.75)", 40, 18);
  const earthMap = new THREE.CanvasTexture(map);
  earthMap.colorSpace = THREE.SRGBColorSpace;
  const earth = add(new THREE.SphereGeometry(4.6, 48, 32), mat("#ffffff", { map: earthMap, emissive: "#ffffff", emissiveMap: earthMap, emissiveIntensity: 0.25 }));
  earth.position.set(-24, MOON_TOP + 8, -40);

  // Moon base: domes, a lit window band and a turning dish
  const glass = new THREE.MeshPhysicalMaterial({ color: "#8ff5e0", roughness: 0.1, transparent: true, opacity: 0.55, emissive: "#1f8f78", emissiveIntensity: 0.7 });
  const lamp = mat("#fff1a8", { emissive: "#ffd34d", emissiveIntensity: 1.4 });
  for (const [angle, dist, size] of [[-2.5, 5.4, 1.15], [-2.9, 6.4, 0.75], [2.4, 6, 0.9]]) {
    const dome = new THREE.Group();
    add(new THREE.SphereGeometry(size, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass, dome);
    add(new THREE.TorusGeometry(size, size * 0.09, 10, 40), lamp, dome).rotation.x = Math.PI / 2;
    onMoon(dome, angle, dist, -0.12);
    group.add(dome);
  }
  const mast = new THREE.Group();
  add(new THREE.CylinderGeometry(0.06, 0.1, 1.5, 10), mat("#cfd9d2"), mast).position.y = 0.7;
  const dish = add(new THREE.SphereGeometry(0.6, 24, 12, 0, Math.PI * 2, 0, 0.9), mat("#f1f7e8", { side: THREE.DoubleSide }), mast);
  dish.position.y = 1.9;
  onMoon(mast, 2.9, 4.8, -0.1);
  group.add(mast);

  // Boulders, kept clear of the walking ring
  const rock = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = mat("#b9cf7c", { flatShading: true });
  for (let i = 0; i < 46; i++) {
    const m = add(rock, rockMat);
    onMoon(m, rand() * Math.PI * 2, 4.2 + rand() * 7);
    m.scale.setScalar(0.08 + rand() * rand() * 0.45);
    m.castShadow = m.receiveShadow = true;
  }

  // Touchdown shockwaves
  const rings = [0, 0.22, 0.44].map((delay) => {
    const m = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.06, 8, 72),
      new THREE.MeshBasicMaterial({ color: "#f4ffd1", transparent: true, depthWrite: false }),
    );
    m.rotation.x = Math.PI / 2;
    m.position.y = MOON_TOP + 0.12;
    m.visible = false;
    group.add(m);
    return { m, delay };
  });

  // Fireworks: a few reusable bursts of points
  const colors = ["#bfe23c", "#ff9fc4", "#ffc42b", "#6ff0d0", "#ff6a4d"];
  const SPARKS = 90;
  const bursts = colors.map((color, i) => {
    const dirs = Array.from({ length: SPARKS }, () => new THREE.Vector3().randomDirection().multiplyScalar(0.6 + Math.random() * 0.4));
    const geo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.24, transparent: true, depthWrite: false }));
    points.frustumCulled = false;
    group.add(points);
    return { points, dirs, age: -i * 0.55 };
  });

  let since = 99;

  return {
    touchdown() {
      since = 0;
    },
    update(t: number, dt: number, chapter: number, camera: THREE.Camera) {
      group.visible = chapter > 5.9;
      if (!group.visible) return;
      earth.visible = (camera as THREE.PerspectiveCamera).aspect > 0.9; // keeps phone text clear
      earth.rotation.y = t * 0.08;
      dish.rotation.set(0.7, t * 0.7, 0, "YXZ");
      since += dt;
      for (const r of rings) {
        const k = (since - r.delay) / 1.4;
        r.m.visible = !calm && k > 0 && k < 1;
        if (!r.m.visible) continue;
        r.m.scale.setScalar(0.6 + k * 6);
        r.m.position.y = MOON_TOP + 0.12 - k * k * 1.5; // hug the curve of the moon
        (r.m.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      }
      const party = !calm && chapter > 6.9;
      const behind = Math.atan2(camera.position.x, camera.position.z) + Math.PI;
      for (const b of bursts) {
        b.age += dt;
        if (b.age > 2.4) {
          b.age = -Math.random() * 0.8;
          const a = behind + (Math.random() - 0.5) * 1.5;
          b.points.position.set(Math.sin(a) * 11, MOON_TOP + 3 + Math.random() * 6, Math.cos(a) * 11);
        }
        b.points.visible = party && b.age > 0 && b.points.position.y > 0;
        if (!b.points.visible) continue;
        const reach = 3.2 * (1 - Math.exp(-b.age * 3));
        const pos = b.points.geometry.attributes.position as THREE.BufferAttribute;
        b.dirs.forEach((d, i) => pos.setXYZ(i, d.x * reach, d.y * reach - b.age * b.age * 0.35, d.z * reach));
        pos.needsUpdate = true;
        (b.points.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - b.age / 2.2);
      }
    },
    dispose: () => earthMap.dispose(),
  };
}
