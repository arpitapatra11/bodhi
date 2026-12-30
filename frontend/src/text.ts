// PDF copies break every line; rejoin lines, keep blank lines as paragraph breaks
export const reflow = (s: string) =>
  s.replace(/\r/g, "").replace(/[\u00ad\u2010-]\n(?=[a-z])/g, "").replace(/([^\n])\n(?!\n)/g, "$1 ").replace(/ {2,}/g, " ");

// chat title from the question's key terms, so no extra model call
export const chatTitle = (terms: string[]) =>
  terms.slice(0, 2).map((t) => t[0].toUpperCase() + t.slice(1)).join(" & ");

export const stats = (s: string) => {
  const words = s.split(/\s+/).filter(Boolean).length;
  const sentences = s.split(/[.!?।]+(?:\s|$)/).filter((x) => x.trim());
  return { words, sentences, minutes: Math.max(1, Math.ceil(words / 150)) };
};
