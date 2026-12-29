/* Tiny synthesized sound effects. No audio files, and silent whenever the sound button is off. */

let ctx: AudioContext | null = null;

const enabled = () => {
  try {
    return localStorage.getItem("cj-voice") !== "off";
  } catch {
    return true;
  }
};

function audio() {
  if (typeof window === "undefined" || !enabled() || document.hidden) return null;
  // Browsers only allow audio after the visitor has interacted with the page
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(from: number, to: number, ms: number, gain = 0.05, type: OscillatorType = "sine", delay = 0) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + ms / 1000);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + ms / 1000 + 0.02);
}

function noise(ms: number, from: number, to: number, gain: number) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const buffer = a.createBuffer(1, Math.ceil((a.sampleRate * ms) / 1000), a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buffer;
  const filter = a.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + ms / 1000);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + ms / 2500);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  src.connect(filter).connect(g).connect(a.destination);
  src.start(t);
}

export const sfx = {
  tap: () => tone(620, 940, 70, 0.03, "triangle"),
  whoosh: () => noise(900, 180, 2600, 0.09),
  buy: () => [523, 659, 784].forEach((f, i) => tone(f, f * 1.01, 160, 0.04, "triangle", i * 0.07)),
  sell: () => [494, 370].forEach((f, i) => tone(f, f * 0.98, 180, 0.04, "triangle", i * 0.09)),
  alert: () => [880, 1175, 880, 1175].forEach((f, i) => tone(f, f, 140, 0.05, "square", i * 0.16)),
  whale: () => tone(190, 70, 1400, 0.09, "sine"),
};
