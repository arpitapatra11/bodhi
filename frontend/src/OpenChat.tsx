import { useEffect, useRef, useState } from "react";
import * as api from "./api";
import CopyButton from "./CopyButton";
import Listen from "./Listen";
import StudyPanel from "./StudyPanel";
import type { Reply } from "./Sentences";
import type { strings, Lang } from "./i18n";

const styles: [api.Style, string][] = [["en", "English"], ["hi", "हिन्दी"], ["hinglish", "Hinglish"]];

// open questions: pick a language once, then keep asking from the composer
export type Talked = { style?: api.Style; turns: { q: string; a: string }[] };

export default function OpenChat({ question, saved, onSave, session, t, onReply }: { question: string; saved?: Talked; onSave: (x: Talked) => void; session: string; t: (typeof strings)[Lang]; onReply: (r: Reply | null) => void }) {
  const [style, setStyle] = useState(saved?.style);
  const [turns, setTurns] = useState(saved?.turns ?? []);
  const [pending, setPending] = useState("");
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  const ask = async (q: string, language: api.Style) => {
    if (busy.current || !q.trim()) return false;
    busy.current = true; setPending(q); setFailed(false);
    api.track(session, "ask", { style: language });
    const history = turns.slice(-3).flatMap((x) => [("Student: " + x.q).slice(0, 2000), ("Bodhi: " + x.a).slice(0, 2000)]);
    let ok = true;
    try { const { text } = await api.chat(session, q, language, history); setTurns((all) => [...all, { q, a: text }]); }
    catch { setFailed(true); ok = false; }
    busy.current = false; setPending("");
    return ok;
  };
  // the composer keeps this function, so it reads the latest history through a ref
  const latest = useRef(ask);
  latest.current = ask;
  useEffect(() => { if (style) onReply({ label: t.askAnything, send: (s) => latest.current(s, style) }); }, [style, t]);
  useEffect(() => () => onReply(null), []);
  useEffect(() => { onSave({ style, turns: turns.slice(-20) }); }, [style, turns]);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [turns, pending, failed]);

  const first = !turns.length;
  return (
    <>
      {first && <div className="me">{question}</div>}
      {turns.map((x, i) => (
        <div key={i} style={{ display: "contents" }}>
          <div className="me">{x.q}</div>
          <div className="bot">
            <p className="pre">{x.a}</p>
            <Listen text={x.a} t={t} />
            <CopyButton label={t.copy} done={t.copied} text={x.a} />
            <StudyPanel text={x.a} session={session} t={t} pick={["notes", "summarise"]} />
          </div>
        </div>
      ))}
      {!first && pending && <div className="me">{pending}</div>}
      {first && !pending && <><p className="hint">{t.chooseLang}</p>
        <div className="chips">{styles.map(([s, label]) => <button key={s} onClick={() => { setStyle(s); ask(question, s); }}>{label}</button>)}</div></>}
      {pending && <p className="thinking" role="status"><i aria-hidden="true" />{t.thinking}</p>}
      {failed && <p className="error" role="alert">{t.failed}</p>}
      <div ref={end} />
    </>
  );
}
