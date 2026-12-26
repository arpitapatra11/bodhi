import json
from pathlib import Path

import pytest

from app.glossary import GlossaryEntry, approved, load_glossary, missing_terms


def _e(term, status):
    return GlossaryEntry(term_en=term, everyday_hi="क", formal_hi="ख", example_en="y", status=status)


def test_missing_terms_is_case_insensitive():
    assert missing_terms("Yeh Capacitor ka kaam hai", ["capacitor", "voltage"]) == ["voltage"]


def test_missing_terms_empty_when_all_present():
    assert missing_terms("voltage aur capacitor", ["voltage", "capacitor"]) == []


@pytest.mark.parametrize("entry", [
    {"term_en": "force", "formal_hi": "x", "example_en": "y", "status": "draft"},
    {"term_en": "force", "everyday_hi": "", "formal_hi": "", "example_en": "y", "status": "approved"},
])
def test_load_glossary_rejects_bad_entry(tmp_path, entry):
    p = tmp_path / "g.json"
    p.write_text(json.dumps([entry]))
    with pytest.raises(ValueError):
        load_glossary(str(p))


def test_approved_filters_drafts():
    assert [e.term_en for e in approved([_e("a", "approved"), _e("b", "draft")])] == ["a"]


def test_seed_glossary_loads():
    path = Path(__file__).parent.parent / "data" / "glossary.json"
    assert len(load_glossary(str(path))) == 10
