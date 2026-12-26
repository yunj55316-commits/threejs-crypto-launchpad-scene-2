import { createAppKit } from "@reown/appkit/react";
import { EthersAdapter } from "@reown/appkit-adapter-ethers";
import { bsc } from "@reown/appkit/networks";

// A Reown project ID is public by design. Limit which domains may use it at https://dashboard.reown.com
export const projectId = "d4dbdc99b16e1822df0155d0024926f6";

createAppKit({
  adapters: [new EthersAdapter()],
  networks: [bsc],
  defaultNetwork: bsc,
  projectId,
  metadata: {
    name: "Crypto Junkie",
    description: "A 3D launchpad with a BNB Chain token scanner",
    url: window.location.origin,
    icons: [],
  },
  features: { analytics: false, email: false, socials: false, swaps: false, onramp: false },
  themeMode: "dark",
  themeVariables: { "--w3m-accent": "#1f8f78", "--w3m-z-index": 1000 },
});
