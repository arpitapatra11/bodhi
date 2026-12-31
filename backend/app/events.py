import hashlib
from datetime import datetime, timezone
from typing import Annotated, Literal, Protocol

from pydantic import BaseModel, Field, StringConstraints

EventType = Literal["consent", "question_shown", "answer", "verdict", "dispute",
                    "report_hindi", "report_unclear", "llm_usage",
                    "explain", "word", "ask", "attempt"]
SessionId = Annotated[str, StringConstraints(min_length=1, max_length=64)]


# what a student did, never what they read or wrote: only these short fields are kept
ACTIONS = ("explain", "word", "ask", "attempt")
ACTION_FIELDS = ("style", "mode", "term", "status")


def hash_id(session_id: str) -> str:
    """Only this is stored, so an export cannot be used to delete someone's data."""
    return hashlib.sha256(session_id.encode()).hexdigest()


class Event(BaseModel):
    session_id: SessionId
    first_name: Annotated[str, StringConstraints(max_length=60)] = ""
    type: EventType
    payload: dict = {}
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class EventStore(Protocol):
    def add(self, event: Event) -> None: ...
    def list(self) -> list[Event]: ...
    def delete_session(self, session_id: str) -> int: ...


class MemoryEventStore:
    def __init__(self):
        self._events: list[Event] = []

    def add(self, event: Event) -> None:
        self._events.append(event)

    def list(self) -> list[Event]:
        return list(self._events)

    def delete_session(self, session_id: str) -> int:
        before = len(self._events)
        self._events = [e for e in self._events if e.session_id != session_id]
        return before - len(self._events)


class SupabaseEventStore:
    PAGE = 1000  # Supabase caps rows per request

    def __init__(self, url: str, key: str):
        from supabase import create_client

        self._client = create_client(url, key)

    def _table(self):
        return self._client.table("events")

    def add(self, event: Event) -> None:
        self._table().insert(event.model_dump(mode="json")).execute()

    def list(self) -> list[Event]:
        rows = []
        while True:
            page = self._table().select("*").order("id").range(len(rows), len(rows) + self.PAGE - 1).execute().data
            rows += page
            if len(page) < self.PAGE:
                return [Event.model_validate(r) for r in rows]

    def delete_session(self, session_id: str) -> int:
        return self._table().delete(count="exact").eq("session_id", session_id).execute().count or 0


def strip_unconsented(event: Event, store: EventStore) -> Event:
    """Keep answer_text only on answer events, and only if the latest consent allows it."""
    if "answer_text" not in event.payload:
        return event
    if event.type == "answer":
        # shortcut: reads every event, filter in the query once the data outgrows a small pilot
        consents = [e for e in store.list() if e.session_id == event.session_id and e.type == "consent"]
        if consents and consents[-1].payload.get("store_answers") is True:
            return event
    payload = {k: v for k, v in event.payload.items() if k != "answer_text"}
    return event.model_copy(update={"payload": payload})
