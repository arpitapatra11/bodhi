import { chunk, pageParts } from "./bookStore";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { jpegPdf } from "./download";
import { stats } from "./text";
import { afterEach, expect, it, vi } from "vitest";
import App from "./App";
import { applySettings, loadSettings } from "./a11y";
import { createPair } from "./api";
import { reflow, sentences } from "./text";
import { FORBIDDEN_PHRASES, verdictCopy } from "./copy";
import { initialFlow, reduce, type Flow, type FlowEvent } from "./flow";
import type { Verdict } from "./types";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); });

const PAIR = { question_en: "Why?", question_hi: "क्यों?", answer_key: "k", key_terms_en: ["inertia"], source_line: "Inertia line." };
const run = (events: FlowEvent[]) => events.reduce(reduce, initialFlow);
const toQuestion: FlowEvent[] = [{ type: "consented", storeAnswers: false }, { type: "pair_ready", passage: "p", pair: PAIR, questionId: "q" }];
const result = (verdict: Verdict) => ({ verdict, explanation: null });

it("skips Hindi when English is right", () => {
  expect(run([...toQuestion, { type: "graded", stage: "en", correct: true, result: result("understood") }]).step).toBe("result");
});
it("allows one retry, only for a concept gap, without changing the verdict", () => {
  const wrong: FlowEvent[] = [...toQuestion, { type: "graded", stage: "en", correct: false }, { type: "graded", stage: "hi", correct: false, result: result("concept_gap") }];
  const done: Flow = run([...wrong, { type: "retry_started" }, { type: "graded", stage: "retry", correct: true }]);
  expect([done.step, done.result?.verdict, reduce(done, { type: "retry_started" }).step]).toEqual(["done", "concept_gap", "done"]);
  expect(reduce(run(toQuestion), { type: "retry_started" }).step).toBe("question_en");
});
it("restart keeps consent, deletion does not", () => {
  expect(reduce(run(toQuestion), { type: "restart" }).step).toBe("start");
  expect(reduce(run(toQuestion), { type: "deleted" }).step).toBe("consent");
});
it("copy is kind and has Hindi", () => {
  for (const c of Object.values(verdictCopy)) {
    expect(c.titleHi + c.bodyHi).toMatch(/[\u0900-\u097f]/);
    for (const p of FORBIDDEN_PHRASES) expect(Object.values(c).join(" ").toLowerCase()).not.toContain(p);
  }
});
it("keeps safe display settings", () => {
  localStorage.setItem("bodhi.a11y", "junk");
  expect(loadSettings().textScale).toBe(1);
  const el = document.createElement("div");
  applySettings({ textScale: 1.5, light: true }, el);
  expect([el.style.getPropertyValue("--text-scale"), el.dataset.theme]).toEqual(["1.5", "light"]);
});
it("rejoins PDF line breaks but keeps paragraphs", () => {
  expect(reflow("an organ-\nism and\nits  home\n\nNext")).toBe("an organism and its home\n\nNext");
});
it("remembers and applies the reading font", () => {
  localStorage.setItem("bodhi.a11y", JSON.stringify({ textScale: 1, readingFont: true }));
  const el = document.createElement("div");
  applySettings(loadSettings(), el);
  expect(el.dataset.font).toBe("dyslexic");
});
it("throws ApiError with the status", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 413 })));
  await expect(createPair("s", "x")).rejects.toMatchObject({ status: 413 });
});

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

it("walks the language-gap path, logs events in order and deletes", async () => {
  const events: any[] = [];
  let grades = 0;
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    const body = init.body ? JSON.parse(init.body as string) : null;
    if (url.endsWith("/api/events")) { events.push(body); return new Response(null, { status: 204 }); }
    const reply = url.endsWith("/pair") ? PAIR
      : url.endsWith("/grade") ? { correct: ++grades === 2, note_hi: "" }
      : url.endsWith("/explain") ? { verdict: "language_gap", explanation: { text_hinglish: "x", term_ladder: [{ term_en: "inertia", everyday_hi: "क", formal_hi: "जड़त्व" }], source_line: "Inertia line.", needs_review: true } }
      : { deleted: 1 };
    return new Response(JSON.stringify(reply));
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<App />);
  type(/First name/, "A"); click("Next");
  expect(screen.getByRole("button", { name: "Continue" })).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByLabelText(/18 or older/));
  click("Continue");
  type(/Passage/, "p"); click("Send");
  click("Check my understanding");
  await screen.findByText("Why?");
  type(/Your answer/, "no"); click("Check my answer");
  await screen.findByText("क्यों?");
  type(/Your answer/, "हाँ"); click("Check my answer");
  await screen.findByText("जड़त्व");
  screen.getByRole("note");
  click("That is not what happened");
  await waitFor(() => expect(events.at(-1).type).toBe("dispute"));
  expect(events.map((e) => e.type)).toEqual(["consent", "question_shown", "answer", "question_shown", "answer", "verdict", "dispute"]);
  expect(events[2].payload.duration_ms).toBeGreaterThan(0);
  expect(events[2].payload.answer_text).toBeUndefined();
  expect(screen.getAllByText("Inertia").length).toBeGreaterThan(1);
  click("Delete my data"); click("Yes, delete it");
  await screen.findByRole("button", { name: "Next" });
  expect(fetchMock.mock.calls.some(([, i]) => i.method === "DELETE")).toBe(true);
});

it("counts words and sentences for the reader", () => {
  const s = stats("One two. Three?");
  expect([s.words, s.sentences.length, s.minutes]).toEqual([3, 2, 1]);
});

it("writes a PDF with one page per image", async () => {
  const bytes = await new Promise<string>((done) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.readAsText(jpegPdf(["a", "b"], 1, 1)); });
  expect(bytes.startsWith("%PDF-1.4")).toBe(true);
  expect(bytes).toContain("/Count 2");
});

it("opens notes in a tab and keeps the chat tab", () => {
  render(<App />);
  fireEvent.change(screen.getByLabelText(/First name/), { target: { value: "A" } });
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  fireEvent.click(screen.getByLabelText(/18 or older/));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  fireEvent.click(screen.getByRole("button", { name: "Make Notes" }));
  screen.getByRole("region", { name: "Make Notes" });
  fireEvent.click(screen.getByRole("button", { name: "Chat" }));
  screen.getByLabelText(/Passage/);
});

it("splits sentences without breaking abbreviations, hyphens or lists", () => {
  expect(sentences("Use e.g. Water at 9.8 m/s. See Fig. 2 now.")).toEqual(["Use e.g. Water at 9.8 m/s.", "See Fig. 2 now."]);
  expect(reflow("non-\nliving things:\n1. heat\n2. light")).toBe("non-living things:\n1. heat\n2. light");
});

it("explains a sentence, then takes an exam attempt from the composer", async () => {
  const sent: any[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith("/api/events")) return new Response(null, { status: 204 });
    const body = JSON.parse(init.body as string);
    sent.push(body);
    return new Response(JSON.stringify(body.action === "express" ? { status: "ok", rewrite: "Exam line." } : { text: "Simple line.", terms: ["inertia"] }));
  }));
  render(<App />);
  type(/First name/, "A"); click("Next");
  fireEvent.click(screen.getByLabelText(/18 or older/)); click("Continue");
  type(/Passage/, "Inertia is real. Force acts."); click("Send");
  click("Explain");
  click("Meaning");
  await screen.findByText("Simple line.");
  click("Write it for the exam");
  type(/your own words/, "it stays"); click("Send");
  await screen.findByText("Exam line.");
  expect(sent.map((b) => [b.action, b.sentence, b.style])).toEqual([["meaning", "Inertia is real.", "hinglish"], ["express", "Inertia is real.", "hinglish"]]);
});

it("loads pictures from the Explain Visually button", async () => {
  const urls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/api/events")) return new Response(null, { status: 204 });
    urls.push(url);
    return new Response("[]");
  }));
  render(<App />);
  type(/First name/, "A"); click("Next");
  fireEvent.click(screen.getByLabelText(/18 or older/)); click("Continue");
  type(/Passage/, "Cells divide."); click("Send");
  click("Explain Visually");
  await screen.findByText("No suitable pictures found.");
  expect(urls.filter((u) => u.endsWith("/api/images")).length).toBe(1);
});

it("saves a tapped word, logs no written text, reports, and toggles contrast", async () => {
  const events: any[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    if (url.endsWith("/api/events")) { events.push(body); return new Response(null, { status: 204 }); }
    return new Response(JSON.stringify(body.action === "word" ? { meaning_here: "resists change" } : { text: "Simple.", terms: ["inertia"] }));
  }));
  render(<App />);
  type(/First name/, "A"); click("Next");
  fireEvent.click(screen.getByLabelText(/18 or older/)); click("Continue");
  type(/Passage/, "Inertia is real."); click("Send");
  click("Explain"); click("Meaning");
  await screen.findByText("Simple.");
  click("This was unclear");
  click("inertia");
  await screen.findByText("resists change");
  click("Revision list");
  screen.getByRole("region", { name: "Revision list" });
  click("Revisit"); click("Understood");
  click("Contrast");
  expect(document.documentElement.dataset.contrast).toBe("high");
  expect(events.map((e) => e.type)).toEqual(["consent", "explain", "report_unclear", "word"]);
  expect(JSON.stringify(events)).not.toContain("is real");
});

it("cuts a long chapter into parts the server accepts", () => {
  const parts = chunk("A short sentence. ".repeat(1500));
  expect(parts.length).toBeGreaterThan(1);
  expect(parts.every((p) => p.length <= 11800 && p.endsWith("."))).toBe(true);
});

it("keeps page numbers with each part", () => {
  expect(pageParts(["aaaa", "bbbb", "cccc"], 3, 10).map((p) => [p.from, p.to])).toEqual([[3, 4], [5, 5]]);
});
