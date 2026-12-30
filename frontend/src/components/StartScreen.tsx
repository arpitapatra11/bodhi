import { useState } from "react";

const MAX = 4000;

export default function StartScreen({ onStart, busy }: { onStart(firstName: string, passage: string): void; busy?: boolean }) {
  const [name, setName] = useState("");
  const [passage, setPassage] = useState("");
  const tooLong = passage.length > MAX;
  return (
    <>
      <div className="orb" aria-hidden="true" />
      <p className="hello">{name.trim() ? `Hello, ${name.trim()}` : "Hello, I’m Bodhi"}</p>
      <h1>What are you studying today?</h1>
      <label>First name<input value={name} maxLength={60} autoComplete="given-name" onChange={(e) => setName(e.target.value)} /></label>
      <label>Passage, in English<textarea rows={9} value={passage} aria-invalid={tooLong} aria-describedby="count" onChange={(e) => setPassage(e.target.value)} /></label>
      <p id="count" className={tooLong ? "error" : "hint"} role={tooLong ? "alert" : undefined}>
        {tooLong ? `Please shorten your passage to ${MAX} characters. It has ${passage.length}.` : `${passage.length} of ${MAX} characters`}
      </p>
      <button className="primary" disabled={busy || tooLong || !name.trim() || !passage.trim()} onClick={() => onStart(name.trim(), passage)}>
        {busy ? "Writing your question…" : "Ask me a question"}
      </button>
    </>
  );
}
