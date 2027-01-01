import { useEffect, useState } from "react";
import { Book, listBooks } from "./bookStore";
import type { strings, Lang } from "./i18n";

export default function PickBook({ t, onPick, onClose }: { t: (typeof strings)[Lang]; onPick: (b: Book) => void; onClose: () => void }) {
  const [books, setBooks] = useState<Book[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => { listBooks().then(setBooks, () => setFailed(true)); }, []);
  return (
    <dialog className="sheet" aria-label={t.library} ref={(d) => { if (d && !d.open) d.showModal?.(); }} onClose={onClose}>
      <div className="modal-head"><h2>{t.lib}</h2><button onClick={onClose}>{t.close}</button></div>
      {failed && <p className="error" role="alert">{t.noStore}</p>}
      {books && !books.length && <p className="hint">{t.emptyLib}</p>}
      {books?.map((b) => <button key={b.id} className="pickbook" onClick={() => onPick(b)}>{b.name}</button>)}
    </dialog>
  );
}
