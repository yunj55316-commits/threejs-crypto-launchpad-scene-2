/* The two networks the launchpad runs on. Plain data, safe to import on the server. */

export type NetworkId = "bnb" | "solana";

export const NETWORKS = {
  bnb: {
    id: "bnb",
    name: "BNB Chain",
    short: "BNB",
    coin: "BNB",
    namespace: "eip155",
    launchpad: "Genius.fun",
    dex: "PancakeSwap",
    goal: "15 BNB",
    color: "#f0b90b",
    explorer: "BscScan",
    contract: "0x52609D5dc0f34B4D077dc6F568B17BEb0878AB67",
    contractUrl: "https://bscscan.com/address/0x52609D5dc0f34B4D077dc6F568B17BEb0878AB67",
    tokenUrl: (a: string) => `https://bscscan.com/token/${a}`,
    txUrl: (h: string) => `https://bscscan.com/tx/${h}`,
    tradeUrl: (a: string) => `https://genius.fun/token/${a}`,
    tagline: "Fair launch on a Genius.fun bonding curve. Graduates to PancakeSwap.",
  },
  solana: {
    id: "solana",
    name: "Solana",
    short: "SOL",
    coin: "SOL",
    namespace: "solana",
    launchpad: "Meteora DBC",
    dex: "Meteora DAMM v2",
    goal: "about 89 SOL",
    color: "#14f195",
    explorer: "Solscan",
    contract: "dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN",
    contractUrl: "https://solscan.io/account/dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN",
    tokenUrl: (a: string) => `https://solscan.io/token/${a}`,
    txUrl: (h: string) => `https://solscan.io/tx/${h}`,
    tradeUrl: (a: string) => `https://jup.ag/tokens/${a}`,
    tagline: "Fair launch on a Meteora Dynamic Bonding Curve. Graduates to Meteora DAMM v2.",
  },
} as const;
