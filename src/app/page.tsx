"use client";

import dynamic from "next/dynamic";

// The launchpad is all WebGL, wallet and browser storage, so it renders in the browser only
const Launchpad = dynamic(() => import("@/Launchpad"), {
  ssr: false,
  loading: () => <p className="grid min-h-svh place-items-center bg-[#07071c] font-semibold text-white">Fuelling the rocket…</p>,
});

export default function Page() {
  return <Launchpad />;
}
