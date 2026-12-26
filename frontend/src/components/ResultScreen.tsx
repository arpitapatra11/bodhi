import { verdictCopy } from "../copy";
import type { Explanation, Verdict } from "../types";
import ReportButtons from "./ReportButtons";
import TermLadder from "./TermLadder";

interface Props {
  verdict: Verdict; explanation: Explanation | null;
  onDispute(): void; onReportHindi(): void; onReportUnclear(): void; onRestart(): void; onRetry?(): void;
}

export default function ResultScreen({ verdict, explanation, onRestart, onRetry, ...reports }: Props) {
  const c = verdictCopy[verdict];
  return (
    <>
      <div className={"verdict " + verdict}>
        <h1>{c.titleEn}</h1><p>{c.bodyEn}</p>
        <p lang="hi"><strong>{c.titleHi}</strong><br />{c.bodyHi}</p>
      </div>
      {explanation && (
        <>
          {explanation.needs_review && <p className="unsure" role="note">I’m not sure this explanation is fully right. Please check it against your textbook.</p>}
          <p className="explanation">{explanation.text_hinglish}</p>
          {explanation.term_ladder.length > 0 && <TermLadder terms={explanation.term_ladder} />}
          <figure><figcaption>From your passage</figcaption><blockquote>{explanation.source_line}</blockquote></figure>
        </>
      )}
      {onRetry && <button className="primary" onClick={onRetry}>Ask me again</button>}
      <button className={onRetry ? "" : "primary"} onClick={onRestart}>Try another passage</button>
      <ReportButtons {...reports} />
    </>
  );
}
