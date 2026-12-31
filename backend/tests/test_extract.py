import io
import zipfile

import pytest

from app.extract import docx_text


def test_docx_text_reads_paragraphs():
    ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("word/document.xml",
                   f'<w:document xmlns:w="{ns}"><w:p><w:t>Hello </w:t><w:t>world</w:t></w:p><w:p><w:t>दो</w:t></w:p></w:document>')
    assert docx_text(buf.getvalue()) == "Hello world\n\nदो"


def test_docx_text_rejects_other_files():
    with pytest.raises(ValueError):
        docx_text(b"not a zip")
