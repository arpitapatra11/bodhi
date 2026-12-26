import json
from typing import Literal

from pydantic import BaseModel, TypeAdapter, model_validator


class GlossaryEntry(BaseModel):
    term_en: str
    everyday_hi: str
    formal_hi: str
    example_en: str
    status: Literal["draft", "approved"]

    @model_validator(mode="after")
    def approved_needs_hindi(self):
        if self.status == "approved" and not (self.everyday_hi.strip() and self.formal_hi.strip()):
            raise ValueError(f"approved entry '{self.term_en}' is missing Hindi")
        return self


def load_glossary(path: str) -> list[GlossaryEntry]:
    with open(path, encoding="utf-8") as f:
        # pydantic's ValidationError and JSONDecodeError are both ValueError
        return TypeAdapter(list[GlossaryEntry]).validate_python(json.load(f))


def approved(entries: list[GlossaryEntry]) -> list[GlossaryEntry]:
    return [e for e in entries if e.status == "approved"]


def missing_terms(text: str, terms_en: list[str]) -> list[str]:
    lowered = text.lower()
    return [t for t in terms_en if t.lower() not in lowered]
