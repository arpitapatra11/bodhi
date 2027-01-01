"""Sentence-by-sentence help: explain, word meaning, doubts, and exam writing."""
import re
from typing import Literal

from pydantic import BaseModel, Field, StrictBool, ValidationError

from app.glossary import GlossaryEntry, approved, missing_terms
from app.llm import LLMClient, LLMOutputError
from app.pairs import DEVANAGARI
from app.prompts import DATA_RULE, TONE, _json, _terms

Style = Literal["hinglish", "en", "hi"]
STYLES = {"hinglish": "Hinglish in Roman script, never Devanagari", "en": "simple English",
          "hi": "simple Hindi in Devanagari"}
MODES = {"meaning": "Explain what the sentence means.",
         "example": "Give one real-world example that shows the idea in the sentence.",
         "why": "Explain why what the sentence says happens."}
NO_ATTEMPT = {"", "idk", "i dont know", "dont know", "pata nahi", "nahi pata"}
STARTERS = {"hinglish": "Aise shuru karo:", "en": "Start like this:", "hi": "ऐसे शुरू करें:"}


class Help(BaseModel):
    text: str = Field(min_length=1)
    tip: str = ""
    terms: list[str] = []
    unsure: StrictBool = False


class Word(BaseModel):
    meaning_here: str = Field(min_length=1)
    everyday_meaning: str = ""
    confused_with: str = ""
    exam_use: str = ""
    formal_hi: str | None = None


class Answer(BaseModel):
    text: str = Field(min_length=1)
    source: Literal["passage", "additional"]
    unsure: StrictBool = False


class Reply(BaseModel):
    text: str = Field(min_length=1)


class Feedback(BaseModel):
    status: Literal["needs_more", "needs_correction", "ok"]
    starter: str = ""
    kept_ideas: list[str] = []
    key_terms_used: list[str] = []
    missing_points: list[str] = []
    incorrect_points: list[str] = []
    rewrite: str = ""


class _Rewrite(BaseModel):
    rewrite: str = Field(min_length=1)


def _call(llm: LLMClient, model: type[BaseModel], system: str, user: str):
    try:
        return model.model_validate(llm.generate_json(system + DATA_RULE, user).data)
    except ValidationError as e:
        raise LLMOutputError("bad tutor output") from e


def _say(style: Style) -> str:
    return (f" Write in {STYLES[style]}. Keep English technical terms in English. "
            "At most 80 words." + TONE)


def explain_sentence(llm: LLMClient, passage: str, sentence: str, mode: str, style: Style,
                     glossary: list[GlossaryEntry]) -> Help:
    system = (MODES[mode] + _say(style) + " Keys: text, tip (one common mix-up, or empty), "
              "terms (technical terms copied from the sentence), unsure. The tip is a statement, not a question.")
    user = _json(passage=passage, sentence=sentence, glossary=_terms(glossary))
    for _ in range(2):
        out = _call(llm, Help, system, user)
        out.terms = [t for t in out.terms if t.strip() and not missing_terms(sentence, [t])]
        wrong_script = style != "en" and bool(DEVANAGARI.search(out.text)) != (style == "hi")
        if not wrong_script and not missing_terms(out.text, out.terms):
            return out
    out.unsure = True
    return out


def explain_word(llm: LLMClient, sentence: str, term: str, style: Style,
                 glossary: list[GlossaryEntry]) -> Word:
    system = ("Explain the term as it is used in this sentence." + _say(style) +
              " exam_use is one English sentence using the term. "
              "Keys: meaning_here, everyday_meaning, confused_with, exam_use.")
    out = _call(llm, Word, system, _json(sentence=sentence, term=term))
    # formal Hindi only ever comes from the teacher
    out.formal_hi = next((e.formal_hi for e in approved(glossary) if e.term_en.lower() == term.lower()), None)
    return out


def answer_doubt(llm: LLMClient, passage: str, sentence: str, question: str, style: Style,
                 history: list[str]) -> Answer:
    system = ("Answer the student's doubt. Address the exact confusion; if it was asked before in earlier, "
              "explain it a different way." + _say(style) + ' source is "passage" if the passage supports the '
              'answer, otherwise "additional". unsure means you doubt the answer. Keys: text, source, unsure.')
    return _call(llm, Answer, system, _json(passage=passage, sentence=sentence, question=question,
                                            earlier=history[-6:]))


def express(llm: LLMClient, passage: str, sentence: str, attempt: str, style: Style) -> Feedback:
    if re.sub(r"[^a-z ]", "", attempt.lower()).strip() in NO_ATTEMPT and not DEVANAGARI.search(attempt):
        words = " ".join(sentence.split()[:3])
        return Feedback(status="needs_more", starter=f"{STARTERS[style]} {words}…")
    system = ("Check the student's attempt to state the idea of the sentence. It may be Hindi, Hinglish or "
              "English, and short answers or formulas can be right." + _say(style) +
              ' status: "needs_more" if there is no idea yet, "needs_correction" if something is wrong, else "ok". '
              "Never praise a wrong idea; name the exact error plainly. Judge the idea before the grammar. "
              "Keys: status, starter (only for needs_more), kept_ideas (what the student got right), "
              "key_terms_used (technical terms in the attempt), missing_points, incorrect_points.")
    out = _call(llm, Feedback, system, _json(passage=passage, sentence=sentence, attempt=attempt))
    out.rewrite = ""
    out.key_terms_used = [t for t in out.key_terms_used if t.strip() and not missing_terms(attempt, [t])]
    if out.status == "ok":
        # this call never sees the textbook, so it cannot add facts from it
        out.rewrite = _call(llm, _Rewrite,
                            "Rewrite the attempt in formal exam English. Add no idea, fact or example that is "
                            "not already in it. Keys: rewrite.", _json(attempt=attempt)).rewrite
    return out


def chat(llm: LLMClient, question: str, style: Style, history: list[str]) -> Reply:
    # open learning: no passage, and the question itself is the request, so DATA_RULE does not apply
    system = (f"You are a friendly tutor for a college student. Answer the question clearly and accurately, with "
              f"one example where it helps. Write in {STYLES[style]}. Keep English technical terms in English. "
              "Plain text without markdown, at most 250 words. earlier is the conversation so far. "
              "Reply with one JSON object with the key text." + TONE)
    try:
        return Reply.model_validate(llm.generate_json(system, _json(question=question, earlier=history)).data)
    except ValidationError as e:
        raise LLMOutputError("bad chat output") from e
