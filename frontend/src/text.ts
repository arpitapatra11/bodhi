import type React from "react";
// PDF copies break every line; rejoin lines, keep blank lines as paragraph breaks
export const reflow = (s: string) =>
  s.replace(/\r/g, "")
    .replace(/\b(non|self|well|semi|anti|quasi)[\u2010-]\n/gi, "$1-") // real hyphens, not line-break ones
    .replace(/[\u00ad\u2010-]\n(?=[a-z])/g, "")
    .replace(/([^\n])\n(?!\n|\s*(?:\d+[.)]|[•*-])\s)/g, "$1 ") // list items keep their own lines
    .replace(/ {2,}/g, " ");

// shortcut: a short abbreviation list; the student can join any split it gets wrong
const ABBREVIATION = /\b(e\.g|i\.e|et al|Fig|Eq|No|vs|Dr)\.\s*$|^\s*\d+\.\s*$/i;
export function sentences(passage: string): string[] {
  const seg = new Intl.Segmenter("en", { granularity: "sentence" });
  const out: string[] = [];
  for (const line of passage.split("\n")) {
    let carry = "";
    for (const { segment } of seg.segment(line)) {
      carry += segment;
      if (!ABBREVIATION.test(carry)) { out.push(carry.trim()); carry = ""; }
    }
    out.push(carry.trim());
  }
  return out.filter(Boolean);
}

// chat title from the question's key terms, so no extra model call
export const chatTitle = (terms: string[]) =>
  terms.slice(0, 2).map((t) => t[0].toUpperCase() + t.slice(1)).join(" & ");

export const stats = (s: string) => {
  const words = s.split(/\s+/).filter(Boolean).length;
  const sentences = s.split(/[.!?।]+(?:\s|$)/).filter((x) => x.trim());
  return { words, sentences, minutes: Math.max(1, Math.ceil(words / 150)) };
};

// pasting from a PDF keeps its hard line breaks, which leaves a ragged gap on the right
export function pasteReflowed(e: React.ClipboardEvent<HTMLTextAreaElement>, set: (s: string) => void) {
  e.preventDefault();
  const el = e.currentTarget;
  set(el.value.slice(0, el.selectionStart) + reflow(e.clipboardData.getData("text")) + el.value.slice(el.selectionEnd));
}

// a typed question or topic is answered directly; anything else is a passage to study
export function isQuestion(s: string): boolean {
  const q = s.trim();
  if (q.length < 3 || q.length > 300 || q.includes("\n")) return false;
  return /[?？]$/.test(q)
    || /^(explain|what|why|how|define|describe|tell me|can you|could you|please|teach|help|kya|kyu|kyon|kaise|क्या|क्यों|कैसे)(\s|$)/i.test(q)
    || /(samjhao|kya (hai|hota)|समझाओ|समझाइए|क्या है)/i.test(q)
    || (!/[.!।]$/.test(q) && q.split(/\s+/).length <= 8);
}
