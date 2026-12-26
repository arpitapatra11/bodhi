from types import SimpleNamespace

import pytest
from google.genai import errors

from app.llm import GeminiClient, LLMOutputError, TransientLLMError, with_retry
from conftest import FakeLLM


def _fail():
    raise TransientLLMError()


def test_with_retry_recovers_after_two_transient_errors():
    attempts = []

    def flaky():
        attempts.append(1)
        if len(attempts) < 3:
            raise TransientLLMError()
        return "ok"

    assert with_retry(flaky, sleep=lambda s: None) == "ok" and len(attempts) == 3


def test_with_retry_gives_up_after_attempts():
    delays = []
    with pytest.raises(TransientLLMError):
        with_retry(_fail, attempts=2, sleep=delays.append)
    assert delays == [1.0]


def test_fake_llm_returns_queued_response():
    assert FakeLLM([{"a": 1}]).generate_json("s", "u").data == {"a": 1}


def _gemini(reply):
    client = GeminiClient("test-key", "test-model")

    def generate_content(**kwargs):
        if isinstance(reply, Exception):
            raise reply
        return SimpleNamespace(text=reply, usage_metadata=None)

    client._client = SimpleNamespace(models=SimpleNamespace(generate_content=generate_content))
    return client


def test_gemini_parses_json_object():
    assert _gemini('{"ok": true}').generate_json("s", "u").data == {"ok": True}


@pytest.mark.parametrize("text", ["not json", "[1]", None])
def test_gemini_rejects_bad_output(text):
    with pytest.raises(LLMOutputError):
        _gemini(text).generate_json("s", "u")


@pytest.mark.parametrize("code,expected", [(429, TransientLLMError), (503, TransientLLMError), (400, errors.APIError)])
def test_gemini_maps_api_errors(code, expected):
    client = _gemini(errors.APIError(code, {"error": {"message": "x"}}))
    with pytest.raises(expected):
        client._call("s", "u")
