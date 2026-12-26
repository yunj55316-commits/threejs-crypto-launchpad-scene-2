# Crypto Junkie: your coin comes alive

A Three.js launchpad concept. Add a token name, symbol and icon, watch the flat logo stand up into 3D, then ride a rocket to the moon.

- **2D to 3D badge**: the logo is traced once as vector paths (`src/brand/logo.ts`) and used for both the flat SVG and the extruded 3D model.
- **Live mascot**: blinks, bobs and follows your pointer.
- **Icon upload**: your image becomes a relief of 3D blocks. It is stored in your browser only and is not part of share links.
- **Flight**: your colors and icon are painted on the rocket.
- **Scroll**: inertial wheel scrolling (Lenis), a progress bar, station navigation and an ignition throttle. Reduced motion turns the movement off.
- **Bonding curve toy**: pretend buys and sells move the price and fire the engine.
- **Effects**: engine glow, speed streaks, shooting stars, confetti on touchdown.
- **Postcard**: save the moon landing as a PNG.
- **Living token**: your coin grows a face, arms and legs. It walks around the rocket, surfs the nose, hops onto the moon, talks (optional voice), sleeps, and jumps when poked. For a real token it reacts to its bonding curve every 10 seconds.
- **Moon landing**: shockwaves, fireworks, a moon base, Earth in the sky and a token profile with supply.

## Real launches

**Launch** connects the wallet, previews and simulates the transaction, then calls Genius.fun's Configurable factory (`src/launch/genius.ts`). The wallet pays the 0.002 BNB launch fee plus gas. This app takes no fee and holds no keys.

```bash
npm install
npm run dev
npm run build
```

## Wallet and portal

- **Wallet connect** uses Reown AppKit on BNB Chain (`src/wallet/appkit.ts`). Add your site's domain to the project allowlist at https://dashboard.reown.com.
- **Genius.fun portal** (header button) reads a token on-chain, checks it against the Genius factories and warns about names that imitate well-known coins (`src/portal/`). Flagged tokens get no trading link.
- **Warning:** `0x22eba2227e9a96b3ae921b6d0c04edd453c17589` is flagged. Its symbol only looks like "USDC" (it uses letters from other alphabets) and its logo copies USDC's. It is not USDC.

The test flight and the practice bonding curve are toys. Launching is real and cannot be undone. This is not an official Genius.fun page.
