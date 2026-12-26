/* Which network the visitor picked. */
import { useSyncExternalStore } from "react";
import { NETWORKS, type NetworkId } from "./networks";

const KEY = "cj-network";
const listeners = new Set<() => void>();
let current: NetworkId = "bnb";
try {
  if (typeof window !== "undefined" && localStorage.getItem(KEY) === "solana") current = "solana";
} catch {
  /* storage blocked: the choice lasts for this visit */
}

export const getNetwork = () => current;

export function setNetwork(id: NetworkId) {
  current = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function useNetwork() {
  const id = useSyncExternalStore(subscribe, getNetwork, () => "bnb" as NetworkId);
  return NETWORKS[id];
}
