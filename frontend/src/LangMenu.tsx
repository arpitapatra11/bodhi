import { useRef, useState } from "react";
import type { Lang } from "./i18n";

const names: [Lang, string][] = [["en", "English"], ["hi", "हिन्दी"]];

// the language picker, drawn like the composer's add menu
export default function LangMenu({ label, lang, onChange }: { label: string; lang: Lang; onChange: (l: Lang) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(false); button.current?.focus(); };
  return (
    <div className="lang" onKeyDown={(e) => { if (e.key === "Escape") close(); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button ref={button} type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        {names.find(([l]) => l === lang)![1]}
        <svg viewBox="0 0 12 8" width="12" height="8" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M1 1l5 5 5-5" /></svg>
      </button>
      {open && (
        <div className="menu">
          {/* Safari does not focus a clicked button, so keep focus from leaving before the click lands */}
          {names.map(([l, name]) => <button key={l} type="button" lang={l} aria-pressed={l === lang} onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(l); close(); }}><b>{name}</b></button>)}
        </div>
      )}
    </div>
  );
}
