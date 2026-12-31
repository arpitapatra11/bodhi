import json
import time
from dataclasses import dataclass
from typing import Callable, Protocol, TypeVar

import httpx
from google import genai
from google.genai import errors, types

T = TypeVar("T")


@dataclass
class LLMResult:
    data: dict
    input_tokens: int
    output_tokens: int


class LLMClient(Protocol):
    def generate_json(self, system: str, user: str, file: tuple[bytes, str] | None = None) -> LLMResult: ...


class TransientLLMError(Exception):
    pass


class LLMOutputError(Exception):
    pass


def with_retry(fn: Callable[[], T], attempts: int = 3, base_delay: float = 1.0,
               sleep: Callable[[float], None] = time.sleep) -> T:
    for attempt in range(attempts - 1):
        try:
            return fn()
        except TransientLLMError:
            sleep(base_delay * 2**attempt)
    return fn()


class GeminiClient:
    def __init__(self, api_key: str, model: str):
        self._client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=30_000))
        self._model = model

    def generate_json(self, system: str, user: str, file: tuple[bytes, str] | None = None) -> LLMResult:
        return with_retry(lambda: self._call(system, user, file))

    def _call(self, system: str, user: str, file: tuple[bytes, str] | None = None) -> LLMResult:
        try:
            response = self._client.models.generate_content(
                model=self._model,
                contents=[types.Part.from_bytes(data=file[0], mime_type=file[1]), user] if file else user,
                config=types.GenerateContentConfig(
                    system_instruction=system, response_mime_type="application/json"
                ),
            )
        except errors.APIError as e:
            if e.code == 429 or e.code >= 500:
                raise TransientLLMError(str(e)) from e
            raise
        except httpx.TransportError as e:
            raise TransientLLMError(str(e)) from e
        try:
            data = json.loads(response.text or "")
        except json.JSONDecodeError as e:
            raise LLMOutputError("model did not return JSON") from e
        if not isinstance(data, dict):
            raise LLMOutputError("model did not return a JSON object")
        usage = response.usage_metadata
        return LLMResult(
            data,
            (usage and usage.prompt_token_count) or 0,
            # thinking tokens are billed as output
            ((usage and usage.candidates_token_count) or 0) + ((usage and usage.thoughts_token_count) or 0),
        )
