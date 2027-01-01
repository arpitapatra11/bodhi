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
export type Style = "hinglish" | "en" | "hi";
export type TutorAction = "meaning" | "example" | "why" | "word" | "ask" | "express";
export type Tutor = {
  text?: string; tip?: string; terms?: string[]; unsure?: boolean; source?: "passage" | "additional";
  meaning_here?: string; everyday_meaning?: string; confused_with?: string; exam_use?: string; formal_hi?: string | null;
  status?: "needs_more" | "needs_correction" | "ok"; starter?: string; kept_ideas?: string[]; key_terms_used?: string[]; missing_points?: string[]; incorrect_points?: string[]; rewrite?: string;
};
export const tutor = (body: { session_id: string; passage: string; sentence: string; style: Style; action: TutorAction; input?: string; history?: string[] }) =>
  post<Tutor>("/api/tutor", body);
export type Picture = { url: string; page: string; title: string; description: string; author: string; license: string };
export const images = (session_id: string, text: string) => post<Picture[]>("/api/images", { session_id, text });
export async function extract(session_id: string, file: File) {
  const data = await new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result).split(",")[1] ?? "");
    r.onerror = () => fail(r.error);
    r.readAsDataURL(file);
  });
  return post<{ text: string }>("/api/extract", { session_id, name: file.name, data });
}
// a lost log never gets in the student's way
export const track = (sessionId: string, type: EventType, payload: object) =>
  sendEvent({ sessionId, firstName: "", type, payload }).catch(() => {});
export const chat = (session_id: string, question: string, language: Style, history: string[]) =>
  post<{ text: string }>("/api/chat", { session_id, question, language, history });
