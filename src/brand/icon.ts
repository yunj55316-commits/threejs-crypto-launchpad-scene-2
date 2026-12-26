const KEY = "crypto-junkie-icon";
export const ICON_SIZE = 256;

export const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That file could not be read as an image."));
    img.src = src;
  });

/** Turns any picture into a small square PNG. The form pins this copy to IPFS for the token logo. */
export async function readIcon(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type)) throw new Error("Use a PNG, JPG, WebP, GIF or SVG image.");
  if (file.size > 8 * 1024 * 1024) throw new Error("That image is over 8 MB. Pick a smaller one.");
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = ICON_SIZE;
    const ctx = canvas.getContext("2d")!;
    // Fit the whole picture in the square, so no part of a logo is cut off. SVGs can report no size.
    const w = img.naturalWidth || ICON_SIZE;
    const h = img.naturalHeight || ICON_SIZE;
    const s = Math.min(ICON_SIZE / w, ICON_SIZE / h);
    ctx.drawImage(img, (ICON_SIZE - w * s) / 2, (ICON_SIZE - h * s) / 2, w * s, h * s);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function storedIcon(): string | undefined {
  try {
    return localStorage.getItem(KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export function storeIcon(icon?: string) {
  try {
    if (icon) localStorage.setItem(KEY, icon);
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: the icon just lasts for this visit */
  }
}
