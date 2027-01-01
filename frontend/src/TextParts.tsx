import { useState, type ComponentProps } from "react";
import { chunk } from "./bookStore";
import StudyPanel from "./StudyPanel";

// long text from a Word, text or photo file is studied one part at a time
export default function TextParts(props: ComponentProps<typeof StudyPanel>) {
  const [at, setAt] = useState(0);
  const parts = chunk(props.text);
  return (
    <>
      {parts.length > 1 && <div className="chips">{parts.map((_, i) => <button key={i} aria-pressed={at === i} onClick={() => setAt(i)}>{props.t.part} {i + 1}</button>)}</div>}
      <StudyPanel key={at} {...props} text={parts[at] ?? props.text} />
    </>
  );
}
