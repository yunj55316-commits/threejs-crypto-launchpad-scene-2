/* The connected wallet's profile: BNB, and what it holds of the tokens the market knows about. */
import { useCallback, useEffect, useState } from "react";
import { formatUnits, type Address } from "viem";
import { client, erc20 } from "../launch/chain";
import type { Coin } from "../market/data";

export type Portfolio = { bnb: number; held: Map<Address, number> };

export function usePortfolio(account: Address | undefined, coins: Coin[]) {
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const key = coins.map((c) => c.address).join();

  const refresh = useCallback(async () => {
    if (!account || !key) return;
    const list = key.split(",") as Address[];
    try {
      const [bnb, balances] = await Promise.all([
        client.getBalance({ address: account }),
        client.multicall({ contracts: list.map((address) => ({ address, abi: erc20, functionName: "balanceOf", args: [account] }) as const), batchSize: 16_384 }),
      ]);
      const held = new Map<Address, number>();
      balances.forEach((r, i) => {
        // Launch tokens all have 18 decimals
        if (r.status === "success" && r.result > 0n) held.set(list[i], Number(formatUnits(r.result, 18)));
      });
      setPortfolio({ bnb: Number(formatUnits(bnb, 18)), held });
    } catch {
      /* keep the last answer */
    }
  }, [account, key]);

  useEffect(() => {
    if (!account) return setPortfolio(null);
    void refresh();
    const timer = window.setInterval(() => !document.hidden && void refresh(), 30_000);
    return () => clearInterval(timer);
  }, [account, refresh]);

  return { portfolio, refresh };
}
