from statistics import median

from app.diagnosis import language_share
from app.events import Event


def _number(value) -> float:
    return value if isinstance(value, (int, float)) else 0


def compute_metrics(events: list[Event]) -> dict:
    def of(kind):
        return [e.payload for e in events if e.type == kind]

    verdicts = [p.get("verdict") for p in of("verdict")]
    verdicts = [v for v in verdicts if v in ("understood", "language_gap", "concept_gap")]
    durations: dict[str, list] = {}
    for p in of("answer"):
        if p.get("stage") in ("en", "hi", "retry") and _number(p.get("duration_ms")) > 0:
            durations.setdefault(p["stage"], []).append(p["duration_ms"])
    usage = of("llm_usage")
    return {
        "wrong_english": sum(v != "understood" for v in verdicts),
        "language_gap": verdicts.count("language_gap"),
        "concept_gap": verdicts.count("concept_gap"),
        "language_share": language_share(verdicts),
        "disputes": len(of("dispute")),
        "hindi_reports": len(of("report_hindi")),
        "unclear_reports": len(of("report_unclear")),
        "input_tokens": sum(_number(p.get("input_tokens")) for p in usage),
        "output_tokens": sum(_number(p.get("output_tokens")) for p in usage),
        "median_duration_ms": {stage: median(v) for stage, v in durations.items()},
    }
