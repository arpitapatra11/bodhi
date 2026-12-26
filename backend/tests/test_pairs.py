import pytest

from app.llm import LLMOutputError
from app.models import QuestionPair
from app.pairs import PassageTooLongError, generate_pair, validate_pair
from conftest import PAIR, PASSAGE, FakeLLM

BAD = {**PAIR, "question_hi": "What is inertia?"}


@pytest.mark.parametrize("change", [
    {"question_hi": "What is inertia?"},
    {"question_en": "inertia क्या है?"},
    {"question_en": "क", "question_hi": "क"},
    {"source_line": "not in passage"},
    {"key_terms_en": []},
])
def test_validate_rejects(change):
    assert validate_pair(QuestionPair(**{**PAIR, **change}), PASSAGE)


def test_validate_accepts_good_pair_across_line_breaks():
    assert validate_pair(QuestionPair(**PAIR), PASSAGE.replace("moving ", "moving\n")) == []


def test_long_passage_makes_no_model_call():
    llm = FakeLLM([])
    with pytest.raises(PassageTooLongError):
        generate_pair(llm, "x" * 4001, [])
    assert llm.calls == []


def test_retries_once_on_invalid_pair():
    llm = FakeLLM([BAD, PAIR])
    assert generate_pair(llm, PASSAGE, []).question_hi and len(llm.calls) == 2


@pytest.mark.parametrize("bad", [BAD, {**PAIR, "answer_key": " "}, {}])
def test_raises_after_second_invalid(bad):
    with pytest.raises(LLMOutputError):
        generate_pair(FakeLLM([bad, bad]), PASSAGE, [])


def test_endpoint_statuses_and_usage_event(client_with_fake, store):
    c = client_with_fake([PAIR, BAD, BAD])
    body = {"session_id": "s", "passage": PASSAGE}
    assert c.post("/api/pair", json=body).status_code == 200
    assert c.post("/api/pair", json=body).status_code == 502
    assert c.post("/api/pair", json={**body, "passage": "x" * 4001}).status_code == 413
    assert [e.type for e in store.list()] == ["llm_usage", "llm_usage"]
