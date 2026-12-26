import { useEffect, useState } from "react";

export type PinnedLogo = {
  status: "none" | "pinning" | "pinned" | "failed";
  url: string;
  error: string;
  retry: () => void;
};

/** Pins the uploaded icon as soon as it is chosen and hands back its public link. */
export function usePinnedLogo(icon?: string): PinnedLogo {
  const [result, setResult] = useState<{ icon: string; url: string; error: string } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!icon) return;
    const stop = new AbortController();
    (async () => {
      try {
        const image = await (await fetch(icon)).blob();
        const res = await fetch("/api/pin-logo", {
          method: "POST",
          headers: { "Content-Type": "image/png" },
          body: image,
          signal: stop.signal,
        });
        const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!res.ok || !data.url) throw new Error(data.error || "The upload failed. Try again.");
        setResult({ icon, url: data.url, error: "" });
      } catch (e) {
        if (!stop.signal.aborted) setResult({ icon, url: "", error: (e as Error).message });
      }
    })();
    return () => stop.abort();
  }, [icon, attempt]);

  const retry = () => {
    setResult(null);
    setAttempt((n) => n + 1);
  };
  // A result for an older picture never counts for the current one
  const current = icon && result?.icon === icon ? result : null;
  const status = !icon ? "none" : !current ? "pinning" : current.url ? "pinned" : "failed";
  return { status, url: current?.url ?? "", error: current?.error ?? "", retry };
}
