import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { sfx } from "../fx/sound";
import { SCENES, shotAt } from "../scene/cutscene";

export type CinemaHandle = { update: (chapter: number, ticker: string) => void };

/* The letterbox and title cards that frame the 3D cut scenes. Driven straight from the scroll, without re-renders. */
export const Cinema = forwardRef<CinemaHandle, { film: boolean; onStop: () => void }>(function Cinema({ film, onStop }, ref) {
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const kicker = useRef<HTMLParagraphElement>(null);
  const title = useRef<HTMLParagraphElement>(null);
  const shown = useRef(-1);
  const filming = useRef(film);
  filming.current = film;
  const [calm] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useImperativeHandle(
    ref,
    () => ({
      update(c, ticker) {
        const shot = shotAt(calm ? -1 : c);
        const bars = filming.current ? 1 : shot.bars;
        for (const bar of [top.current!, bottom.current!]) {
          bar.style.transform = `scaleY(${bars})`;
          bar.style.visibility = bars > 0.01 ? "visible" : "hidden";
        }
        card.current!.style.opacity = String(shot.bars);
        card.current!.style.visibility = shot.bars > 0.01 ? "visible" : "hidden";
        card.current!.style.letterSpacing = `${(1 - shot.bars) * 0.3}em`;
        if (shot.scene !== shown.current) {
          shown.current = shot.scene;
          if (shot.scene >= 0) {
            kicker.current!.textContent = SCENES[shot.scene].kicker;
            title.current!.textContent = SCENES[shot.scene].title(ticker);
            sfx.whoosh();
          }
        }
      },
    }),
    [calm],
  );

  const bar = "pointer-events-none fixed inset-x-0 z-[35] h-[7.5vh] bg-black/95 invisible";
  return (
    <>
      <div ref={top} aria-hidden className={`${bar} top-0 origin-top border-b border-sun/30`} />
      <div ref={bottom} aria-hidden className={`${bar} bottom-0 origin-bottom border-t border-sun/30`} />
      <div ref={card} aria-hidden className="pointer-events-none invisible fixed inset-x-0 top-[10vh] z-[36] px-4 text-center opacity-0">
        <p ref={kicker} className="text-xs font-bold text-white/85 uppercase [text-shadow:0_2px_10px_#000] sm:text-sm" />
        <p ref={title} className="mt-1 font-display text-4xl leading-none text-sun [text-shadow:0_4px_24px_#000] sm:text-6xl" />
      </div>
      {film && (
        <button
          type="button"
          onClick={onStop}
          className="fixed right-4 bottom-[calc(7.5vh+0.75rem)] z-[37] rounded-full border border-white/30 bg-black/70 px-4 py-2 text-sm font-bold text-white hover:bg-black"
        >
          Stop the film ✕
        </button>
      )}
    </>
  );
});
