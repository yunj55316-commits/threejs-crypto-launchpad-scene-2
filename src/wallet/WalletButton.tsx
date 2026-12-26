import { useSession } from "./session";

const pill = "pointer-events-auto whitespace-nowrap rounded-full px-3 py-2 text-xs leading-5 font-bold sm:px-4 sm:py-2.5 sm:text-sm";

/** One button that walks through the three steps: connect, sign, launch token. */
export function WalletButton({ onLaunch }: { onLaunch: () => void }) {
  const { address, connected, isSigned, signing, connect, sign } = useSession();

  return (
    <>
      {connected && address && (
        <button type="button" onClick={connect} title="Wallet account" className={`${pill} hidden bg-ink/90 text-white hover:bg-ink md:block`}>
          {address.slice(0, 6)}…{address.slice(-4)}
        </button>
      )}
      <button
        type="button"
        disabled={signing}
        onClick={!connected ? connect : !isSigned ? () => void sign() : onLaunch}
        className={`${pill} bg-sun text-ink hover:bg-[#d0f255] disabled:opacity-60`}
      >
        {!connected ? "Connect wallet" : signing ? "Signing…" : !isSigned ? "Sign in" : "Launch token"}
      </button>
    </>
  );
}
