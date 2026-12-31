export type Verdict = "understood" | "language_gap" | "concept_gap";
export type Stage = "en" | "hi" | "retry";
export interface QuestionPair { question_en: string; question_hi: string; answer_key: string; key_terms_en: string[]; source_line: string }
export interface GradeResult { correct: boolean; note_hi: string }
export interface TermEntry { term_en: string; everyday_hi: string; formal_hi: string }
export interface Explanation { text_hinglish: string; term_ladder: TermEntry[]; source_line: string; needs_review: boolean }
export interface ExplainResponse { verdict: Verdict; explanation: Explanation | null }
export type EventType = "consent" | "question_shown" | "answer" | "verdict" | "dispute" | "report_hindi" | "report_unclear" | "explain" | "word" | "ask" | "attempt";
