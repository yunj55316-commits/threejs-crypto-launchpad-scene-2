/* Picks the most human-sounding English voice this device offers. */

// Best first: neural "Natural/Online" voices, then good built-in ones
const PREFERRED = [/natural|neural/i, /premium|enhanced/i, /google (us|uk) english/i, /samantha|ava|daniel|karen|moira|aria|jenny|guy/i];
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|grandma|grandpa|rocko|shelley|sandy|flo|eddy|reed|espeak/i;

const synth = () => (typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null);

// Some browsers load voices late; asking early starts the load
synth()?.getVoices();

function bestVoice() {
  const all = synth()?.getVoices() ?? [];
  const english = all.filter((v) => v.lang.toLowerCase().startsWith("en") && !NOVELTY.test(v.name));
  for (const wanted of PREFERRED) {
    const found = english.find((v) => wanted.test(v.name));
    if (found) return found;
  }
  return english.find((v) => v.default) ?? english[0];
}

let lastSpoken = 0;

/** Speaks a line. Idle chatter is spaced out; `now` is for lines the visitor asked for. */
export function speak(text: string, now = false) {
  const s = synth();
  if (!s || document.hidden) return;
  if (!now && (s.speaking || Date.now() - lastSpoken < 14_000)) return;
  lastSpoken = Date.now();
  const u = new SpeechSynthesisUtterance(text.replace(/\$/g, "").replace(/…/g, "."));
  const voice = bestVoice();
  if (voice) {
    u.voice = voice;
    u.lang = voice.lang;
  }
  u.rate = 1;
  u.pitch = 1.05;
  s.cancel();
  s.speak(u);
}

export const hush = () => synth()?.cancel();
