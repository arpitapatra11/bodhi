import Listen from "./Listen";
import Pictures from "./Pictures";
import { useState } from "react";
import { save, docxBlob, pdfBlob } from "./download";
import CopyButton from "./CopyButton";
import Sentences, { type Reply } from "./Sentences";
import * as api from "./api";
import type { strings, Lang } from "./i18n";

type T = (typeof strings)[Lang];
const langs: [api.StudyLang, string][] = [["en", "English"], ["hi", "हिन्दी"], ["hinglish", "Hinglish"]];

function Quiz({ questions, t }: { questions: api.Study["questions"]; t: T }) {
  const [picked, setPicked] = useState<Record<number, number>>({});
  return <>{questions.map((q, i) => (
    <div key={i} className="bot">
      <p>{q.question}</p>
      <div className="chips">{q.options.map((o, j) => <button key={j} aria-pressed={picked[i] === j} disabled={i in picked && picked[i] !== j} onClick={() => setPicked({ ...picked, [i]: j })}>{o}</button>)}</div>
      {i in picked && <p className="hint" role="status">{picked[i] === q.answer ? t.correct : `${t.answerIs} ${q.options[q.answer]}`}</p>}
    </div>
  ))}</>;
}

// actions, then a language, then the result
export default function StudyPanel({ text, session, t, only, onAsk, onReply }: { text: string; session: string; t: T; only?: api.Action; onAsk?: () => void; onReply?: (r: Reply | null) => void }) {
  const [action, setAction] = useState<api.Action | "visual" | undefined>(only);
  const [out, setOut] = useState<api.Study>();
  const [length, setLength] = useState<api.Length>("standard");
  const [state, setState] = useState<"" | "busy" | "failed">("");
  const run = async (language: api.StudyLang) => {
    setState("busy"); setOut(undefined);
    api.track(session, "explain", { style: language, mode: action as string });
    try { setOut(await api.study(session, text, action as api.Action, language, length)); setState(""); }
    catch { setState("failed"); }
  };
  const actions: [api.Action | "visual", string][] = [["notes", t.notes], ["summarise", t.summarise], ["quiz", t.quiz], ["explain", t.explain], ["visual", t.visual]];
  const off = state === "busy" || !text.trim() || text.length > 4000;
  return (
    <div className="bot">
      {!only && <div className="chips">
        {actions.map(([a, label]) => <button key={a} aria-pressed={action === a} disabled={state === "busy"} onClick={() => { setAction(a); setOut(undefined); setState(""); if (a === "visual") api.track(session, "explain", { mode: a }); }}>{label}</button>)}
        {onAsk && <button onClick={onAsk}>{t.askBtn}</button>}
      </div>}
      {action === "summarise" && <div className="chips">{(["tldr", "standard", "detailed"] as const).map((l) => <button key={l} aria-pressed={length === l} disabled={state === "busy"} onClick={() => { setLength(l); setOut(undefined); }}>{t[l]}</button>)}</div>}
      {action === "explain" && onReply && <Sentences passage={text} session={session} t={t} onReply={onReply} />}
      {action === "visual" && text.length <= 4000 && <Pictures text={text} session={session} auto />}
      {action && action !== "explain" && action !== "visual" && <><p className="hint">{t.chooseLang}</p>
        <div className="chips">{langs.map(([l, label]) => <button key={l} disabled={off} onClick={() => run(l)}>{label}</button>)}</div></>}
      {text.length > 4000 && <p className="error">{t.tooLong}</p>}
      {state === "busy" && <p className="thinking" role="status"><i aria-hidden="true" />{t.thinking}</p>}
      {state === "failed" && <p className="error" role="alert">{t.failed}</p>}
      {out && (action === "quiz" ? <Quiz key={out.questions[0]?.question} questions={out.questions} t={t} />
        : only === "notes" ? <NotesOut initial={out.text} t={t} />
        : <p className="pre">{out.text}</p>)}
      {out && action !== "quiz" && <Listen text={out.text} t={t} />}
      {out && only !== "notes" && <CopyButton label={t.copy} done={t.copied} text={action === "quiz" ? out.questions.map((q, i) => `${i + 1}. ${q.question}\n${q.options.map((o) => `- ${o}`).join("\n")}`).join("\n\n") : out.text} />}
    </div>
  );
}

function NotesOut({ initial, t }: { initial: string; t: T }) {
  const [text, setText] = useState(initial);
  return (
    <>
      <textarea aria-label={t.notes} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="chips" role="group" aria-label={t.download}>
        <span className="hint">{t.download}:</span>
        <button onClick={() => save(pdfBlob(text), "bodhi-notes.pdf")}>.pdf</button>
        <button onClick={async () => save(await docxBlob(text), "bodhi-notes.docx")}>.docx</button>
        <button onClick={() => save(new Blob([text], { type: "text/plain;charset=utf-8" }), "bodhi-notes.txt")}>.txt</button>
      </div>
      <CopyButton label={t.copy} done={t.copied} text={text} />
    </>
  );
}
