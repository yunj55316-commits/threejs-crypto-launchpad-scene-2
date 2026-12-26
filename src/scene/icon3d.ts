/*
 * Turns an uploaded picture into a chunky 3D icon. The picture's own outline is kept:
 * transparent art becomes a cut-out shape, solid art becomes a rounded app-icon tile.
 */
import * as THREE from "three";
import { loadImage } from "../brand/icon";

const PX = 512;
const LAYERS = 28;

export function createIcon3D(size: number, thickness: number) {
  const group = new THREE.Group();
  const make = () => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = PX;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return { ctx: cv.getContext("2d", { willReadFrequently: true })!, cv, tex };
  };
  const front = make();
  const edge = make();

  const geo = new THREE.PlaneGeometry(size, size);
  const mat = (map: THREE.Texture, shade = 1) =>
    new THREE.MeshBasicMaterial({ map, color: new THREE.Color(shade, shade, shade), alphaTest: 0.5, toneMapped: false });
  for (let i = 0; i <= LAYERS; i++) {
    const k = i / LAYERS;
    const cap = i === 0 || i === LAYERS;
    const plane = new THREE.Mesh(geo, cap ? mat(front.tex) : mat(edge.tex, 0.25 + k * 0.3));
    plane.position.z = (k - 0.5) * thickness;
    if (i === 0) plane.rotation.y = Math.PI; // the back face reads the right way round too
    plane.castShadow = true;
    group.add(plane);
  }
  group.visible = false;

  let wanted: string | undefined;

  async function set(src?: string) {
    if (src === wanted) return;
    wanted = src;
    group.visible = false;
    if (!src) return;
    const img = await loadImage(src);
    if (src !== wanted) return;
    const g = front.ctx;
    g.clearRect(0, 0, PX, PX);
    g.drawImage(img, 0, 0, PX, PX);
    const data = g.getImageData(0, 0, PX, PX).data;
    let clear = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 128) clear++;
    // Solid pictures get rounded corners so they read as an icon, not a photo print
    if (clear < PX * PX * 0.03) {
      g.globalCompositeOperation = "destination-in";
      g.beginPath();
      g.roundRect(0, 0, PX, PX, PX * 0.22);
      g.fill();
      g.globalCompositeOperation = "source-over";
    }
    edge.ctx.clearRect(0, 0, PX, PX);
    edge.ctx.drawImage(front.cv, 0, 0);
    front.tex.needsUpdate = true;
    edge.tex.needsUpdate = true;
    group.visible = true;
  }

  return {
    group,
    set: (src?: string) => void set(src).catch(() => {}),
    dispose() {
      front.tex.dispose();
      edge.tex.dispose();
    },
  };
}
