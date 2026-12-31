from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.events import MemoryEventStore
from app.llm import LLMResult
from app.main import app, get_event_store, get_llm


class FakeLLM:
    def __init__(self, responses: list[dict]):
        self.responses = list(responses)
        self.calls = []

    def generate_json(self, system: str, user: str, *file) -> LLMResult:
        self.calls.append(SimpleNamespace(system=system, user=user))
        return LLMResult(self.responses.pop(0), 0, 0)


PASSAGE = "Inertia keeps a moving body in motion. A force can change the motion."
PAIR = {
    "question_en": "Why does a moving body keep moving? Use inertia.",
    "question_hi": "Moving body चलती क्यों रहती है? inertia से समझाइए।",
    "answer_key": "Because of inertia.",
    "key_terms_en": ["inertia"],
    "source_line": "Inertia keeps a moving body in motion.",
}


@pytest.fixture
def store():
    s = MemoryEventStore()
    app.dependency_overrides[get_event_store] = lambda: s
    return s


@pytest.fixture
def client(store):
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def client_with_fake(client):
    def make(responses: list[dict]) -> TestClient:
        fake = FakeLLM(responses)
        app.dependency_overrides[get_llm] = lambda: fake
        return client
    return make
