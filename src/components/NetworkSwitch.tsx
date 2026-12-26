import { NETWORKS, type NetworkId } from "../networks";
import { setNetwork, useNetwork } from "../useNetwork";
import { appkit } from "../wallet/appkit";
import { bsc, solana, type AppKitNetwork } from "@reown/appkit/networks";

export async function pickNetwork(id: NetworkId) {
  setNetwork(id);
  try {
    // Ask a connected wallet to follow. A wallet without that network just stays put.
    const namespace = NETWORKS[id].namespace;
    if (appkit.getAddress(namespace)) await appkit.switchNetwork((id === "solana" ? solana : bsc) as unknown as AppKitNetwork);
  } catch {
    /* the visitor declined: they can still connect on the chosen network */
  }
}

/** BNB Chain or Solana. Everything on the page follows this choice. */
export function NetworkSwitch({ long = false, className = "" }: { long?: boolean; className?: string }) {
  const active = useNetwork();
  return (
    <div role="group" aria-label="Network" className={`pointer-events-auto flex gap-1 rounded-full bg-ink/90 p-1 ${className}`}>
      {Object.values(NETWORKS).map((n) => (
        <button
          key={n.id}
          type="button"
          aria-pressed={active.id === n.id}
          onClick={() => void pickNetwork(n.id)}
          className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1 text-xs leading-5 font-bold transition-colors sm:px-3 sm:py-1.5 ${
            active.id === n.id ? "bg-cream text-ink" : "text-white hover:bg-white/15"
          }`}
        >
          <span aria-hidden className="size-2 rounded-full" style={{ background: n.color }} />
          {long ? n.name : n.short}
        </button>
      ))}
    </div>
  );
}
