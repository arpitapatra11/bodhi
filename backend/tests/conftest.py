from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.llm import LLMResult
from app.main import app, get_llm


class FakeLLM:
    def __init__(self, responses: list[dict]):
        self.responses = list(responses)
        self.calls = []

    def generate_json(self, system: str, user: str) -> LLMResult:
        self.calls.append(SimpleNamespace(system=system, user=user))
        return LLMResult(self.responses.pop(0), 0, 0)


@pytest.fixture
def client():
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def client_with_fake(client):
    def make(responses: list[dict]) -> TestClient:
        fake = FakeLLM(responses)
        app.dependency_overrides[get_llm] = lambda: fake
        return client
    return make
