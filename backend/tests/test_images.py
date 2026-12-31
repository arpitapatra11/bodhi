import io
import json

from app import images
from tests.conftest import FakeLLM


def test_files_without_a_preview_are_skipped(monkeypatch):
    pages = [{"title": "File:a.ogg", "index": 1},
             {"title": "File:b.png", "index": 2, "imageinfo": [{"thumburl": "t", "descriptionurl": "d"}]}]
    body = json.dumps({"query": {"pages": pages}}).encode()
    monkeypatch.setattr(images, "urlopen", lambda *a, **k: io.BytesIO(body))
    assert [i["title"] for i in images.search_commons("x")] == ["b.png"]


def test_only_valid_picks_are_returned(monkeypatch):
    found = [{"title": str(i), "description": ""} for i in range(4)]
    monkeypatch.setattr(images, "search_commons", lambda q: found)
    llm = FakeLLM([{"query": "cell"}, {"picks": [2, 2, 9, "1", 0, 3]}])
    assert images.find_images(llm, "p") == [found[2], found[0]]
