import { useState } from "react";

interface Props { onDispute(): void; onReportHindi(): void; onReportUnclear(): void }

export default function ReportButtons({ onDispute, onReportHindi, onReportUnclear }: Props) {
  const [sent, setSent] = useState<string[]>([]);
  const items: [string, () => void][] = [
    ["That is not what happened", onDispute], ["This Hindi looks wrong", onReportHindi], ["This question was unclear", onReportUnclear],
  ];
  return (
    <section aria-label="Tell us if something is off" className="reports">
      {items.map(([label, send]) => (
        <button key={label} disabled={sent.includes(label)} onClick={() => { setSent([...sent, label]); send(); }}>{label}</button>
      ))}
      <p role="status" className="hint">{sent.length > 0 && "Noted. Thank you for telling us."}</p>
    </section>
  );
}
