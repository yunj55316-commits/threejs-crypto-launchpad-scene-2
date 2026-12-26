import { storedIcon } from "../brand/icon";

export type Paint = {
  id: string;
  name: string;
  hull: string;
  trim: string;
  accent: string;
};

export type Launch = {
  name: string;
  ticker: string;
  paint: string;
  boosters: 0 | 2 | 4;
  /** Uploaded artwork as a data URL. Stays in this browser, never in the link. */
  icon?: string;
};

export const PAINTS: Paint[] = [
  { id: "junkie", name: "Junkie slime", hull: "#f8f9f4", trim: "#1f8f78", accent: "#bfe23c" },
  { id: "tomato", name: "Tomato", hull: "#fff1dc", trim: "#ee3f27", accent: "#ffc42b" },
  { id: "banana", name: "Banana", hull: "#ffc42b", trim: "#1a1e52", accent: "#fff1dc" },
  { id: "bubblegum", name: "Bubblegum", hull: "#ff9fc4", trim: "#c4174f", accent: "#fff1dc" },
  { id: "mint", name: "Mint", hull: "#c4f2d8", trim: "#0c7359", accent: "#ffc42b" },
  { id: "midnight", name: "Midnight", hull: "#1f2565", trim: "#ffc42b", accent: "#ee3f27" },
];

export const paintOf = (id: string) => PAINTS.find((p) => p.id === id) ?? PAINTS[0];

export const SAMPLES: Launch[] = [
  { name: "Soup Dollar", ticker: "SOUP", paint: "banana", boosters: 2 },
  { name: "Gum Standard", ticker: "GUM", paint: "bubblegum", boosters: 0 },
  { name: "Frog Reserve", ticker: "RIBBIT", paint: "mint", boosters: 4 },
  { name: "Up Too Late", ticker: "3AM", paint: "midnight", boosters: 2 },
];

export const cleanTicker = (s: string) =>
  s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

const DEFAULT: Launch = { name: "Crypto Junkie", ticker: "JUNK", paint: "junkie", boosters: 2 };

/** A launch can be shared as a link: everything lives in the URL hash. */
export function readLaunch(): Launch {
  const q = new URLSearchParams(window.location.hash.slice(1));
  const boosters = Number(q.get("b") ?? DEFAULT.boosters);
  return {
    name: (q.get("n") ?? DEFAULT.name).slice(0, 24),
    ticker: cleanTicker(q.get("t") ?? "") || DEFAULT.ticker,
    paint: paintOf(q.get("p") ?? DEFAULT.paint).id,
    boosters: boosters === 0 || boosters === 4 ? boosters : 2,
    icon: storedIcon(),
  };
}

export function launchLink(l: Launch) {
  const q = new URLSearchParams({ n: l.name, t: l.ticker, p: l.paint, b: String(l.boosters) });
  return `${window.location.href.split("#")[0]}#${q}`;
}
