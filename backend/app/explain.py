from pydantic import BaseModel, StrictBool, ValidationError

from app.diagnosis import Verdict
from app.glossary import GlossaryEntry, approved, missing_terms
from app.llm import LLMClient, LLMOutputError
from app.models import QuestionPair, Text
from app.pairs import validate_pair
from app.prompts import explain_prompt, verify_prompt


class TermEntry(BaseModel):
    term_en: Text
    everyday_hi: Text
    formal_hi: str = ""  # only ever the teacher's


class Explanation(BaseModel):
    text_hinglish: str
    term_ladder: list[TermEntry]
    source_line: str
    needs_review: bool


class VerifyResult(BaseModel):
    ok: StrictBool
    issues: list[str] = []


class _Draft(BaseModel):
    text_hinglish: Text
    term_ladder: list[TermEntry] = []
    unsure: bool = False


def verify_hindi(llm: LLMClient, source_en: str, hindi: str) -> VerifyResult:
    try:
        return VerifyResult.model_validate(llm.generate_json(*verify_prompt(source_en, hindi)).data)
    except (LLMOutputError, ValidationError):
        return VerifyResult(ok=False, issues=["could not verify"])


def build_explanation(llm: LLMClient, passage: str, pair: QuestionPair, verdict: Verdict,
                      glossary: list[GlossaryEntry]) -> Explanation:
    system, user = explain_prompt(passage, pair, verdict, glossary)
    wanted = {t.lower() for t in pair.key_terms_en}
    teacher = {e.term_en.lower(): e for e in approved(glossary)}
    result = None
    for _ in range(2):
        try:
            draft = _Draft.model_validate(llm.generate_json(system, user).data)
        except (LLMOutputError, ValidationError):
            continue
        ladder = []
        if verdict == "language_gap":
            for t in draft.term_ladder:
                if t.term_en.lower() not in wanted:
                    continue
                if e := teacher.get(t.term_en.lower()):  # teacher's Hindi wins over the model's
                    t = TermEntry(term_en=t.term_en, everyday_hi=e.everyday_hi, formal_hi=e.formal_hi)
                else:
                    t.formal_hi = ""
                ladder.append(t)
        hindi = "\n".join([draft.text_hinglish, *(f"{t.term_en}: {t.everyday_hi} {t.formal_hi}".strip() for t in ladder)])
        ok = (
            verify_hindi(llm, passage, hindi).ok
            and not draft.unsure
            and not missing_terms(draft.text_hinglish, pair.key_terms_en)
            and (bool(ladder) or verdict != "language_gap")
            # the pair comes back from the browser, so check its source line again
            and not validate_pair(pair, passage)
        )
        result = Explanation(text_hinglish=draft.text_hinglish, term_ladder=ladder,
                             source_line=pair.source_line, needs_review=not ok)
        if ok:
            break
    if result is None:
        raise LLMOutputError("no usable explanation")
    return result
