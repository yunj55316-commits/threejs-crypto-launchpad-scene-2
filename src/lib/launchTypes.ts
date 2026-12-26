import type { NetworkId } from "../networks";

/** One token seen on a launchpad. */
export type TokenLaunch = {
  network: NetworkId;
  address: string;
  name: string;
  symbol: string;
  creator: string;
  /** Bonding curve on BNB Chain. */
  pool: string;
  tx: string;
  icon: string;
  /** Meteora DBC config the pool was made from. */
  config: string;
  createdAt: number;
  /** Curve progress 0..100 and market cap in USD, when the feed knows them. */
  progress?: number;
  mcap?: number;
};
