import { useState } from "react";
import { loadWords, saveWords, type Word } from "./reviseStore";
import type { strings, Lang } from "./i18n";

export default function Revise({ t, onClose }: { t: (typeof strings)[Lang]; onClose: () => void }) {
  const [words, setWords] = useState(loadWords);
  const update = (list: Word[]) => { setWords(list); saveWords(list); };
  return (
    <section className="sheet" aria-label={t.revise}>
      <div className="modal-head"><h2>{t.revise}</h2><button onClick={onClose}>{t.close}</button></div>
      {!words.length && <p className="hint">{t.noWords}</p>}
      {words.map((w) => (
        <div key={w.term} className="bot">
          <p><strong>{w.term}</strong>: {w.meaning}</p>
          <div className="chips">
            <button aria-pressed={w.done} onClick={() => update(words.map((x) => (x === w ? { ...x, done: !w.done } : x)))}>{w.done ? t.understood : t.revisit}</button>
            <button onClick={() => update(words.filter((x) => x !== w))}>{t.remove}</button>
          </div>
        </div>
      ))}
    </section>
  );
}
