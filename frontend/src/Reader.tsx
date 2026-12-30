import { useEffect, useRef, useState } from "react";
import { stats } from "./text";
import type { strings, Lang } from "./i18n";

export default function Reader({ text, onText, t, onClose }: { text: string; onText: (s: string) => void; t: (typeof strings)[Lang]; onClose: () => void }) {
  const [size, setSize] = useState(1.2);
  const [gap, setGap] = useState(1.8);
  const [font, setFont] = useState(true);
  const [auto, setAuto] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  const { words, sentences, minutes: m } = stats(text);
  const minutes = words ? m : 0;
  const canSpeak = "speechSynthesis" in window;

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => page.current?.scrollBy(0, 1), 60);
    return () => clearInterval(id);
  }, [auto]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const speak = () => {
    window.speechSynthesis.cancel();
    setSpeaking(!speaking);
    if (speaking) return;
    // one utterance per sentence: some browsers cut off long ones
    sentences.forEach((s, i) => {
      const u = new SpeechSynthesisUtterance(s);
      u.lang = /[\u0900-\u097F]/.test(s) ? "hi-IN" : "en-IN";
      u.rate = 0.9;
      if (i === sentences.length - 1) u.onend = () => setSpeaking(false);
      window.speechSynthesis.speak(u);
    });
  };
  const step = (label: string, sign: string, off: boolean, go: () => void) => <button aria-label={label} title={label} disabled={off} onClick={go}>{sign}</button>;

  return (
    <dialog className="sheet" aria-label={t.reader} ref={(d) => { if (d && !d.open) d.showModal?.(); }} onClose={onClose}>
      <div className="modal-head"><h2>{t.reader}</h2><button onClick={onClose}>{t.close}</button></div>
      <textarea className="input" aria-label={t.paste} placeholder={t.paste} value={text} onChange={(e) => { window.speechSynthesis?.cancel(); setSpeaking(false); onText(e.target.value); }} />
      <div className="toolbar">
        <span>{step(t.smaller, "A−", size <= 1, () => setSize(size - 0.2))}{Math.round((size / 1.2) * 100)}%{step(t.bigger, "A+", size >= 2, () => setSize(size + 0.2))}</span>
        <span>{step(t.spacingLess, "≡−", gap <= 1.5, () => setGap(gap - 0.3))}{gap.toFixed(1)}{step(t.spacingMore, "≡+", gap >= 2.6, () => setGap(gap + 0.3))}</span>
        <button aria-pressed={font} onClick={() => setFont(!font)}>{t.font}</button>
        <button aria-pressed={auto} onClick={() => setAuto(!auto)}>{t.scroll}</button>
        {canSpeak && <button aria-pressed={speaking} onClick={speak}>{speaking ? t.stop : t.speak}</button>}
      </div>
      <dl className="stats">
        {[[words, t.wordCount], [sentences.length, t.sentences], [minutes, t.minutes]].map(([n, label]) => <div key={label}><dd>{n}</dd><dt>{label}</dt></div>)}
      </dl>
      <div ref={page} className={font ? "page dys" : "page"} tabIndex={0} style={{ fontSize: `${size}rem`, lineHeight: gap }}>{text}</div>
    </dialog>
  );
}
