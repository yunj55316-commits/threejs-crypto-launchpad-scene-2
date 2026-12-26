import { useEffect, useRef, type ReactNode } from "react";
import { Logo } from "../brand/Logo";
import { NetworkSwitch } from "./NetworkSwitch";

export type PanelId = "launches" | "charts" | "telegram" | "docs";

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

const ITEMS: { id: PanelId | null; label: string; hint: string; icon: ReactNode }[] = [
  { id: null, label: "Launch", hint: "Create your token", icon: icon("M12 3c4 2 6 6 5 11l-2 2H9l-2-2C6 9 8 5 12 3Zm-5 11-3 3v3l4-2m9-4 3 3v3l-4-2M12 9h.01") },
  { id: "launches", label: "New", hint: "New launches", icon: icon("M12 12 19 5M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5") },
  { id: "charts", label: "Charts", hint: "Token charts", icon: icon("M4 4v16h16M8 15v-3m4 3V8m4 7v-5") },
  { id: "telegram", label: "Bot", hint: "Telegram bot", icon: icon("m21 4-3 16-6-5-3 3v-5l9-7-11 6-4-2 18-6Z") },
  { id: "docs", label: "Docs", hint: "Docs", icon: icon("M5 4h10l4 4v12H5V4Zm9 0v5h5M8 13h8m-8 3h6") },
];

/** Slim rail on wide screens, slide-out drawer on small ones. */
export function SideMenu({
  panel,
  open,
  onClose,
  onPick,
}: {
  panel: PanelId | null;
  open: boolean;
  onClose: () => void;
  onPick: (id: PanelId | null) => void;
}) {
  return (
    <>
      {open && <div aria-hidden className="fixed inset-0 z-[54] bg-ink/70 lg:hidden" onClick={onClose} />}
      <nav
        aria-label="Main menu"
        className={`fixed inset-y-0 left-0 z-[55] flex w-64 flex-col gap-1.5 overflow-y-auto border-r border-white/10 bg-ink p-3 text-white transition-[translate,visibility] duration-300 lg:visible lg:w-[5.5rem] lg:translate-x-0 lg:p-2 ${
          open ? "translate-x-0" : "invisible -translate-x-full"
        }`}
        data-lenis-prevent
      >
        <div className="mb-2 flex items-center gap-2 lg:justify-center lg:py-2">
          <Logo className="size-11" title="" />
          <span className="font-display text-lg text-sun lg:hidden">Crypto Junkie</span>
        </div>
        {ITEMS.map((item) => (
          <button
            key={item.label}
            type="button"
            title={item.hint}
            aria-current={panel === item.id ? "page" : undefined}
            onClick={() => onPick(item.id)}
            className={`flex items-center gap-3 rounded-2xl px-3 py-3 text-left font-bold transition-colors lg:flex-col lg:gap-1 lg:px-1 lg:text-xs ${
              panel === item.id ? "bg-sun text-ink" : "hover:bg-white/10"
            }`}
          >
            {item.icon}
            <span className="lg:hidden">{item.hint}</span>
            <span className="hidden lg:inline">{item.label}</span>
          </button>
        ))}
        <div className="mt-auto pt-4 lg:hidden">
          <p className="mb-1.5 text-xs font-bold text-white/70">Network</p>
          <NetworkSwitch long className="bg-white/10" />
        </div>
      </nav>
    </>
  );
}

export function Panel({ title, lead, onClose, children }: { title: string; lead: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  return (
    <>
      <div aria-hidden className="fixed inset-0 z-[45] bg-ink/60" onClick={onClose} />
      <section
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-label={title}
        data-lenis-prevent
        className="fixed inset-y-0 left-0 z-50 w-full max-w-2xl overflow-y-auto overscroll-contain bg-[#132126] p-4 text-white shadow-2xl outline-none sm:p-6 lg:left-[5.5rem]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-3xl leading-none text-sun sm:text-4xl">{title}</h2>
            <p className="mt-2 text-sm text-white/75">{lead}</p>
          </div>
          <button type="button" onClick={onClose} className="shrink-0 rounded-full bg-cream px-4 py-2 text-sm font-bold text-ink hover:bg-white">
            Close
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </section>
    </>
  );
}
