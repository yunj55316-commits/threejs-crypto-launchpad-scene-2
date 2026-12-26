import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "lenis/dist/lenis.css";
import "@fontsource/rubik-wet-paint/latin-400.css";
import "@fontsource-variable/instrument-sans/wght.css";
import "./globals.css";

const title = "Crypto Junkie: launch a talking meme coin on BNB Chain or Solana";
const description =
  "Give your meme coin a face and a voice. Launch it on BNB Chain with Genius.fun or on Solana with a Meteora bonding curve, then track new launches, follow charts and rally your community on Telegram.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { type: "website", title, description },
};

export const viewport: Viewport = { themeColor: "#1e2b30" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
