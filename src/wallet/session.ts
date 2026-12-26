/*
 * Connect, then sign, then launch. The signature is a free proof that the visitor
 * holds the wallet. It moves no funds and approves nothing.
 */
import { useAppKit, useAppKitAccount, useAppKitProvider } from "@reown/appkit/react";
import { useState, useSyncExternalStore } from "react";
import { createWalletClient, custom, getAddress, type EIP1193Provider } from "viem";
import { bsc } from "viem/chains";

const KEY = "cj-signed";
const listeners = new Set<() => void>();
let signed: string | null = null;
try {
  signed = sessionStorage.getItem(KEY);
} catch {
  /* storage blocked: sign again after a reload */
}

const setSigned = (address: string) => {
  signed = address;
  try {
    sessionStorage.setItem(KEY, address);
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
  const { open } = useAppKit();
  const { address, isConnected } = useAppKitAccount();
  const { walletProvider } = useAppKitProvider<EIP1193Provider>("eip155");
  const signedAddress = useSyncExternalStore(subscribe, () => signed);
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState("");

  const connected = isConnected && !!address;
  const isSigned = connected && signedAddress === address;

  const sign = async () => {
    if (!address || !walletProvider || signing) return;
    setSigning(true);
    setError("");
    try {
      const account = getAddress(address);
      const wallet = createWalletClient({ chain: bsc, transport: custom(walletProvider), account });
      await wallet.signMessage({
        message: `Sign in to Crypto Junkie\n\nWallet: ${account}\nSite: ${window.location.host}\nTime: ${new Date().toISOString()}\n\nThis signature is free. It cannot move funds or approve anything.`,
      });
      setSigned(address);
    } catch (e) {
      setError(/reject|denied|cancel/i.test((e as Error).message) ? "Signature cancelled. Nothing was spent." : "Your wallet could not sign. Try again.");
    }
    setSigning(false);
  };

  return { address, connected, isSigned, signing, error, walletProvider, connect: () => void open(), sign };
}
