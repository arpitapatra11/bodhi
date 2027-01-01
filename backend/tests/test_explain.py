from app.explain import build_explanation
from app.glossary import GlossaryEntry
from app.models import QuestionPair
from conftest import PAIR, PASSAGE, FakeLLM

P = QuestionPair(**PAIR)
TERM = {"term_en": "inertia", "everyday_hi": "model wala", "formal_hi": "model formal"}
OK = {"text_hinglish": "inertia matlab body apni haalat badalna nahi chahti", "term_ladder": [TERM]}
VERIFY_OK, VERIFY_BAD = {"ok": True}, {"ok": False, "issues": ["wrong"]}
GLOSSARY = [
    GlossaryEntry(term_en="inertia", everyday_hi="sustipan", formal_hi="जड़त्व", example_en="x", status="approved"),
    GlossaryEntry(term_en="mass", everyday_hi="draftword", formal_hi="x", example_en="x", status="draft"),
]


def test_ladder_uses_pair_terms_and_teacher_hindi():
    extra = {**OK, "term_ladder": [TERM, {**TERM, "term_en": "mass"}]}
    exp = build_explanation(FakeLLM([extra, VERIFY_OK]), PASSAGE, P, "language_gap", GLOSSARY)
    assert [(t.term_en, t.formal_hi) for t in exp.term_ladder] == [("inertia", "जड़त्व")]
    assert exp.source_line == P.source_line and not exp.needs_review


def test_prompt_includes_only_approved_entries():
    llm = FakeLLM([OK, VERIFY_OK])
    build_explanation(llm, PASSAGE, P, "language_gap", GLOSSARY)
    assert "sustipan" in llm.calls[0].user and "draftword" not in llm.calls[0].user


def test_failed_verification_twice_needs_review():
    llm = FakeLLM([OK, VERIFY_BAD, OK, VERIFY_BAD])
    assert build_explanation(llm, PASSAGE, P, "concept_gap", GLOSSARY).needs_review and len(llm.calls) == 4


def test_missing_english_term_needs_review():
    draft = {"text_hinglish": "body chalti rehti hai", "term_ladder": []}
    assert build_explanation(FakeLLM([draft, VERIFY_OK] * 2), PASSAGE, P, "concept_gap", GLOSSARY).needs_review


def test_understood_makes_no_model_call(client_with_fake, store):
    body = {"session_id": "s", "passage": PASSAGE, "pair": PAIR, "en_correct": True}
    r = client_with_fake([]).post("/api/explain", json=body)
    assert r.json() == {"verdict": "understood", "explanation": None} and store.list() == []


def test_unapproved_formal_hindi_is_never_shown():
    exp = build_explanation(FakeLLM([OK, VERIFY_OK]), PASSAGE, P, "language_gap", [])
    assert exp.term_ladder[0].formal_hi == ""
