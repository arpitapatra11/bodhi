from typing import Literal

from pydantic import BaseModel, StrictBool, ValidationError

from app.llm import LLMClient, LLMOutputError
from app.models import QuestionPair
from app.prompts import grade_prompt


class GradeResult(BaseModel):
    correct: StrictBool  # the string "false" must not pass as an answer
    note_hi: str


class EmptyAnswerError(Exception):
    pass


def grade_answer(llm: LLMClient, pair: QuestionPair, language: Literal["en", "hi"], answer: str) -> GradeResult:
    if not answer.strip():
        raise EmptyAnswerError()
    data = llm.generate_json(*grade_prompt(pair, language, answer)).data
    try:
        return GradeResult.model_validate(data)
    except ValidationError as e:
        raise LLMOutputError("bad grade") from e
