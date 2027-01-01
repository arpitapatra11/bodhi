import Listen from "./Listen";
import { useEffect, useRef, useState, type ReactNode } from "react";
import * as api from "./api";
import { textId, useSaved } from "./saved";
import { sentences } from "./text";
import { addWord } from "./reviseStore";
import type { strings, Lang } from "./i18n";

// what the chat composer sends to while a doubt or an exam attempt is open
export type Reply = { label: string; send: (text: string) => Promise<boolean> };
type Turn = { me: string; out: api.Tutor; action: api.TutorAction; style: api.Style };
const styles: [api.Style, string][] = [["hinglish", "Hinglish"], ["en", "Simple English"], ["hi", "हिन्दी"]];

export default function Sentences({ passage, session, t, onReply }: { passage: string; session: string; t: (typeof strings)[Lang]; onReply: (r: Reply | null) => void }) {
  const id = textId(passage);
  const [list, setList] = useSaved("list:" + id, () => sentences(passage));
  const [at, setAt] = useSaved("at:" + id, 0);
  const [style, setStyle] = useSaved<api.Style>("style:" + id, "hinglish");
  const [mode, setMode] = useState<"ask" | "express" | null>(null);
  const [turns, setTurns] = useSaved<Turn[]>("turns:" + id, []);
  const [state, setState] = useState<"" | "busy" | "failed">("");
  const sentence = list[at] ?? "";
  const [reported, setReported] = useState<string[]>([]);

  const run = async (action: api.TutorAction, me: string, input = "") => {
    if (state === "busy") return false;
    setState("busy");
    try {
      const history = turns.slice(-3).flatMap((x) => [x.me, x.out.text ?? ""]);
      const out = await api.tutor({ session_id: session, passage, sentence, style, action, input, history });
      setTurns((all) => [...all, { me, out, action, style }]);
      // the doubt and the attempt are never logged, only that they happened
      if (action === "word") { addWord(input, out.meaning_here ?? ""); api.track(session, "word", { style, term: input.slice(0, 60) }); }
      else if (action === "ask") api.track(session, "ask", { style });
      else if (action === "express") api.track(session, "attempt", { style, status: out.status ?? "" });
      else api.track(session, "explain", { style, mode: action });
      setState("");
      return true;
    } catch { setState("failed"); return false; }
  };

  // a ref keeps the sender current without re-registering (and re-rendering the app) on every render
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    onReply(mode && { label: mode === "ask" ? t.doubtBox : t.examBox, send: (s) => latest.current(mode, s, s) });
  }, [mode, t]);
  useEffect(() => () => onReply(null), []);

  const chip = (label: string, go: () => void, pressed?: boolean, off = false) => <button key={label} aria-pressed={pressed} disabled={off || state === "busy"} onClick={go}>{label}</button>;
  const move = (n: number) => { setAt(n); setMode(null); };
  const line = (label: string, text?: ReactNode) => text ? <p><span className="hint">{label}: </span>{text}</p> : null;

  return (
    <div className="bot">
      {turns.map(({ me, out, action, style: used }, i) => (
        <div key={i} className="bot">
          <div className="me">{me}</div>
          {out.source && <p className="hint">{out.source === "passage" ? t.fromBook : t.extra}</p>}
          {out.unsure && <p className="unsure" role="note">{t.unsure}</p>}
          {out.text && <p className="pre">{out.text}</p>}
          {(out.text || out.meaning_here) && <Listen text={[out.text, out.meaning_here].filter(Boolean).join(". ")} t={t} />}
          {out.tip && <p className="hint">{out.tip}</p>}
          {!!out.terms?.length && <div className="chips">{out.terms.map((w) => chip(w, () => run("word", w, w)))}</div>}
          {out.meaning_here && <p>{out.meaning_here}</p>}
          {line(t.everydayUse, out.everyday_meaning)}
          {line(t.confused, out.confused_with)}
          {line(t.examUse, out.exam_use)}
          {line(t.formal, out.formal_hi)}
          {out.starter && <p>{out.starter}</p>}
          {line(t.gotRight, out.kept_ideas?.join("; "))}
          {line(t.termsUsed, out.key_terms_used?.join(", "))}
          {line(t.wrong, out.incorrect_points?.join("; "))}
          {line(t.missing, out.missing_points?.join("; "))}
          {out.rewrite && <><p className="hint">{t.yourAnswer}</p><blockquote>{out.rewrite}</blockquote></>}
          <div className="chips">
            {([["report_hindi", t.badHindi], ["report_unclear", t.unclearHelp]] as const)
              .filter(([type]) => type !== "report_hindi" || used !== "en")
              .map(([type, label]) => chip(label, () => { setReported([...reported, i + type]); api.track(session, type, { style: used, mode: action }); }, undefined, reported.includes(i + type)))}
          </div>
          {reported.some((r) => r.startsWith(i + "report")) && <p className="hint" role="status">{t.noted}</p>}
        </div>
      ))}
      <p className="hint">{t.source} · {at + 1} / {list.length}</p>
      <blockquote>{sentence}</blockquote>
      <div className="chips">
        {chip(t.prev, () => move(at - 1), undefined, at === 0)}
        {chip(t.next1, () => move(at + 1), undefined, at >= list.length - 1)}
        {chip(t.join, () => setList([...list.slice(0, at), `${sentence} ${list[at + 1]}`, ...list.slice(at + 2)]), undefined, at >= list.length - 1)}
      </div>
      <div className="chips">{styles.map(([s, label]) => chip(label, () => setStyle(s), style === s))}</div>
      <div className="chips">
        {(["meaning", "example", "why"] as const).map((a) => chip(t[a], () => { setMode(null); run(a, t[a]); }))}
        {chip(t.doubt, () => setMode(mode === "ask" ? null : "ask"), mode === "ask")}
        {chip(t.exam, () => setMode(mode === "express" ? null : "express"), mode === "express")}
      </div>
      {state === "busy" && <p className="thinking" role="status"><i aria-hidden="true" />{t.thinking}</p>}
      {state === "failed" && <p className="error" role="alert">{t.failed}</p>}
    </div>
  );
}
