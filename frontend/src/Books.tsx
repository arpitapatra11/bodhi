import { useEffect, useState, useRef } from "react";
import * as api from "./api";
import { Book, chunk, listBooks, openPdf, removeBook, saveBook } from "./bookStore";
import CopyButton from "./CopyButton";
import { save } from "./download";
import type { strings, Lang } from "./i18n";

type Pdf = Awaited<ReturnType<typeof openPdf>>;
const MAX_PAGES = 40;

export default function Books({ session, t }: { session: string; t: (typeof strings)[Lang] }) {
  const input = useRef<HTMLInputElement>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [book, setBook] = useState<Book>();
  const [pdf, setPdf] = useState<Pdf>();
  const [range, setRange] = useState({ from: 1, to: 1 });
  const [lang, setLang] = useState<api.StudyLang>("en");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const refresh = () => listBooks().then(setBooks, () => setError(t.noStore));
  useEffect(() => { refresh(); }, []);
  useEffect(() => () => { pdf?.close(); }, [pdf]);

  const guard = async (what: string, message: string, job: () => Promise<void>) => {
    setBusy(what); setError("");
    try { await job(); } catch { setError(message); }
    setBusy("");
  };
  const show = async (b: Book) => {
    const p = await openPdf(b.file);
    setBook(b); setPdf(p); setRange({ from: 1, to: Math.min(p.pages, 5) });
  };
  const add = (file?: File) => file && guard(t.readingFile, t.bookFail, async () => {
    const b: Book = { id: crypto.randomUUID(), name: file.name, file, notes: {} };
    await show(b); // opens first, so a broken file is never stored
    await saveBook(b);
    await refresh();
  });

  const key = `${range.from}-${range.to}-${lang}`;
  const notes = book?.notes[key];
  const valid = !!pdf && range.from >= 1 && range.to <= pdf.pages && range.to >= range.from && range.to - range.from < MAX_PAGES;
  const make = () => guard(t.thinking, t.failed, async () => {
    const parts = chunk(await pdf!.text(range.from, range.to));
    if (!parts.length) return setError(t.scanned);
    let b = book!;
    const done = [...(b.notes[key] ?? [])];
    // saved after every part, so a failure or a second visit does not repeat finished ones
    for (let i = done.length; i < parts.length; i++) {
      setBusy(`${t.thinking} ${i + 1}/${parts.length}`);
      done.push((await api.study(session, parts[i], "notes", lang)).text);
      b = { ...b, notes: { ...b.notes, [key]: [...done] } };
      setBook(b);
      await saveBook(b);
    }
    await refresh();
  });
  const text = notes?.join("\n\n") ?? "";

  return (
    <section className="sheet" aria-label={t.library}>
      <h2>{t.lib}</h2>
      <p className="hint">{t.bookHint}</p>
      <input ref={input} type="file" hidden accept=".pdf" onChange={(e) => { add(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="menu still">
        <button type="button" disabled={!!busy} onClick={() => input.current?.click()}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M20 11l-8.5 8.5a5 5 0 01-7-7L13 4a3.5 3.5 0 015 5l-8.5 8.5a2 2 0 01-3-3L14 7" /></svg>
          <b>{t.addBook}</b>
        </button>
      </div>
      {!books.length && !busy && !error && <p className="hint">{t.emptyLib}</p>}
      {books.map((b) => (
        <div key={b.id} className="chips">
          <button aria-pressed={book?.id === b.id} disabled={!!busy} onClick={() => guard(t.readingFile, t.bookFail, () => show(b))}>{b.name}</button>
          <button disabled={!!busy} onClick={() => guard("", t.noStore, async () => { await removeBook(b.id); if (book?.id === b.id) { setBook(undefined); setPdf(undefined); } await refresh(); })}>{t.removeBook}</button>
        </div>
      ))}
      {book && pdf && <>
        <div className="chips">{pdf.chapters.map((c, i) => <button key={i} disabled={!!busy} aria-pressed={range.from === c.from && range.to === c.to} onClick={() => setRange({ from: c.from, to: c.to })}>{c.title}</button>)}</div>
        <div className="chips">
          {(["from", "to"] as const).map((k) => <label key={k}>{k === "from" ? t.fromPage : t.toPage} <input type="number" min={1} max={pdf.pages} disabled={!!busy} value={range[k] || ""} onChange={(e) => setRange({ ...range, [k]: Number(e.target.value) })} /></label>)}
          <span className="hint">/ {pdf.pages}</span>
        </div>
        <div className="chips">{([["en", "English"], ["hi", "हिन्दी"], ["hinglish", "Hinglish"]] as const).map(([l, label]) => <button key={l} aria-pressed={lang === l} disabled={!!busy} onClick={() => setLang(l)}>{label}</button>)}</div>
        {!valid && <p className="error">{t.badRange}</p>}
        <button className="primary" disabled={!valid || !!busy} onClick={make}>{t.notes}</button>
      </>}
      {busy && <p className="thinking" role="status"><i aria-hidden="true" />{busy}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {text && <>
        <p className="pre">{text}</p>
        <div className="chips"><CopyButton label={t.copy} done={t.copied} text={text} /><button onClick={() => save(new Blob([text], { type: "text/plain;charset=utf-8" }), "bodhi-notes.txt")}>{t.download} .txt</button></div>
      </>}
    </section>
  );
}
