import { useEffect, useReducer, useRef, useState } from "react";
import * as api from "./api";
import { applySettings, loadSettings, saveSettings, type A11ySettings } from "./a11y";
import { verdictCopy } from "./copy";
import { strings, type Lang } from "./i18n";
import { initialFlow, reduce } from "./flow";
import type { EventType, Stage } from "./types";

const KEY = "bodhi.session";
function sessionId(): string {
  try {
    const id = localStorage.getItem(KEY) ?? crypto.randomUUID();
    localStorage.setItem(KEY, id);
    return id;
  } catch { return crypto.randomUUID(); }
}

export default function App() {
  const [flow, dispatch] = useReducer(reduce, initialFlow);
  const [session, setSession] = useState(sessionId);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [settings, setSettings] = useState(loadSettings);
  const [lang, setLang] = useState<Lang>("en");
  const [draft, setDraft] = useState("");
  const [answers, setAnswers] = useState<Partial<Record<Stage, string>>>({});
  const [sent, setSent] = useState<string[]>([]);
  const [named, setNamed] = useState(false);
  const [adult, setAdult] = useState(false);
  const [keep, setKeep] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const shownKey = useRef("");
  const t = strings[lang];
  const queue = useRef(Promise.resolve());
  const durations = useRef<Record<string, number>>({});
  const shownAt = useRef(0);

  useEffect(() => applySettings(settings), [settings]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [flow.step, busy, error]);
  const change = (s: A11ySettings) => { setSettings(s); saveSettings(s); };

  // events go one at a time so they arrive in order; a lost event never blocks the student
  const log = (type: EventType, payload: object, firstName = name) => {
    queue.current = queue.current
      .then(() => api.sendEvent({ sessionId: session, firstName, type, payload }))
      .catch(() => {});
  };
  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await work(); }
    catch (e) { setError(e instanceof api.ApiError && lang === "en" ? e.message : t.failed); }
    finally { setBusy(false); }
  };

  const start = (firstName: string, passage: string) => run(async () => {
    setName(firstName);
    const pair = await api.createPair(session, passage);
    durations.current = {};
    dispatch({ type: "pair_ready", passage, pair, questionId: crypto.randomUUID() });
    setDraft(""); setAnswers({}); setSent([]);
  });

  const submit = (stage: Stage, answer: string) => run(async () => {
    const pair = flow.pair!;
    // time the first submit only, so a failed request does not count model waiting
    const duration_ms = (durations.current[stage] ??= Math.max(1, Math.round(performance.now() - shownAt.current)));
    const { correct } = await api.gradeAnswer(session, pair, stage === "hi" ? "hi" : "en", answer);
    const done = stage === "hi" || (stage === "en" && correct);
    const result = done
      ? await api.explain(session, flow.passage, pair, stage === "en", stage === "hi" ? correct : null)
      : undefined;
    log("answer", { question_id: flow.questionId, stage, correct, duration_ms, ...(flow.storeAnswers && { answer_text: answer }) });
    if (result) log("verdict", { question_id: flow.questionId, verdict: result.verdict });
    dispatch({ type: "graded", stage, correct, result });
    setAnswers((a) => ({ ...a, [stage]: answer })); setDraft("");
  });

  const remove = () => run(async () => {
    await queue.current;
    await api.deleteMyData(session);
    try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
    setSession(sessionId()); setName(""); setConfirming(false); setDraft(""); setAnswers({}); setAdult(false); setKeep(false); setNamed(false);
    dispatch({ type: "deleted" });
  });

  const stage: Stage | null = flow.step === "question_en" ? "en" : flow.step === "question_hi" ? "hi" : flow.step === "retry" ? "retry" : null;
  const report = (type: EventType) => () => log(type, { question_id: flow.questionId });


  useEffect(() => {
    const key = flow.questionId + stage;
    if (!stage || shownKey.current === key) return;
    shownKey.current = key;
    shownAt.current = performance.now();
    log("question_shown", { question_id: flow.questionId, stage });
  }, [stage, flow.questionId]);

  const restart = () => { dispatch({ type: "restart" }); setDraft(""); setAnswers({}); setSent([]); setError(""); };
  const starting = flow.step === "start" || flow.step === "consent";
  const tooLong = starting && draft.length > 4000;
  const ready = !busy && !tooLong && !!draft.trim() && (starting ? !!name.trim() : !!stage);
  const send = () => { if (ready) starting ? start(name.trim(), draft) : submit(stage!, draft); };

  const picker = (
    <select aria-label={t.language} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
      <option value="en">English</option>
      <option value="hi">हिन्दी</option>
    </select>
  );
  const me = (text?: string) => text && <div className="me">{text}</div>;
  const bot = (text: string, l: Lang) => <p className="bot question" lang={l}>{text}</p>;
  const result = flow.result;
  const copy = result && verdictCopy[result.verdict];
  const ex = result?.explanation;
  const reports: [EventType, string][] = [["dispute", t.dispute], ["report_hindi", t.badHindi], ["report_unclear", t.unclear]];

  return (
    <>
      <div className="shell" {...((flow.step === "consent" ? { inert: "" } : {}) as object)}>
        <aside>
          <span className="brand">{t.brand}</span>
          <button onClick={restart} disabled={busy}>+ {t.fresh}</button>
          <div className="side-end">
            <button onClick={() => change({ ...settings, textScale: settings.textScale === 1 ? 1.25 : settings.textScale === 1.25 ? 1.5 : 1 })}>{t.text} {settings.textScale}x</button>
            <button aria-pressed={settings.highContrast} onClick={() => change({ ...settings, highContrast: !settings.highContrast })}>{t.contrast}</button>
            {confirming ? (
              <>
                <p>{t.delQ}</p>
                <button className="danger" disabled={busy} onClick={remove}>{t.yes}</button>
                <button onClick={() => setConfirming(false)}>{t.no}</button>
              </>
            ) : <button disabled={busy} onClick={() => setConfirming(true)}>{t.del}</button>}
          </div>
        </aside>
        <main className={starting ? "empty" : ""}>
          <header>{picker}</header>
          <div className="scroll">
            <div className="column" aria-live="polite">
              {starting ? (
                <div className="welcome">
                  <div className="orb" aria-hidden="true" />
                  <p>{named ? `${t.greet}, ${name.trim()}` : t.hello}</p>
                  <h1>{t.ask}</h1>
                </div>
              ) : (
                <>
                  {me(flow.passage)}
                  {bot(flow.pair!.question_en, "en")}
                  {me(answers.en)}
                  {flow.enCorrect === false && <><p className="hint">{t.sameQ}</p>{bot(flow.pair!.question_hi, "hi")}{me(answers.hi)}</>}
                  {result && copy && (
                    <div className="bot">
                      <h2 className={result.verdict}>{lang === "hi" ? copy.titleHi : copy.titleEn}</h2>
                      <p>{lang === "hi" ? copy.bodyHi : copy.bodyEn}</p>
                      {ex && (
                        <>
                          {ex.needs_review && <p className="unsure" role="note">{t.unsure}</p>}
                          <p className="pre">{ex.text_hinglish}</p>
                          {ex.term_ladder.map((x) => (
                            <dl key={x.term_en}>
                              <dt>English</dt><dd><strong>{x.term_en}</strong></dd>
                              <dt>{t.everyday}</dt><dd lang="hi">{x.everyday_hi}</dd>
                              <dt>{t.formal}</dt><dd lang="hi">{x.formal_hi}</dd>
                            </dl>
                          ))}
                          <p className="hint">{t.source}</p>
                          <blockquote>{ex.source_line}</blockquote>
                        </>
                      )}
                      <div className="chips">
                        {flow.step === "result" && result.verdict === "concept_gap" && <button className="primary" onClick={() => dispatch({ type: "retry_started" })}>{t.again}</button>}
                        {reports.map(([type, label]) => (
                          <button key={type} disabled={sent.includes(type)} onClick={() => { setSent([...sent, type]); report(type)(); if (type === "dispute") dispatch({ type: "dispute" }); }}>{label}</button>
                        ))}
                      </div>
                      {sent.length > 0 && <p className="hint" role="status">{t.noted}</p>}
                    </div>
                  )}
                  {(flow.step === "retry" || flow.step === "done") && bot(flow.pair!.question_en, "en")}
                  {me(answers.retry)}
                  {flow.step === "done" && <p className="bot">{flow.retryCorrect ? t.right : t.notYet}</p>}
                </>
              )}
              {busy && <p className="hint" role="status">{t.wait}</p>}
              {error && <p className="error" role="alert">{error}</p>}
              <div ref={end} />
            </div>
          </div>
          {(starting || stage) ? (
            <div className="composer">
              <textarea aria-label={starting ? t.passage : t.answer} placeholder={starting ? t.passage : t.answer} rows={starting ? 4 : 2} value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
              <div className="bar">
                <span className={tooLong ? "error" : "hint"}>{tooLong ? t.tooLong : `${draft.length} / 4000`}</span>
                <button className="primary send" aria-label={starting ? t.askBtn : t.check} disabled={!ready} onClick={send}>↑</button>
              </div>
            </div>
          ) : <div className="composer done"><button className="primary" onClick={restart}>{t.fresh}</button></div>}
        </main>
      </div>
      {flow.step === "consent" && !named && (
        <div className="overlay">
          <form className="modal" role="dialog" aria-modal="true" aria-labelledby="nt" onSubmit={(e) => { e.preventDefault(); if (name.trim()) setNamed(true); }}>
            <div className="modal-head"><h2 id="nt">{t.hello}</h2>{picker}</div>
            <label className="field">{t.name}<input autoFocus maxLength={60} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <button className="primary" disabled={!name.trim()}>{t.next}</button>
          </form>
        </div>
      )}
      {flow.step === "consent" && named && (
        <div className="overlay">
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ct">
            <div className="modal-head"><h2 id="ct">{t.consentTitle}</h2>{picker}</div>
            <p>{t.consent}</p>
            <label><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />{t.adult}</label>
            <label><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />{t.keep}</label>
            <button className="primary" disabled={!adult} onClick={() => { log("consent", { store_answers: keep }, ""); dispatch({ type: "consented", storeAnswers: keep }); }}>{t.go}</button>
          </div>
        </div>
      )}
    </>
  );
}
