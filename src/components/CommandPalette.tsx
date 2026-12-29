import { useEffect, useRef, useState } from "react";

export type Command = { id: string; icon: string; label: string; hint: string; run: () => void };

/* Ctrl/⌘ K: jump anywhere without scrolling for it. */
export function CommandPalette({ open, ...props }: { open: boolean; onClose: () => void; commands: Command[] }) {
  // Mounted only while open, so every visit starts with a clean search
  return open ? <Palette {...props} /> : null;
}

function Palette({ onClose, commands }: { onClose: () => void; commands: Command[] }) {
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const found = commands.filter((c) => `${c.label} ${c.hint}`.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    input.current?.focus();
    return () => before?.focus?.({ preventScroll: true });
  }, []);

  useEffect(() => {
    document.getElementById(`cmd-${found[at]?.id}`)?.scrollIntoView({ block: "nearest" });
  }, [at, found]);

  const run = (c?: Command) => {
    if (!c) return;
    onClose();
    c.run();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-ink/70 px-3 pt-[12vh] backdrop-blur-sm" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Quick actions" data-lenis-prevent className="panel pop-in w-full max-w-lg overflow-hidden">
        <input
          ref={input}
          role="combobox"
          aria-expanded="true"
          aria-controls="cmd-list"
          aria-activedescendant={found[at] ? `cmd-${found[at].id}` : undefined}
          aria-label="Search actions"
          placeholder="What do you want to do?"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setAt(0);
          }}
          onKeyDown={(e) => {
            // Keys typed here must not also drive the screen underneath
            if (!e.metaKey && !e.ctrlKey) e.stopPropagation();
            if (e.key === "Escape") onClose();
            else if (e.key === "Tab") e.preventDefault();
            else if (e.key === "Enter") {
              e.preventDefault();
              run(found[at]);
            } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setAt((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + found.length) % Math.max(1, found.length));
            }
          }}
          className="w-full border-b border-white/10 bg-transparent px-5 py-4 text-lg outline-none placeholder:text-white/40"
        />
        <ul id="cmd-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {found.map((c, i) => (
            <li
              key={c.id}
              id={`cmd-${c.id}`}
              role="option"
              aria-selected={i === at}
              onPointerMove={() => setAt(i)}
              onClick={() => run(c)}
              className={`flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 ${i === at ? "bg-sun text-ink" : ""}`}
            >
              <span aria-hidden className="w-7 text-center text-lg">
                {c.icon}
              </span>
              <span className="font-bold">{c.label}</span>
              <span className={`ml-auto truncate text-xs ${i === at ? "text-ink/70" : "text-white/50"}`}>{c.hint}</span>
            </li>
          ))}
          {!found.length && <li className="px-3 py-4 text-sm text-white/60">Nothing matches that.</li>}
        </ul>
      </div>
    </div>
  );
}
