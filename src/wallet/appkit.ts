import { createAppKit } from "@reown/appkit/react";
import { EthersAdapter } from "@reown/appkit-adapter-ethers";
import { SolanaAdapter } from "@reown/appkit-adapter-solana/react";
import { bsc, solana, type AppKitNetwork } from "@reown/appkit/networks";
import { getNetwork } from "../useNetwork";

// A Reown project ID is public by design. Limit which domains may use it at https://dashboard.reown.com
export const projectId = "d4dbdc99b16e1822df0155d0024926f6";

export const appkit = createAppKit({
  adapters: [new EthersAdapter(), new SolanaAdapter()],
  networks: [bsc as AppKitNetwork, solana as unknown as AppKitNetwork],
  defaultNetwork: (getNetwork() === "solana" ? solana : bsc) as unknown as AppKitNetwork,
  projectId,
  metadata: {
    name: "Crypto Junkie",
    description: "Launch a meme coin that talks, on BNB Chain or Solana",
    url: window.location.origin,
    icons: [],
  },
  features: { analytics: false, email: false, socials: false, swaps: false, onramp: false },
  themeMode: "dark",
  themeVariables: { "--w3m-accent": "#1f8f78", "--w3m-z-index": 1000 },
});
