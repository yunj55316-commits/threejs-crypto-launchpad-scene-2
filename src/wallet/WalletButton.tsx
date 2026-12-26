import { useAppKit, useAppKitAccount } from "@reown/appkit/react";

export function WalletButton({ className = "", compact }: { className?: string; compact?: boolean }) {
  const { open } = useAppKit();
  const { address, isConnected } = useAppKitAccount();

  return (
    <button type="button" onClick={() => void open()} className={className}>
      {isConnected && address ? `${address.slice(0, 6)}…${address.slice(-4)}` : compact ? <>Connect<span className="hidden sm:inline"> wallet</span></> : "Connect wallet"}
    </button>
  );
}
