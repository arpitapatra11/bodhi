from typing import Literal

Verdict = Literal["understood", "language_gap", "concept_gap"]


def classify(en_correct: bool, hi_correct: bool | None) -> Verdict:
    if en_correct:
        return "understood"
    if hi_correct is None:
        raise ValueError("a wrong English answer needs a Hindi attempt")
    return "language_gap" if hi_correct else "concept_gap"


def language_share(verdicts: list[Verdict]) -> float | None:
    wrong = [v for v in verdicts if v != "understood"]
    return wrong.count("language_gap") / len(wrong) if wrong else None
