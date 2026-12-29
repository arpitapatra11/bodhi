import FontToggle from './components/FontToggle';
import { useEffect, useReducer, useRef, useState } from "react";
import * as api from "./api";
import { applySettings, loadSettings, saveSettings, type A11ySettings } from "./a11y";
import ConsentScreen from "./components/ConsentScreen";
import QuestionScreen from "./components/QuestionScreen";
import ResultScreen from "./components/ResultScreen";
import StartScreen from "./components/StartScreen";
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
  const queue = useRef(Promise.resolve());
  const durations = useRef<Record<string, number>>({});
  const shownAt = useRef(0);

  useEffect(() => applySettings(settings), [settings]);
  useEffect(() => { window.scrollTo?.(0, 0); }, [flow.step]);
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
    catch (e) { setError(e instanceof api.ApiError ? e.message : "Couldn’t reach Bodhi. Check your connection and try again."); }
    finally { setBusy(false); }
  };

  const start = (firstName: string, passage: string) => run(async () => {
    setName(firstName);
    const pair = await api.createPair(session, passage);
    durations.current = {};
    dispatch({ type: "pair_ready", passage, pair, questionId: crypto.randomUUID() });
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
  });

  const remove = () => run(async () => {
    await queue.current;
    await api.deleteMyData(session);
    try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
    setSession(sessionId()); setName(""); setConfirming(false);
    dispatch({ type: "deleted" });
  });

  const stage: Stage | null = flow.step === "question_en" ? "en" : flow.step === "question_hi" ? "hi" : flow.step === "retry" ? "retry" : null;
  const report = (type: EventType) => () => log(type, { question_id: flow.questionId });

  return (
    <div className="page">
      <header>
        <span className="brand">Bodhi <span lang="hi">बोधि</span></span>
        <div role="group" aria-label="Display settings">
          <button aria-label={`Text size ${settings.textScale}x, change`} onClick={() => change({ ...settings, textScale: settings.textScale === 1 ? 1.25 : settings.textScale === 1.25 ? 1.5 : 1 })}>Text {settings.textScale}x</button>
          <button aria-pressed={settings.highContrast} onClick={() => change({ ...settings, highContrast: !settings.highContrast })}>Contrast</button>
        </div>
      </header>
      <main>
        {flow.step === "consent" && <ConsentScreen onContinue={(storeAnswers) => { log("consent", { store_answers: storeAnswers }, ""); dispatch({ type: "consented", storeAnswers }); }} />}
        {flow.step === "start" && <StartScreen busy={busy} onStart={start} />}
        {stage && (
          <QuestionScreen key={stage} busy={busy} lang={stage === "hi" ? "hi" : "en"} passage={flow.passage}
            question={stage === "hi" ? flow.pair!.question_hi : flow.pair!.question_en}
            onShown={() => { shownAt.current = performance.now(); log("question_shown", { question_id: flow.questionId, stage }); }}
            onSubmit={(a) => submit(stage, a)} />
        )}
        {flow.step === "result" && flow.result && (
          <ResultScreen verdict={flow.result.verdict} explanation={flow.result.explanation}
            onRetry={flow.result.verdict === "concept_gap" ? () => dispatch({ type: "retry_started" }) : undefined}
            onDispute={() => { report("dispute")(); dispatch({ type: "dispute" }); }}
            onReportHindi={report("report_hindi")} onReportUnclear={report("report_unclear")}
            onRestart={() => dispatch({ type: "restart" })} />
        )}
        {flow.step === "done" && (
          <>
            <h1>{flow.retryCorrect ? "That’s right this time" : "This idea is worth another look"}</h1>
            <p>{flow.retryCorrect ? "The new explanation worked. Keep going." : "Some ideas take a few passes. Reread the line from your passage or ask your teacher."}</p>
            <button className="primary" onClick={() => dispatch({ type: "restart" })}>Try another passage</button>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </main>
      <footer>
        {confirming ? (
          <>
            <p>Delete everything Bodhi has stored for this session? This can’t be undone.</p>
            <button className="danger" disabled={busy} onClick={remove}>Yes, delete it</button>
            <button onClick={() => setConfirming(false)}>Keep it</button>
          </>
        ) : <button className="quiet" disabled={busy} onClick={() => setConfirming(true)}>Delete my data</button>}
      </footer>
    </div>
  );
}
