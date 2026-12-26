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

```bash
npm install
npm run dev
npm run build
```

Concept demo only: no wallet, no real tokens, nothing for sale.
