/*
 * Connect, then sign, then launch, on whichever network is picked. The signature is a free
 * proof that the visitor holds the wallet. It moves no funds and approves nothing.
 */
import { useAppKit, useAppKitAccount, useAppKitProvider } from "@reown/appkit/react";
import type { Provider as SolanaProvider } from "@reown/appkit-adapter-solana/react";
import { useState, useSyncExternalStore } from "react";
import { createWalletClient, custom, getAddress, type EIP1193Provider } from "viem";
import { bsc } from "viem/chains";
import { useNetwork } from "../useNetwork";

const KEY = "cj-signed";
const listeners = new Set<() => void>();
let signed = "";
try {
  signed = sessionStorage.getItem(KEY) ?? "";
} catch {
  /* storage blocked: sign again after a reload */
}

const addSigned = (address: string) => {
  signed = `${signed} ${address}`;
  try {
    sessionStorage.setItem(KEY, signed);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function useSession() {
  const network = useNetwork();
  const { open } = useAppKit();
  const { address, isConnected } = useAppKitAccount({ namespace: network.namespace });
  const { walletProvider } = useAppKitProvider<EIP1193Provider>("eip155");
  const { walletProvider: solanaProvider } = useAppKitProvider<SolanaProvider>("solana");
  const signedList = useSyncExternalStore(subscribe, () => signed);
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState("");

  const isSolana = network.id === "solana";
  const connected = isConnected && !!address;
  const isSigned = connected && signedList.split(" ").includes(address);
  const ready = isSolana ? !!solanaProvider : !!walletProvider;

  const sign = async () => {
    if (!address || !ready || signing) return;
    setSigning(true);
    setError("");
    const message = `Sign in to Crypto Junkie\n\nNetwork: ${network.name}\nWallet: ${address}\nSite: ${window.location.host}\nTime: ${new Date().toISOString()}\n\nThis signature is free. It cannot move funds or approve anything.`;
    try {
      if (isSolana) await solanaProvider!.signMessage(new TextEncoder().encode(message));
      else {
        const account = getAddress(address);
        const wallet = createWalletClient({ chain: bsc, transport: custom(walletProvider!), account });
        await wallet.signMessage({ message });
      }
      addSigned(address);
    } catch (e) {
      setError(/reject|denied|cancel/i.test((e as Error).message) ? "Signature cancelled. Nothing was spent." : "Your wallet could not sign. Try again.");
    }
    setSigning(false);
  };

  return {
    address,
    connected,
    isSigned,
    signing,
    error,
    ready,
    walletProvider,
    solanaProvider,
    connect: () => void open({ view: connected ? "Account" : "Connect", namespace: network.namespace }),
    sign,
  };
}
