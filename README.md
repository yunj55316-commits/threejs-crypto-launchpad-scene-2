# Crypto Junkie: your coin comes alive

**Launch a meme coin with a face and a voice.** Add a name, symbol and icon, watch the flat logo stand up into 3D, ride a rocket to the moon, then launch it on BNB Chain, trade it and rally your community on Telegram.

## Telegram and the Launch & Trade popup

Set your group link in `src/config.ts` (`TELEGRAM_URL`). The popup then shows **Join Telegram** and adds the link to promo posts. It also offers:

- **Launch**: opens the wallet launch flow.
- **Trade**: opens `genius.fun/token/<address>`.
- **Add liquidity**: opens PancakeSwap pools. Only graduated tokens have a pool.
- **Promote**: ready-made posts to copy or share on Telegram. Nothing is posted automatically.

To open the site inside Telegram, host it over HTTPS, create a bot with @BotFather and set the URL as its Mini App or menu button.

The mascot speaks with the most natural English voice your device offers (browser speech synthesis), so it sounds different from device to device. Browsers stay silent until the first tap.

- **2D to 3D badge**: the logo is traced once as vector paths (`src/brand/logo.ts`) and used for both the flat SVG and the extruded 3D model.
- **Live mascot**: blinks, winks, bobs and follows your pointer.
- **Icon upload**: your image becomes a 3D icon and replaces the house logo and mascot. It is stored in your browser only and is not part of share links.
- **Flight**: your colors and icon are painted on the rocket.
- **Scroll**: inertial wheel scrolling (Lenis), a progress bar, station navigation and an ignition throttle. Reduced motion turns the movement off.
- **Bonding curve toy**: pretend buys and sells move the price and fire the engine.
- **Effects**: engine glow, speed streaks, shooting stars, confetti on touchdown.
- **Postcard**: save the moon landing as a PNG.
- **The little guy**: the Junkie mascot in 3D (or your uploaded icon with eyes, arms and legs). He dances, spins, walks around the rocket, surfs the nose, hops onto the moon, talks out loud, sleeps, and jumps when poked. For a real token it reacts to its bonding curve every 10 seconds.
- **Moon landing**: shockwaves, fireworks, a moon base, Earth in the sky and a token profile with supply.

## Real launches

**Connect → Sign → Launch token.** The signature is free. Launching simulates the transaction, then the wallet confirms it. It goes to the factory contract at `0x52609D5dc0f34B4D077dc6F568B17BEb0878AB67` (Genius.fun's Configurable factory, `src/launch/factory.ts`), which charges 0.002 BNB plus gas and a 0.5% trade fee. This app takes no fee and holds no keys.

```bash
npm install
npm run dev
npm run build
```

## Wallet

Reown AppKit on BNB Chain (`src/wallet/appkit.ts`). Add your site's domain to the project allowlist at https://dashboard.reown.com.

The test flight and the practice bonding curve are toys. Launching is real and cannot be undone.
