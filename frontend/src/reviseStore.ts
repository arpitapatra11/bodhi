// words the student tapped, kept on this device only
export type Word = { term: string; meaning: string; done: boolean };
const KEY = "bodhi.revise";

export function loadWords(): Word[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}
export function saveWords(list: Word[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(list)); window.dispatchEvent(new Event("bodhi:words")); } catch { /* storage blocked: list lasts for this visit */ }
}
export function addWord(term: string, meaning: string): void {
  saveWords([{ term, meaning, done: false }, ...loadWords().filter((w) => w.term.toLowerCase() !== term.toLowerCase())]);
}
export function clearWords(): void {
  try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
}
