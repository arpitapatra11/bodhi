import { useEffect, useState } from "react";
import { sentences } from "./text";
import type { strings, Lang } from "./i18n";

export default function Listen({ text, t }: { text: string; t: (typeof strings)[Lang] }) {
  const [on, setOn] = useState(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  if (!("speechSynthesis" in window)) return null;

  const toggle = () => {
    window.speechSynthesis.cancel();
    setOn(!on);
    if (on) return;
    const list = sentences(text);
    list.forEach((s, i) => {
      const u = new SpeechSynthesisUtterance(s);
      u.lang = /[\u0900-\u097F]/.test(s) ? "hi-IN" : "en-IN";
      u.rate = 0.9;
      u.onerror = () => setOn(false);
      if (i === list.length - 1) u.onend = () => setOn(false);
      window.speechSynthesis.speak(u);
    });
  };
  return <button className="copy" aria-pressed={on} onClick={toggle}>🔊 {on ? t.stop : t.speak}</button>;
}