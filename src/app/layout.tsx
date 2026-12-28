import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "lenis/dist/lenis.css";
import "@fontsource/rubik-wet-paint/latin-400.css";
import "@fontsource-variable/instrument-sans/wght.css";
import "./globals.css";

const title = "Crypto Junkie: launch a meme coin that talks";
const description =
  "Launch a meme coin with a face and a voice. Watch your logo come alive in 3D, launch it on BNB Chain, trade it and rally your community on Telegram.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { type: "website", title, description },
};

export const viewport: Viewport = { themeColor: "#0a0b24" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
