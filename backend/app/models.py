from typing import Annotated

from pydantic import BaseModel, StringConstraints

MAX_PASSAGE_CHARS = 4000
MAX_STUDY_CHARS = 12000  # notes, summaries, quizzes and explanations
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class QuestionPair(BaseModel):
    question_en: Text
    question_hi: Text
    answer_key: Text
    key_terms_en: list[Text]
    source_line: Text
