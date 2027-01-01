import Listen from "./Listen";
import Pictures from "./Pictures";
import { useState } from "react";
import { save, docxBlob, pdfBlob } from "./download";
import CopyButton from "./CopyButton";
import Sentences, { type Reply } from "./Sentences";
import { chunk } from "./bookStore";
import * as api from "./api";
import { textId, useSaved } from "./saved";
import type { strings, Lang } from "./i18n";

type T = (typeof strings)[Lang];
const langs: [api.StudyLang, string][] = [["en", "English"], ["hi", "हिन्दी"], ["hinglish", "Hinglish"]];

function Quiz({ questions, t }: { questions: api.Study["questions"]; t: T }) {
  const [picked, setPicked] = useSaved<Record<number, number>>("quiz:" + textId(questions[0]?.question ?? ""), {});
  return <>{questions.map((q, i) => (
    <div key={i} className="bot">
      <p>{q.question}</p>
      <div className="chips">{q.options.map((o, j) => <button key={j} aria-pressed={picked[i] === j} disabled={i in picked && picked[i] !== j} onClick={() => setPicked({ ...picked, [i]: j })}>{o}</button>)}</div>
      {i in picked && <p className="hint" role="status">{picked[i] === q.answer ? t.correct : `${t.answerIs} ${q.options[q.answer]}`}</p>}
    </div>
  ))}</>;
}

// actions, then a language, then the result
export default function StudyPanel({ text, session, t, only, pick, onAsk, onReply }: { text: string; session: string; t: T; only?: api.Action; pick?: api.Action[]; onAsk?: (text: string) => void; onReply?: (r: Reply | null) => void }) {
  const id = `${only ?? ""}:${textId(text)}`;
  const [action, setAction] = useSaved<api.Action | "visual" | undefined>("action:" + id, only);
  const [out, setOut] = useSaved<api.Study | undefined>("out:" + id, undefined);
  const [length, setLength] = useSaved<api.Length>("length:" + id, "standard");
  const [state, setState] = useState<"" | "busy" | "failed">("");
  const run = async (language: api.StudyLang) => {
    setState("busy"); setOut(undefined);
    api.track(session, "explain", { style: language, mode: action as string });
    try { setOut(await api.study(session, text, action as api.Action, language, length)); setState(""); }
    catch { setState("failed"); }
  };
  const actions: [api.Action | "visual", string][] = [["notes", t.notes], ["summarise", t.summarise], ["quiz", t.quiz], ["explain", t.explain], ["visual", t.visual]];
  const off = state === "busy" || !text.trim() || text.length > 12000;
  // the tutor, pictures and question check take one passage, so long text is offered in sections
  const pieces = chunk(text, 3900);
  const [at, setAt] = useSaved("section:" + id, 0);
  const [asking, setAsking] = useState(false);
  const piece = pieces[at] ?? text;
  return (
    <div className="bot">
      {!only && <div className="chips">
        {actions.filter(([a]) => !pick || (pick as string[]).includes(a)).map(([a, label]) => <button key={a} aria-pressed={action === a} disabled={state === "busy"} onClick={() => { setAsking(false); setAction(a); setOut(undefined); setState(""); if (a === "visual") api.track(session, "explain", { mode: a }); }}>{label}</button>)}
        {onAsk && <button onClick={() => { if (pieces.length > 1) { setAsking(true); setAction(undefined); } else onAsk(piece); }}>{t.askBtn}</button>}
      </div>}
      {pieces.length > 1 && (action === "explain" || action === "visual" || asking) && <div className="chips">{pieces.map((_, i) => <button key={i} aria-pressed={at === i} onClick={() => { setAt(i); if (asking) onAsk?.(pieces[i]); }}>{t.section} {i + 1}</button>)}</div>}
      {action === "summarise" && <div className="chips">{(["tldr", "standard", "detailed"] as const).map((l) => <button key={l} aria-pressed={length === l} disabled={state === "busy"} onClick={() => { setLength(l); setOut(undefined); }}>{t[l]}</button>)}</div>}
      {action === "explain" && onReply && <Sentences key={piece} passage={piece} session={session} t={t} onReply={onReply} />}
      {action === "visual" && <Pictures key={piece} text={piece} session={session} auto />}
      {action && (action !== "explain" || !onReply) && action !== "visual" && <><p className="hint">{t.chooseLang}</p>
        <div className="chips">{langs.map(([l, label]) => <button key={l} disabled={off} onClick={() => run(l)}>{label}</button>)}</div></>}
      {text.length > 12000 && <p className="error">{t.tooLong.replace("4000", "12000")}</p>}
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
  const [text, setText] = useSaved("edit:" + textId(initial), initial);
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
