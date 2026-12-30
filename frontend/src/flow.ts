import type { ExplainResponse, QuestionPair, Stage } from "./types";

export type Step = "consent" | "start" | "question_en" | "question_hi" | "result" | "retry" | "done";
export interface Flow {
  step: Step; storeAnswers: boolean; passage: string; pair: QuestionPair | null; questionId: string;
  enCorrect: boolean | null; hiCorrect: boolean | null; result: ExplainResponse | null;
  retryCorrect: boolean | null; disputed: boolean;
}
export const initialFlow: Flow = {
  step: "consent", storeAnswers: false, passage: "", pair: null, questionId: "",
  enCorrect: null, hiCorrect: null, result: null, retryCorrect: null, disputed: false,
};
export type FlowEvent =
  | { type: "consented"; storeAnswers: boolean }
  | { type: "pair_ready"; passage: string; pair: QuestionPair; questionId: string }
  | { type: "graded"; stage: Stage; correct: boolean; result?: ExplainResponse }
  | { type: "open"; flow: Flow } | { type: "retry_started" } | { type: "dispute" } | { type: "restart" } | { type: "deleted" };

export function reduce(s: Flow, e: FlowEvent): Flow {
  switch (e.type) {
    case "open": return s.step === "consent" ? s : e.flow;
    case "consented": return s.step === "consent" ? { ...s, step: "start", storeAnswers: e.storeAnswers } : s;
    case "pair_ready": return s.step === "start" ? { ...s, step: "question_en", passage: e.passage, pair: e.pair, questionId: e.questionId } : s;
    case "graded":
      if (e.stage === "en" && s.step === "question_en")
        return { ...s, enCorrect: e.correct, step: e.correct ? "result" : "question_hi", result: e.result ?? null };
      if (e.stage === "hi" && s.step === "question_hi")
        return { ...s, hiCorrect: e.correct, step: "result", result: e.result ?? null };
      if (e.stage === "retry" && s.step === "retry") return { ...s, retryCorrect: e.correct, step: "done" };
      return s;
    // only from "result", and "done" never leads back here, so there is one retry at most
    case "retry_started": return s.step === "result" && s.result?.verdict === "concept_gap" ? { ...s, step: "retry" } : s;
    case "dispute": return { ...s, disputed: true };
    case "restart": return s.step === "consent" ? s : { ...initialFlow, step: "start", storeAnswers: s.storeAnswers };
    case "deleted": return initialFlow;
  }
}
