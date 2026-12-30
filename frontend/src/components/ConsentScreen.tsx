import { useState } from "react";

export default function ConsentScreen({ onContinue }: { onContinue(storeAnswers: boolean): void }) {
  const [adult, setAdult] = useState(false);
  const [store, setStore] = useState(false);
  return (
    <>
      <div className="orb" aria-hidden="true" />
      <p className="hello">Hello, I’m Bodhi</p>
      <h1>Stuck on the English, or on the idea?</h1>
      <p lang="hi" className="sub">अटके English पर हैं, या idea पर?</p>
      <p>Bodhi stores your first name, a random session ID, which answers were right or wrong, how long you took and which buttons you pressed. Your passage and answers are sent to Google’s Gemini service to create and check questions. Please do not type personal details.</p>
      <label className="check"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />I am 18 or older. (required)</label>
      <label className="check"><input type="checkbox" checked={store} onChange={(e) => setStore(e.target.checked)} />You may also store the text of my answers to improve Bodhi. (optional)</label>
      <button className="primary" disabled={!adult} onClick={() => onContinue(store)}>Continue</button>
    </>
  );
}
