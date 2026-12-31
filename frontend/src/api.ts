import type { EventType, ExplainResponse, GradeResult, QuestionPair } from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function request(path: string, method: string, body?: object): Promise<Response> {
  const res = await fetch((import.meta.env.VITE_API_URL ?? "http://localhost:8000") + path, {
    method,
    headers: body && { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = (await res.json().catch(() => null))?.detail;
    throw new ApiError(res.status, typeof detail === "string" ? detail : "Something went wrong. Please try again.");
  }
  return res;
}
const post = async <T>(path: string, body: object): Promise<T> => (await request(path, "POST", body)).json();

export const createPair = (session_id: string, passage: string) =>
  post<QuestionPair>("/api/pair", { session_id, passage });
export const gradeAnswer = (session_id: string, pair: QuestionPair, language: "en" | "hi", answer: string) =>
  post<GradeResult>("/api/grade", { session_id, pair, language, answer });
export const explain = (session_id: string, passage: string, pair: QuestionPair, en_correct: boolean, hi_correct: boolean | null) =>
  post<ExplainResponse>("/api/explain", { session_id, passage, pair, en_correct, hi_correct });
export const sendEvent = async (e: { sessionId: string; firstName: string; type: EventType; payload: object }) => {
  await request("/api/events", "POST", { session_id: e.sessionId, first_name: e.firstName, type: e.type, payload: e.payload });
};
export const deleteMyData = async (sessionId: string) => {
  await request("/api/events/" + encodeURIComponent(sessionId), "DELETE");
};
export type Action = "summarise" | "notes" | "explain" | "quiz";
export type StudyLang = "en" | "hi" | "hinglish";
export type Length = "tldr" | "standard" | "detailed";
export type Study = { text: string; questions: { question: string; options: string[]; answer: number }[] };
export const study = (session_id: string, text: string, action: Action, language: StudyLang, length: Length = "standard") =>
  post<Study>("/api/study", { session_id, text, action, language, length });
export async function extract(session_id: string, file: File) {
  const data = await new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result).split(",")[1] ?? "");
    r.onerror = () => fail(r.error);
    r.readAsDataURL(file);
  });
  return post<{ text: string }>("/api/extract", { session_id, name: file.name, data });
}
