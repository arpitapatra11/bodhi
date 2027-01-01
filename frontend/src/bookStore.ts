// Textbooks stay in this browser (IndexedDB); only the chosen pages' text is sent.
import { reflow } from "./text";

export type Book = { id: string; name: string; file: Blob; notes: Record<string, string[]> };

function run<T>(mode: IDBTransactionMode, go: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((done, fail) => {
    const open = indexedDB.open("bodhi", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("books", { keyPath: "id" });
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("books", mode);
      const req = go(tx.objectStore("books"));
      tx.oncomplete = () => { open.result.close(); done(req.result); };
      tx.onabort = () => { open.result.close(); fail(tx.error); };
    };
  });
}
export const listBooks = () => run<Book[]>("readonly", (s) => s.getAll());
export const saveBook = (b: Book) => run("readwrite", (s) => s.put(b));
export const removeBook = (id: string) => run("readwrite", (s) => s.delete(id));
export const clearBooks = async () => { if ("indexedDB" in window) await run("readwrite", (s) => s.clear()); };

// pieces no longer than the server accepts, cut at a sentence or word where possible
export function chunk(text: string, max = 11800): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const head = rest.slice(0, max);
    let cut = Math.max(head.lastIndexOf(". "), head.lastIndexOf("। "), head.lastIndexOf("\n")) + 1;
    if (cut < max / 2) cut = head.lastIndexOf(" ");
    if (cut <= 0) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  return rest ? [...out, rest] : out;
}

export async function openPdf(file: Blob) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const chapters: { title: string; from: number; to: number }[] = [];
  for (const item of (await doc.getOutline()) ?? []) {
    try {
      const dest = typeof item.dest === "string" ? await doc.getDestination(item.dest) : item.dest;
      if (dest) chapters.push({ title: item.title, from: (await doc.getPageIndex(dest[0])) + 1, to: doc.numPages });
    } catch { /* a broken bookmark is just left out */ }
  }
  chapters.forEach((c, i) => { if (chapters[i + 1]) c.to = Math.max(c.from, chapters[i + 1].from - 1); });
  const text = async (from: number, to: number) => {
    let all = "";
    for (let n = from; n <= to; n++) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      all += items.map((x) => ("str" in x ? x.str + (x.hasEOL ? "\n" : "") : "")).join("") + "\n\n";
    }
    return reflow(all).trim();
  };
  return { pages: doc.numPages, chapters, text, close: () => doc.loadingTask.destroy() };
}

export type Part = { from: number; to: number; text: string };

export function pageParts(pages: string[], first: number, max = 11800): Part[] {
  const out: Part[] = [];
  pages.forEach((page, i) => {
    const n = first + i;
    for (const text of chunk(page, max)) {
      const last = out[out.length - 1];
      if (last && last.text.length + text.length + 2 <= max) { last.text += "\n\n" + text; last.to = n; }
      else out.push({ from: n, to: n, text });
    }
  });
  return out;
}
