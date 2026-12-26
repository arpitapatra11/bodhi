import pytest

from app.diagnosis import classify, language_share


def test_english_correct_is_understood():
    assert classify(True, None) == "understood"


def test_hindi_right_is_language_gap():
    assert classify(False, True) == "language_gap"


def test_both_wrong_is_concept_gap():
    assert classify(False, False) == "concept_gap"


def test_wrong_english_needs_hindi_attempt():
    with pytest.raises(ValueError):
        classify(False, None)


def test_language_share():
    assert language_share(["language_gap", "concept_gap", "language_gap", "understood"]) == 2 / 3
    assert language_share(["understood"]) is None
