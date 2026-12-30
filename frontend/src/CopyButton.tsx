import { useState } from "react";

export default function CopyButton({ text, label, done }: { text: string; label: string; done: string }) {
  const [copied, setCopied] = useState("");
  return (
    <button className="tool copy" aria-label={label} title={label} onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(text), () => {})}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M9 9h11v11H9zM5 15H4V4h11v1" /></svg>
      <span role="status">{copied === text ? done : ""}</span>
    </button>
  );
}
