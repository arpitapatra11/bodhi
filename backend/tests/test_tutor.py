from app.glossary import missing_terms
from app.tutor import explain_sentence, express
from tests.conftest import FakeLLM


def test_terms_match_whole_words():
    assert missing_terms("a voidable contract", ["void"]) == ["void"]
    assert missing_terms("Non living Factors", ["non-living factor"]) == []


def test_dropped_term_retries_then_marks_unsure():
    bad = {"text": "cheez chalti hai", "terms": ["inertia"]}
    llm = FakeLLM([bad, bad])
    assert explain_sentence(llm, "p", "Inertia is real.", "meaning", "hinglish", []).unsure and len(llm.calls) == 2


def test_rewrite_never_sees_the_textbook():
    llm = FakeLLM([{"status": "ok"}, {"rewrite": "R."}])
    assert express(llm, "SECRET passage", "SECRET sentence.", "it keeps moving", "en").rewrite == "R."
    assert "SECRET" not in llm.calls[1].user


def test_no_attempt_and_wrong_idea_get_no_rewrite():
    assert express(FakeLLM([]), "p", "Inertia is real.", "I don't know", "en").status == "needs_more"
    assert express(FakeLLM([{"status": "needs_correction", "rewrite": "x"}]), "p", "s", "wrong", "en").rewrite == ""


def test_tutor_endpoint(client_with_fake):
    client = client_with_fake([{"text": "Simple.", "source": "additional"}])
    body = {"session_id": "s", "passage": "p", "sentence": "s.", "action": "ask"}
    assert client.post("/api/tutor", json=body).status_code == 422
    assert client.post("/api/tutor", json=body | {"input": "why?"}).json()["source"] == "additional"


def test_only_terms_the_student_wrote_are_credited():
    llm = FakeLLM([{"status": "needs_correction", "kept_ideas": ["moves"], "key_terms_used": ["inertia", "force"]}])
    assert express(llm, "p", "s", "inertia keeps it moving", "en").key_terms_used == ["inertia"]
