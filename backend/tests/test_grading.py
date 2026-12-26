import pytest

from app.grading import EmptyAnswerError, grade_answer
from app.llm import LLMOutputError
from app.models import QuestionPair
from app.prompts import JUDGE_IDEA_INSTRUCTION
from conftest import PAIR, FakeLLM

P = QuestionPair(**PAIR)


def test_empty_answer_makes_no_model_call():
    llm = FakeLLM([])
    with pytest.raises(EmptyAnswerError):
        grade_answer(llm, P, "en", "   ")
    assert llm.calls == []


def test_prompt_has_answer_key_and_idea_instruction():
    llm = FakeLLM([{"correct": True, "note_hi": "ठीक है"}])
    assert grade_answer(llm, P, "hi", "उत्तर").correct is True
    assert P.answer_key in llm.calls[0].user and JUDGE_IDEA_INSTRUCTION in llm.calls[0].system


def test_string_false_is_rejected():
    with pytest.raises(LLMOutputError):
        grade_answer(FakeLLM([{"correct": "false", "note_hi": "x"}]), P, "en", "a")


def test_endpoint_returns_422_for_empty_answer(client_with_fake):
    r = client_with_fake([]).post("/api/grade", json={"session_id": "s", "pair": PAIR, "language": "en", "answer": " "})
    assert r.status_code == 422
