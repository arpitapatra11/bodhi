import { useEffect, useRef, useState } from "react";
import { stats } from "./text";
import { pasteReflowed, reflow } from "./text";
import type { strings, Lang } from "./i18n";

export default function Reader({ text, onText, t, onClose }: { text: string; onText: (s: string) => void; t: (typeof strings)[Lang]; onClose: () => void }) {
  const [size, setSize] = useState(100);
  const [gap, setGap] = useState(18);
  const [font, setFont] = useState(true);
  const [auto, setAuto] = useState(false);
  const [delay, setDelay] = useState(3); // tenths of a second between scroll steps
  const [speaking, setSpeaking] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  const { words, sentences, minutes: m } = stats(text);
  const minutes = words ? m : 0;
  const canSpeak = "speechSynthesis" in window;

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => page.current?.closest(".scroll")?.scrollBy(0, 4), delay * 100);
    return () => clearInterval(id);
  }, [auto, delay]);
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
    <section className="sheet" aria-label={t.reader}>
      <div className="modal-head"><h2>{t.reader}</h2><button onClick={onClose}>{t.close}</button></div>
      <textarea className="input" onPaste={(e) => pasteReflowed(e, onText)} aria-label={t.paste} placeholder={t.paste} value={text} onChange={(e) => { window.speechSynthesis?.cancel(); setSpeaking(false); onText(e.target.value); }} />
      <div className="toolbar">
        <span>{step(t.smaller, "A−", size <= 50, () => setSize(size - 10))}{size}%{step(t.bigger, "A+", size >= 150, () => setSize(size + 10))}</span>
        <span>{step(t.spacingLess, "≡−", gap <= 10, () => setGap(gap - 1))}{(gap / 10).toFixed(1)}{step(t.spacingMore, "≡+", gap >= 30, () => setGap(gap + 1))}</span>
        <button aria-pressed={font} onClick={() => setFont(!font)}>{t.font}</button>
        <button aria-pressed={auto} onClick={() => setAuto(!auto)}>{t.scroll}</button>
        <span>{t.speed}{step(t.faster, "−", delay <= 1, () => setDelay(delay - 1))}{(delay / 10).toFixed(1)}s{step(t.slower, "+", delay >= 10, () => setDelay(delay + 1))}</span>
        {canSpeak && <button aria-pressed={speaking} onClick={speak}>{speaking ? t.stop : t.speak}</button>}
      </div>
      <dl className="stats">
        {[[words, t.wordCount], [sentences.length, t.sentences], [minutes, t.minutes]].map(([n, label]) => <div key={label}><dd>{n}</dd><dt>{label}</dt></div>)}
      </dl>
      <div ref={page} className={font ? "page dys" : "page"} tabIndex={0} style={{ fontSize: `${(1.2 * size) / 100}rem`, lineHeight: gap / 10 }}>{reflow(text)}</div>
    </section>
  );
}
