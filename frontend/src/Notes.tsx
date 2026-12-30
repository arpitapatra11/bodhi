import StudyPanel from "./StudyPanel";
import { pasteReflowed } from "./text";
import type { strings, Lang } from "./i18n";

export default function Notes({ text, onText, session, t, onClose }: { text: string; onText: (s: string) => void; session: string; t: (typeof strings)[Lang]; onClose: () => void }) {
  return (
    <section className="sheet" aria-label={t.notes}>
      <div className="modal-head"><h2>{t.notes}</h2><button onClick={onClose}>{t.close}</button></div>
      <textarea className="input" onPaste={(e) => pasteReflowed(e, onText)} aria-label={t.paste} placeholder={t.paste} value={text} onChange={(e) => onText(e.target.value)} />
      <StudyPanel only="notes" text={text} session={session} t={t} />
    </section>
  );
}
