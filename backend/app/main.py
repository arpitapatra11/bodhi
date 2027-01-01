import csv
import io
import json
import base64
import logging
import secrets
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from app.images import find_images
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from google.genai import errors
from pydantic import BaseModel, Field, ValidationError

from app.config import Settings
from app.diagnosis import Verdict, classify
from app.events import ACTION_FIELDS, ACTIONS, Event, EventStore, hash_id, MemoryEventStore, SessionId, SupabaseEventStore, strip_unconsented
from app.explain import Explanation, build_explanation
from app.glossary import load_glossary
from app.extract import MAX_FILE_BYTES, MODEL_TYPES, PROMPT, docx_text
from app.grading import EmptyAnswerError, GradeResult, grade_answer
from app.llm import GeminiClient, LLMClient, LLMOutputError, LLMResult, TransientLLMError
from app.metrics import compute_metrics
from app.models import MAX_PASSAGE_CHARS, MAX_STUDY_CHARS, QuestionPair
from app.prompts import study_prompt
from app.pairs import PassageTooLongError, generate_pair
from app.tutor import Answer, Feedback, Help, Style, Word, answer_doubt, explain_sentence, explain_word, express, Reply, chat

log = logging.getLogger("bodhi")
settings = Settings.from_env()
GLOSSARY = load_glossary(str(Path(__file__).parent.parent / "data" / "glossary.json"))

app = FastAPI(title="Bodhi")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.allowed_origin],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "X-Admin-Token"],
)


@lru_cache
def get_llm() -> LLMClient:
    if not (settings.gemini_api_key and settings.gemini_model):
        raise HTTPException(503, "The model is not configured.")
    return GeminiClient(settings.gemini_api_key, settings.gemini_model)


@lru_cache
def get_event_store() -> EventStore:
    if settings.supabase_url and settings.supabase_key:
        return SupabaseEventStore(settings.supabase_url, settings.supabase_key)
    log.warning("Supabase is not configured: events are kept in memory and lost on restart")
    return MemoryEventStore()


def _fail(status: int, message: str):
    def handler(request, exc):
        log.error("%s: %s", type(exc).__name__, exc)
        return JSONResponse({"detail": message}, status_code=status)
    return handler


RETRY = "Something went wrong on our side. Please try again."
for exc in (LLMOutputError, TransientLLMError, errors.APIError):
    app.add_exception_handler(exc, _fail(502, RETRY))
app.add_exception_handler(PassageTooLongError,
                          _fail(413, f"Please paste at most {MAX_PASSAGE_CHARS} characters."))
app.add_exception_handler(EmptyAnswerError, _fail(422, "Please write an answer first."))


class Metered:
    """Counts tokens across the model calls made by one request."""

    def __init__(self, llm: LLMClient):
        self.llm, self.calls, self.input_tokens, self.output_tokens = llm, 0, 0, 0

    def generate_json(self, system: str, user: str, *file) -> LLMResult:
        r = self.llm.generate_json(system, user, *file)
        self.calls += 1
        self.input_tokens += r.input_tokens
        self.output_tokens += r.output_tokens
        return r


def _metered(endpoint: str, session_id: str, llm: LLMClient, store: EventStore, fn):
    meter = Metered(llm)
    try:
        return fn(meter)
    finally:
        if meter.calls:
            try:
                store.add(Event(session_id=hash_id(session_id), type="llm_usage", payload={
                    "endpoint": endpoint,
                    "input_tokens": meter.input_tokens,
                    "output_tokens": meter.output_tokens,
                }))
            except Exception:  # cost logging must never break a student's request
                log.exception("could not record llm usage")


class PairRequest(BaseModel):
    session_id: SessionId
    passage: str


class GradeRequest(BaseModel):
    session_id: SessionId
    pair: QuestionPair
    language: Literal["en", "hi"]
    answer: str


class ExplainRequest(BaseModel):
    session_id: SessionId
    passage: str
    pair: QuestionPair
    en_correct: bool
    hi_correct: bool | None = None


class ExplainResponse(BaseModel):
    verdict: Verdict
    explanation: Explanation | None


class StudyRequest(BaseModel):
    session_id: SessionId
    text: str
    action: Literal["summarise", "notes", "explain", "quiz"]
    language: Literal["en", "hi", "hinglish"]
    length: Literal["tldr", "standard", "detailed"] = "standard"


class ExtractRequest(BaseModel):
    session_id: SessionId
    name: str
    data: str = Field(max_length=MAX_FILE_BYTES * 4 // 3 + 4)  # base64


class QuizQuestion(BaseModel):
    question: str
    options: list[str] = Field(min_length=2)
    answer: int = Field(ge=0)


class StudyResponse(BaseModel):
    text: str = ""
    questions: list[QuizQuestion] = []


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/pair")
def pair_endpoint(body: PairRequest, llm: LLMClient = Depends(get_llm),
                  store: EventStore = Depends(get_event_store)) -> QuestionPair:
    return _metered("pair", body.session_id, llm, store,
                    lambda m: generate_pair(m, body.passage, GLOSSARY))


@app.post("/api/grade")
def grade_endpoint(body: GradeRequest, llm: LLMClient = Depends(get_llm),
                   store: EventStore = Depends(get_event_store)) -> GradeResult:
    if len(body.answer) > MAX_PASSAGE_CHARS:
        raise HTTPException(413, "Please write a shorter answer.")
    return _metered("grade", body.session_id, llm, store,
                    lambda m: grade_answer(m, body.pair, body.language, body.answer))


@app.post("/api/explain")
def explain_endpoint(body: ExplainRequest, llm: LLMClient = Depends(get_llm),
                     store: EventStore = Depends(get_event_store)) -> ExplainResponse:
    if len(body.passage) > MAX_PASSAGE_CHARS:
        raise PassageTooLongError()
    try:
        verdict = classify(body.en_correct, body.hi_correct)
    except ValueError as e:
        raise HTTPException(422, str(e))
    if verdict == "understood":
        return ExplainResponse(verdict=verdict, explanation=None)
    explanation = _metered("explain", body.session_id, llm, store,
                           lambda m: build_explanation(m, body.passage, body.pair, verdict, GLOSSARY))
    return ExplainResponse(verdict=verdict, explanation=explanation)


@app.post("/api/study")
def study_endpoint(body: StudyRequest, llm: LLMClient = Depends(get_llm),
                   store: EventStore = Depends(get_event_store)) -> StudyResponse:
    if len(body.text) > MAX_STUDY_CHARS:
        raise PassageTooLongError()
    if not body.text.strip():
        raise HTTPException(422, "Please add some text first.")
    data = _metered("study", body.session_id, llm, store,
                    lambda m: m.generate_json(*study_prompt(body.text, body.action, body.language, body.length))).data
    try:
        out = StudyResponse.model_validate(data)
    except ValidationError as e:
        raise LLMOutputError("bad study output") from e
    ok = (out.questions and all(q.answer < len(q.options) for q in out.questions)
          if body.action == "quiz" else out.text.strip())
    if not ok:
        raise LLMOutputError("empty or invalid study output")
    return out

class ImageRequest(BaseModel):
    session_id: SessionId
    text: str = Field(min_length=1, max_length=MAX_PASSAGE_CHARS)


@app.post("/api/images")
def images_endpoint(body: ImageRequest, llm: LLMClient = Depends(get_llm),
                    store: EventStore = Depends(get_event_store)):
    return _metered("images", body.session_id, llm, store,
                    lambda m: find_images(m, body.text))


class TutorRequest(BaseModel):
    session_id: SessionId
    passage: str = Field(max_length=MAX_PASSAGE_CHARS)
    sentence: str = Field(min_length=1, max_length=MAX_PASSAGE_CHARS)
    style: Style = "hinglish"
    action: Literal["meaning", "example", "why", "word", "ask", "express"]
    input: str = Field("", max_length=1000)  # the term, doubt or attempt
    history: list[str] = Field([], max_length=6)


@app.post("/api/tutor")
def tutor_endpoint(body: TutorRequest, llm: LLMClient = Depends(get_llm),
                   store: EventStore = Depends(get_event_store)) -> Help | Word | Answer | Feedback:
    b = body
    if b.action in ("word", "ask") and not b.input.strip():
        raise HTTPException(422, "Please write something first.")
    run = {
        "word": lambda m: explain_word(m, b.sentence, b.input, b.style, GLOSSARY),
        "ask": lambda m: answer_doubt(m, b.passage, b.sentence, b.input, b.style, b.history),
        "express": lambda m: express(m, b.passage, b.sentence, b.input, b.style),
    }.get(b.action, lambda m: explain_sentence(m, b.passage, b.sentence, b.action, b.style, GLOSSARY))
    return _metered("tutor", b.session_id, llm, store, run)


class ChatRequest(BaseModel):
    session_id: SessionId
    question: str = Field(min_length=1, max_length=MAX_PASSAGE_CHARS)
    language: Style
    history: list[Annotated[str, Field(max_length=2000)]] = Field([], max_length=6)


@app.post("/api/chat")
def chat_endpoint(body: ChatRequest, llm: LLMClient = Depends(get_llm),
                  store: EventStore = Depends(get_event_store)) -> Reply:
    if not body.question.strip():
        raise HTTPException(422, "Please write something first.")
    return _metered("chat", body.session_id, llm, store,
                    lambda m: chat(m, body.question, body.language, body.history))


@app.post("/api/extract")
def extract_endpoint(body: ExtractRequest, llm: LLMClient = Depends(get_llm),
                     store: EventStore = Depends(get_event_store)) -> dict[str, str]:
    kind = body.name.rsplit(".", 1)[-1].lower()
    try:
        raw = base64.b64decode(body.data, validate=True)
        if kind == "txt":
            text = raw.decode("utf-8-sig")
        elif kind == "docx":
            text = docx_text(raw)
        elif kind in MODEL_TYPES:
            text = _metered("extract", body.session_id, llm, store, lambda m: m.generate_json(
                PROMPT, "Extract the text.", (raw, MODEL_TYPES[kind]))).data.get("text")
        else:
            raise HTTPException(415, "Unsupported file type.")
    except ValueError as e:
        raise HTTPException(422, "Could not read this file.") from e
    if not isinstance(text, str) or not text.strip():
        raise HTTPException(422, "No readable text found.")
    return {"text": text.strip()}


def require_admin(x_admin_token: str = Header("")):
    if not settings.admin_token or not secrets.compare_digest(
            x_admin_token.encode(), settings.admin_token.encode()):
        raise HTTPException(401, "Admin token required.")


@app.post("/api/events", status_code=204)
def add_event(event: Event, store: EventStore = Depends(get_event_store)):
    if event.type == "llm_usage" or len(json.dumps(event.payload)) > 10_000:
        raise HTTPException(422, "Event not accepted.")
    if event.type in ACTIONS and not all(
            k in ACTION_FIELDS and isinstance(v, str) and len(v) <= 60 for k, v in event.payload.items()):
        raise HTTPException(422, "Event not accepted.")
    event = event.model_copy(update={"session_id": hash_id(event.session_id)})
    store.add(strip_unconsented(event, store))
    return Response(status_code=204)


@app.get("/api/metrics", dependencies=[Depends(require_admin)])
def metrics(store: EventStore = Depends(get_event_store)):
    return compute_metrics(store.list())


def _cell(value: str) -> str:
    # stop spreadsheet apps from running student text as a formula
    return "'" + value if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


@app.get("/api/events.csv", dependencies=[Depends(require_admin)])
def events_csv(store: EventStore = Depends(get_event_store)):
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["session_id", "first_name", "type", "payload", "created_at"])
    for e in store.list():
        writer.writerow([_cell(e.session_id), _cell(e.first_name), e.type,
                         json.dumps(e.payload, ensure_ascii=False), e.created_at.isoformat()])
    return Response(out.getvalue(), media_type="text/csv; charset=utf-8")


@app.delete("/api/events/{session_id}")
def delete_events(session_id: str, store: EventStore = Depends(get_event_store)):
    deleted = store.delete_session(hash_id(session_id))
    if len(session_id) == 36:  # rows saved before hashing hold the raw UUID; a 64-char hash never matches here
        deleted += store.delete_session(session_id)
    return {"deleted": deleted}
