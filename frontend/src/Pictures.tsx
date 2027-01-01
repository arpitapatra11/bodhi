import { useEffect, useRef, useState } from "react";
import * as api from "./api";
import { textId, useSaved } from "./saved";

export default function Pictures({ text, session, auto }: { text: string; session: string; auto?: boolean }) {
  const [list, setList] = useSaved<api.Picture[]>("pictures:" + textId(text), []);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setBusy(true); setNote("Finding pictures…");
    try {
      const found = await api.images(session, text);
      setList(found);
      setNote(found.length ? "" : "No suitable pictures found.");
    } catch { setNote("Couldn’t load pictures."); }
    setBusy(false);
  };
  const started = useRef(false); // StrictMode runs effects twice; load once
  useEffect(() => { if (auto && !list.length && !started.current) { started.current = true; load(); } }, []);
  return (
    <div className="bot">
      <button className="copy" disabled={busy} onClick={() => (list.length ? setList([]) : load())}>{list.length ? "Hide pictures" : "Show pictures"}</button>
      {note && <p className="hint" role="status">{note}</p>}
      {list.map((p) => (
        <figure key={p.url} style={{ margin: 0 }}>
          <img src={p.url} alt={p.description || p.title} style={{ maxWidth: "100%" }} />
          <figcaption className="hint">From the internet: <a href={p.page} target="_blank" rel="noreferrer">{[p.title, p.author, p.license].filter(Boolean).join(", ")}</a></figcaption>
        </figure>
      ))}
    </div>
  );
}
