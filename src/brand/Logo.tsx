import { useId } from "react";
import { BRAND as C, CROWN_DOTS, EARS, EYES, ICON_SPOT, isHouseBrand, LINES, PATHS, RING } from "./logo";

/** The flat 2D logo. With an icon and symbol it becomes that token's badge. */
export function Logo({
  icon,
  ticker = "JUNK",
  className,
  title = "Crypto Junkie logo",
}: {
  icon?: string;
  ticker?: string;
  className?: string;
  title?: string;
}) {
  const clip = useId();
  const ink = { stroke: C.line, strokeWidth: 11, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  return (
    <svg viewBox="300 130 1340 1400" className={className} role="img" aria-label={title}>
      <path d={PATHS.shield} fill={C.lime} {...ink} />
      <path d={PATHS.field} fill={C.teal} />
      {icon ? (
        <>
          <clipPath id={clip}>
            <circle cx={ICON_SPOT.x} cy={ICON_SPOT.y} r={ICON_SPOT.r} />
          </clipPath>
          <image
            href={icon}
            x={ICON_SPOT.x - ICON_SPOT.r}
            y={ICON_SPOT.y - ICON_SPOT.r}
            width={ICON_SPOT.r * 2}
            height={ICON_SPOT.r * 2}
            clipPath={`url(#${clip})`}
          />
          <circle cx={ICON_SPOT.x} cy={ICON_SPOT.y} r={ICON_SPOT.r} fill="none" stroke={C.white} strokeWidth="24" />
        </>
      ) : (
        <g fill={C.white}>
          <ellipse cx={RING.x} cy={RING.y} rx={RING.rx} ry={RING.ry} fill="none" stroke={C.white} strokeWidth={RING.width} />
          <path d={PATHS.tBar} />
          <path d={PATHS.tStem} />
        </g>
      )}

      <path d={PATHS.crownBack} fill={C.line} />
      <path d={PATHS.crown} fill={C.lime} />
      <path d={PATHS.crownBand} fill={C.lime} />
      {CROWN_DOTS.map((d) => (
        <circle key={d.x} cx={d.x} cy={d.y} r={d.r} fill={C.lime} {...ink} />
      ))}
      <text x="1095" y="372" transform="rotate(18 1095 345)" textAnchor="middle" fontSize="92" fill={C.line} className="font-display">
        {isHouseBrand(ticker, icon) ? "DrMax" : ticker}
      </text>

      {EARS.map((e) => (
        <ellipse key={e.x} cx={e.x} cy={e.y} rx={e.rx} ry={e.ry} fill={C.skin} {...ink} />
      ))}
      <path d={PATHS.face} fill={C.skin} {...ink} />
      <path d={PATHS.stubble} fill={C.skinShade} />
      <path d={PATHS.hair} fill={C.hair} {...ink} />
      <path d={PATHS.eyeL} fill={C.white} {...ink} />
      <path d={PATHS.eyeR} fill={C.white} {...ink} />
      {[EYES.left, EYES.right].map((e) => (
        <circle key={e.x} cx={e.x} cy={e.y} r={e.r} fill={C.line} />
      ))}
      {Object.values(LINES).map((d) => (
        <path key={d} d={d} fill="none" {...ink} />
      ))}
    </svg>
  );
}
