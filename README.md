# Crypto Junkie: your coin comes alive

**Launch a meme coin with a face and a voice.** Add a name, symbol and icon, watch the flat logo stand up into 3D, ride a rocket to the moon, then launch it on BNB Chain, trade it and rally your community on Telegram.

## Launching from the front page

The first screen has a **Create your token** card that stays out of the way of the 3D scene: a side panel on desktop and landscape phones, a bottom dock on portrait screens. It can be expanded (**More**), shrunk (**Less**) or hidden (**✕**), and the camera refits the scene to the space left free. It covers: upload image, name, symbol, paint and boosters, then **Connect → Sign → Launch**. The site opens no launch popups. Choosing and approving a wallet still happens in the wallet's own window.

An uploaded image drives the 3D mascot and is pinned to **public IPFS** through Pinata. Its link is written on-chain as the token logo, so there is nothing to paste.

## Cut scenes and the living layer

- **Cut scenes** (`src/scene/cutscene.ts`): six scroll-driven camera moves between chapters, with letterbox and title cards. Scrolling back rewinds them.
- **🎬 Film**: flies the whole story hands free. Any click, key or scroll hands control back.
- **Opening swoop** on load, a flocking swarm that dodges the cursor, shooting stars and a passing UFO (`src/scene/swarm.ts`).
- **Ctrl / ⌘ K**: quick actions.
- **Sound** effects are synthesized (`src/fx/sound.ts`) and follow the sound button.
- With **reduced motion** turned on, the cut scenes, swoop, trails and wipes are off.

## Charts extras

Open with **Charts** in the header. Candle or area style, EMA on/off, cinematic orbit, focus mode, PNG snapshot, price alerts (only while the charts are open), a ticker tape and a whale when one curve trade is at least 3% of the goal. Keys: `1` `2` `3` views, `↑` `↓` tokens, `F` focus, `O` orbit.

## Genius market (3D)

Open it with **Charts** in the header, **Trending in 3D** on the story page, or link straight to it with `#market` (one token: `#market/0x…`).

- **Buy and sell in the app** while a token is on its bonding curve: live quote, price impact, fee and anti-sniper warning, slippage limit, exact-amount approvals and a simulation before your wallet signs. After graduation the panel links to Genius.fun and PancakeSwap.
- **Token profiles**: Buy / Sell, Live trades (with each trader's wallet) and Profile (stats, socials, creator). Tap the creator to see their other listed launches.
- **Mine**: your BNB, holdings and launches among the listed tokens.
- **Curve view**: the bonding curve in 3D with a marker for how far the token has come. Live trades fly into the chart or curve, and your own trades set off fireworks.
- **Chart view**: 3D candlesticks with volume and a trend line, 1m to 1d, hover for open, high, low, close and volume, with a ring of coins around the stage.
- **Galaxy view**: every listed coin in 3D, sized by 24h volume (or curve progress), ringed green or red by 24h change.
- **Lists**: Trending, New, Graduating and Tracked, plus search. Paste a contract address to track it.
- Drag to orbit, scroll or pinch to zoom, tap a coin to chart it.

**Only real Genius.fun launches are listed.** Each address is checked against the three factories in [Genius.fun's manifest](https://genius.fun/contracts/manifest.json) (`src/market/chain.ts`). That proves where a token came from, not that it is safe. Look-alikes of well-known coins are flagged and ranked last.

**Where the data comes from.** Genius.fun has no public API ([integration docs](https://genius.fun/docs/integrate)), so "Trending" is this app's own score from volume, trades, liquidity, curve progress and age. It is not the ranking on genius.fun.

| Data | Source |
| --- | --- |
| Verification, curve progress, logos | BNB Chain |
| Price, volume, liquidity | DexScreener, then GeckoTerminal |
| Candles after graduation | GeckoTerminal |
| Candles on the bonding curve | On-chain trade events, about the last hour |

**Limits.** The free public node keeps about an hour of events, so the app cannot list every past launch. It combines new launches, searches, your tracked addresses and a snapshot in `src/market/seed.json` (the most active of the 22,624 launches made up to the day it was built). The snapshot goes stale; a complete live list needs your own indexer or a paid archive node. The free GeckoTerminal tier allows about 30 requests a minute, so charts can pause briefly.

## Buying at launch

Enter **Your first buy, BNB** on the create card to launch and buy in one transaction, through Genius.fun's launch-and-buy router (`0x070E71483E07B219b0509193A885E514fE4AA33e`). It is capped at 5 BNB and reverts if it would fill more than 3% below the opening-price maths.

Trading code is in `src/trade/`. Quotes and calldata were checked with read-only simulations against BNB Chain; no real funds were spent, so try a small amount first.

## Setup

This is a Next.js app. It needs a server, because the Pinata key must stay private.

```bash
npm install
cp .env.example .env   # add your PINATA_JWT
npm run dev
```

| Variable | Needed | What it does |
| --- | --- | --- |
| `PINATA_JWT` | for logo uploads | Pinata API key with file upload (write) access |
| `PINATA_GATEWAY` | no | Your own gateway domain (recommended, the shared one is rate limited) |
| `DATABASE_URL` | no | Postgres for the pin cache and rate limit |

With Postgres, create the tables once:

```bash
npx drizzle-kit push --dialect=postgresql --schema=./src/db/schema.ts --url="$DATABASE_URL"
```

Uploads are limited to 12 per visitor per hour and 300 per day in total. Without a database those counts reset on restart and are not shared between instances.

After a launch the card shows the contract address with **Trade** and **BscScan** links. Set your Telegram group in `src/config.ts` (`TELEGRAM_URL`) to prefill the launch option.

To open the site inside Telegram, host it over HTTPS, create a bot with @BotFather and set the URL as its Mini App or menu button.

The mascot speaks with the most natural English voice your device offers (browser speech synthesis), so it sounds different from device to device. Browsers stay silent until the first tap.

- **Neon arena** (`src/scene/arena.ts`): aurora sky, holographic floor, portal rings, orbiting token coins, particle vortex, light pylons, a ticker ribbon and gates along the flight. It follows your paint, symbol and image, and a tap sends a shockwave.
- **2D to 3D badge**: the logo is traced once as vector paths (`src/brand/logo.ts`) and used for both the flat SVG and the extruded 3D model.
- **Live mascot**: blinks, winks, bobs and follows your pointer.
- **Icon upload**: your image becomes a 3D icon and replaces the house logo and mascot. It is pinned to public IPFS and is not part of share links.
- **Flight**: your colors and icon are painted on the rocket.
- **Scroll**: inertial wheel scrolling (Lenis), a progress bar, station navigation and an ignition throttle. Reduced motion turns the movement off.
- **Bonding curve toy**: pretend buys and sells move the price and fire the engine.
- **Effects**: engine glow, speed streaks, shooting stars, confetti on touchdown.
- **Postcard**: save the moon landing as a PNG.
- **The little guy**: the Junkie mascot in 3D (or your uploaded icon with eyes, arms and legs). He dances, spins, walks around the rocket, surfs the nose, hops onto the moon, talks out loud, sleeps, and jumps when poked. For a real token it reacts to its bonding curve every 10 seconds.
- **Moon landing**: shockwaves, fireworks, a moon base, Earth in the sky and a token profile with supply.

## Real launches

**Connect → Sign → Launch token.** The signature is free. Launching simulates the transaction, then the wallet confirms it. It goes to the factory contract at `0x52609D5dc0f34B4D077dc6F568B17BEb0878AB67` (Genius.fun's Configurable factory, `src/launch/factory.ts`), which charges 0.002 BNB plus gas and a 0.5% trade fee. This app takes no fee and holds no keys.

## Wallet

Reown AppKit on BNB Chain (`src/wallet/appkit.ts`). Add your site's domain to the project allowlist at https://dashboard.reown.com.

The test flight and the practice bonding curve are toys. Launching is real and cannot be undone.
