# Crypto Junkie: your coin comes alive

**Launch a meme coin with a face and a voice, on BNB Chain or Solana.** Add a name, symbol and icon, watch the flat logo stand up into 3D, ride a rocket to the moon, then launch it, trade it and rally your community on Telegram.

## Networks

| | BNB Chain | Solana |
| --- | --- | --- |
| Launchpad | Genius.fun factory | Meteora Dynamic Bonding Curve (DBC) |
| Contract / program | `0x52609D5dc0f34B4D077dc6F568B17BEb0878AB67` | `dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN` |
| Launch cost | 0.002 BNB + gas | about 0.02 SOL |
| Graduates | PancakeSwap at 15 BNB | Meteora DAMM v2 after about 89 SOL, liquidity locked |

Switch networks in the header, the side menu or the create card. The curve used on Solana is in `src/solana/curve.ts`.

By default each Solana launch creates its own DBC config, and the creator keeps the trading fee (Meteora takes 20%). To earn a partner share, open **Docs → Solana site owner setup** in the app, create a config with your wallet and set `NEXT_PUBLIC_DBC_CONFIG`.

## Side menu

- **New launches**: watches the Genius.fun factory events (BNB) and Jupiter's Meteora DBC feed (Solana), saved to Postgres. The public BNB node only serves about the last 9,000 blocks.
- **Charts**: BNB curve trades read from the chain, DexScreener for Solana and graduated tokens.
- **Telegram bot**: commands `/new`, `/chart`, `/launch`, `/docs`, plus launch alerts.
- **Docs**: how both launchpads work.

## Telegram bot

1. Create a bot with @BotFather.
2. Set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` and `SITE_URL` (see `.env.example`) on the server.
3. Run `node --env-file=.env scripts/telegram-setup.mjs` once. This sets the webhook, commands and the menu button.
4. For alerts, set `TELEGRAM_CHAT_ID` and `CRON_SECRET`, and have a scheduler call `GET /api/telegram/alerts` with `Authorization: Bearer $CRON_SECRET`.

## Launching from the front page

The first screen is a compact **Create your token** card: upload image, name, symbol, paint and boosters, then **Connect → Sign → Launch**. The site opens no launch popups. Choosing and approving a wallet still happens in the wallet's own window.

An uploaded image drives the 3D mascot and is pinned to **public IPFS** through Pinata. Its link is written on-chain as the token logo, so there is nothing to paste.

## Setup

This is a Next.js app. It needs a server, because the Pinata key must stay private.

```bash
npm install
cp .env.example .env   # add your PINATA_JWT
npm run dev
```

| Variable | Needed | What it does |
| --- | --- | --- |
| `PINATA_JWT` | for logo uploads and Solana launches | Pinata API key with file upload (write) access |
| `PINATA_GATEWAY` | no | Your own gateway domain (recommended, the shared one is rate limited) |
| `DATABASE_URL` | no | Postgres for the pin cache and rate limit |

With Postgres, create the tables once:

```bash
npx drizzle-kit push --dialect=postgresql --schema=./src/db/schema.ts --url="$DATABASE_URL"
```

Uploads are limited to 12 per visitor per hour and 300 per day in total. Without a database those counts reset on restart and are not shared between instances.

After a launch the card shows the contract address with **Trade** and **BscScan** links. Set your Telegram group in `NEXT_PUBLIC_TELEGRAM_URL` to prefill the launch option.

The mascot speaks with the most natural English voice your device offers (browser speech synthesis), so it sounds different from device to device. Browsers stay silent until the first tap.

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

## Real launches on BNB Chain

**Connect → Sign → Launch token.** The signature is free. Launching simulates the transaction, then the wallet confirms it. It goes to the factory contract at `0x52609D5dc0f34B4D077dc6F568B17BEb0878AB67` (Genius.fun's Configurable factory, `src/launch/factory.ts`), which charges 0.002 BNB plus gas and a 0.5% trade fee. This app takes no fee and holds no keys.

## Wallet

Reown AppKit on BNB Chain and Solana (`src/wallet/appkit.ts`). Add your site's domain to the project allowlist at https://dashboard.reown.com.

The test flight and the practice bonding curve are toys. Launching is real and cannot be undone.
