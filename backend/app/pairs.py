import re

from pydantic import ValidationError

from app.glossary import GlossaryEntry
from app.llm import LLMClient, LLMOutputError
from app.models import MAX_PASSAGE_CHARS, QuestionPair
from app.prompts import pair_prompt

DEVANAGARI = re.compile("[\u0900-\u097f]")


class PassageTooLongError(Exception):
    pass


def validate_pair(pair: QuestionPair, passage: str) -> list[str]:
    errors = []
    if not DEVANAGARI.search(pair.question_hi):
        errors.append("Hindi question has no Devanagari")
    if DEVANAGARI.search(pair.question_en):
        errors.append("English question contains Devanagari")
    if pair.question_en == pair.question_hi:
        errors.append("questions are identical")
    if not pair.key_terms_en:
        errors.append("no key terms")
    # pasted text often has odd line breaks, so compare with whitespace collapsed
    if " ".join(pair.source_line.split()) not in " ".join(passage.split()):
        errors.append("source line is not in the passage")
    return errors


def generate_pair(llm: LLMClient, passage: str, glossary: list[GlossaryEntry]) -> QuestionPair:
    if len(passage) > MAX_PASSAGE_CHARS:
        raise PassageTooLongError()
    system, user = pair_prompt(passage, glossary)
    for _ in range(2):
        try:
            pair = QuestionPair.model_validate(llm.generate_json(system, user).data)
        except (LLMOutputError, ValidationError):
            continue
        if not validate_pair(pair, passage):
            return pair
    raise LLMOutputError("no valid question pair")
