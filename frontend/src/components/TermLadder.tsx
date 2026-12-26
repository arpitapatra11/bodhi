import type { TermEntry } from "../types";

export default function TermLadder({ terms }: { terms: TermEntry[] }) {
  return (
    <ul className="terms">
      {terms.map((t) => (
        <li key={t.term_en}>
          <dl>
            <dt>English</dt><dd className="term">{t.term_en}</dd>
            <dt>Everyday Hindi</dt><dd lang="hi">{t.everyday_hi}</dd>
            <dt>Formal Hindi</dt><dd lang="hi">{t.formal_hi}</dd>
          </dl>
        </li>
      ))}
    </ul>
  );
}
