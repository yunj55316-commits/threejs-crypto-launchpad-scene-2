export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Monotone cubic keyframes: smooth through every key, never overshoots. */
export function track(keys: [number, number][]) {
  const n = keys.length;
  const slope = keys.slice(1).map((k, i) => (k[1] - keys[i][1]) / (k[0] - keys[i][0]));
  const tan = keys.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    const a = slope[i - 1];
    const b = slope[i];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (t: number) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (t > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0];
    const s = (t - keys[i][0]) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * keys[i][1] +
      (s3 - 2 * s2 + s) * h * tan[i] +
      (3 * s2 - 2 * s3) * keys[i + 1][1] +
      (s3 - s2) * h * tan[i + 1]
    );
  };
}
