import { useEffect, useState } from "react";
import { Book, openPdf, pageParts, type Part } from "./bookStore";
import StudyPanel from "./StudyPanel";
import { useSaved } from "./saved";
import type { Reply } from "./Sentences";
import type { strings, Lang } from "./i18n";

type Pdf = Awaited<ReturnType<typeof openPdf>>;
const MAX_PAGES = 40;

// a PDF attached in the chat: choose pages, then the usual study options for just those pages
export default function ChatBook({ book, session, t, onReply, onAsk }: { book: Book; session: string; t: (typeof strings)[Lang]; onReply: (r: Reply | null) => void; onAsk: (text: string) => void }) {
  const [pdf, setPdf] = useState<Pdf>();
  const [range, setRange] = useSaved("range", { from: 0, to: 0 }); // 0 until the student or the PDF sets it
  const [read, setRead] = useState<{ key: string; parts: Part[] }>();
  const [part, setPart] = useSaved("bookPart", 0);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    let opened: Pdf | undefined;
    openPdf(book.file).then((p) => {
      if (!live) return void p.close();
      opened = p;
      setPdf(p); setRange((r) => (r.from ? r : { from: 1, to: p.pages <= MAX_PAGES ? p.pages : 5 }));
    }, () => live && setError(t.bookFail));
    return () => { live = false; opened?.close(); };
  }, [book.id]);

  const key = `${range.from}-${range.to}`;
  const valid = !!pdf && range.from >= 1 && range.to <= pdf.pages && range.to >= range.from && range.to - range.from < MAX_PAGES;
  useEffect(() => {
    if (!valid) return;
    let live = true;
    // a short wait, so half-typed page numbers are not read
    const id = setTimeout(() => Promise.all(Array.from({ length: range.to - range.from + 1 }, (_, i) => pdf!.text(range.from + i, range.from + i))).then(
      (texts) => { if (live) { const parts = pageParts(texts, range.from); setRead({ key, parts }); setPart((n) => (n < parts.length ? n : 0)); setError(""); } },
      () => live && setError(t.bookFail)), 500);
    return () => { live = false; clearTimeout(id); };
  }, [pdf, key]);

  const found = valid && read?.key === key ? read.parts : undefined;
  const long = !!pdf && pdf.pages > MAX_PAGES;
  const tooMuch = long && !!found && found.length > 1;
  const parts = tooMuch ? undefined : found;
  // with several parts, the page boxes follow the selected one
  const shown = parts && parts.length > 1 ? parts[part] ?? range : range;
  return (
    <>
      <div className="me">{book.name}</div>
      <div className="bot">
        {pdf && <>
          <div className="chips">{pdf.chapters.map((c, i) => <button key={i} aria-pressed={range.from === c.from && range.to === c.to} onClick={() => setRange({ from: c.from, to: c.to })}>{c.title}</button>)}</div>
          <div className="chips pagepick">
            {(["from", "to"] as const).map((k) => <label key={k}>{k === "from" ? t.fromPage : t.toPage} <input type="number" min={1} max={pdf.pages} value={shown[k] || ""} onChange={(e) => setRange({ from: shown.from, to: shown.to, [k]: Number(e.target.value) })} /></label>)}
            <span className="hint">/ {pdf.pages}</span>
          </div>
          {!valid && <p className="error">{t.badRange}</p>}
        </>}
        {!error && (!pdf || (valid && !found)) && <p className="thinking" role="status"><i aria-hidden="true" />{t.readingFile}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {tooMuch && <p className="error">{t.fewerPages}</p>}
        {parts && !parts.length && <p className="error">{t.scanned}</p>}
        {parts && parts.length > 1 && <div className="chips">{parts.map((_, i) => <button key={i} aria-pressed={part === i} onClick={() => setPart(i)}>{t.part} {i + 1}</button>)}</div>}
      </div>
      {parts?.[part] && <StudyPanel key={`${key}-${part}`} text={parts[part].text} session={session} t={t} onReply={onReply} onAsk={onAsk} />}
    </>
  );
}
