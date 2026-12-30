import { useState } from "react";
import type { Flow } from "./flow";
import type { strings, Lang } from "./i18n";

// built from what is already on screen, so no extra model call
export function makeNotes(passage: string, flow: Flow): string {
  const ex = flow.result?.explanation;
  return [
    passage,
    flow.pair && `Key terms: ${flow.pair.key_terms_en.join(", ")}`,
    flow.pair && `Question: ${flow.pair.question_en}`,
    ex?.text_hinglish,
    ...(ex?.term_ladder.map((x) => `${x.term_en}: ${x.everyday_hi} (${x.formal_hi})`) ?? []),
  ].filter(Boolean).join("\n\n");
}

export default function Notes({ initial, t, onClose }: { initial: string; t: (typeof strings)[Lang]; onClose: () => void }) {
  const [text, setText] = useState(initial);
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.download = "bodhi-notes.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <dialog className="sheet" aria-label={t.notes} ref={(d) => { if (d && !d.open) d.showModal?.(); }} onClose={onClose}>
      <div className="modal-head"><h2>{t.notes}</h2><button onClick={onClose}>{t.close}</button></div>
      <textarea aria-label={t.notes} value={text} onChange={(e) => setText(e.target.value)} />
      <button className="primary" onClick={download}>{t.download}</button>
    </dialog>
  );
}
