import { useEffect, useRef, useState } from "react";

interface Props { question: string; lang: "en" | "hi"; passage?: string; busy?: boolean; onShown?(): void; onSubmit(answer: string): void }

export default function QuestionScreen({ question, lang, passage, busy, onShown, onSubmit }: Props) {
  const [answer, setAnswer] = useState("");
  const shown = useRef(false);
  useEffect(() => {
    if (!shown.current) { shown.current = true; onShown?.(); }
  }, []);
  const hi = lang === "hi";
  return (
    <>
      {hi && <p className="hint">The same question, now in Hindi.</p>}
      <h1 lang={lang} className="question">{question}</h1>
      {passage && <details><summary>Original text</summary><p className="passage">{passage}</p></details>}
      <label>{hi ? "Your answer (Hindi, English or Hinglish)" : "Your answer"}
        <textarea rows={5} maxLength={4000} value={answer} onChange={(e) => setAnswer(e.target.value)} />
      </label>
      <button className="primary" disabled={busy || !answer.trim()} onClick={() => onSubmit(answer)}>
        {busy ? "Checking…" : "Check my answer"}
      </button>
    </>
  );
}
