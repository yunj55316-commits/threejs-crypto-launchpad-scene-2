/* Spots tokens whose name or symbol is dressed up to look like a well-known coin. */

export const OFFICIAL: Record<string, string | null> = {
  USDT: "0x55d398326f99059fF775485246999027B3197955",
  USDC: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d",
  BUSD: "0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56",
  WBNB: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c",
  ETH: "0x2170Ed0880ac9A755fd29B2688956BD959F933F8",
  BTCB: "0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c",
  BNB: null, // the native coin has no token contract
};

/* Letters from other alphabets that look like Latin capitals */
const LOOKALIKES: Record<string, string> = {};
const add = (from: string, to: string) => [...from].forEach((c, i) => (LOOKALIKES[c] = to[i]));
add("АВЕЅІЈКМНОРСТХ", "ABESIJKMHOPCTX"); // Cyrillic
add("ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ", "ABEZHIKMNOPTYX"); // Greek
add("ՍՏՕ", "USO"); // Armenian
add("ᎠᎢᎬᎳᎷᎻᏏᏒᏔᏙᏚᏟᏢᏴ", "DTEWMHBRWVSCPB"); // Cherokee
add("ꓐꓓꓔꓚꓢꓴ", "BDTCSU"); // Lisu

const skeleton = (s: string) =>
  [...s.normalize("NFKD").replace(/[\p{M}\p{Cf}\s]/gu, "").toUpperCase()].map((c) => LOOKALIKES[c] ?? c).join("");

const ODD = /[^\x20-\x7e\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Extended_Pictographic}]/u;

export const codePoints = (s: string) =>
  [...s].map((c) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`).join(" ");

export function findWarnings(name: string, symbol: string, address?: string) {
  const warnings: string[] = [];
  for (const text of new Set([symbol, name])) {
    const plain = skeleton(text);
    if (Object.keys(OFFICIAL).includes(plain) && OFFICIAL[plain]?.toLowerCase() !== address?.toLowerCase()) {
      warnings.push(`"${text}" reads as ${plain}, but this is not the real ${plain}.`);
    }
    if (/[A-Za-z]/.test(text) && ODD.test(text)) {
      warnings.push(`"${text}" mixes in characters from other alphabets (${codePoints(text)}).`);
    }
  }
  return [...new Set(warnings)];
}
