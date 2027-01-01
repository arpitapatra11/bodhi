// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import App from "./App";
import { isQuestion } from "./text";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

it("tells questions from passages", () => {
  for (const q of ["explain ionic equilibrium to me", "ionic equilibrium", "osmosis kya hai", "Why is the sky blue?"]) expect(isQuestion(q)).toBe(true);
  for (const p of ["When a gas is heated, it expands.", "Inertia keeps a moving body in motion.", "one\ntwo"]) expect(isQuestion(p)).toBe(false);
});

it("answers a question in the chosen language, then takes a follow-up", async () => {
  const sent: any[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: any) => {
    if (!url.endsWith("/api/chat")) return new Response(null, { status: 204 });
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ text: "Answer " + sent.length }));
  }));
  render(<App />);
  const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  type(/first name/i, "Asha");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  screen.getAllByRole("checkbox").forEach((c) => fireEvent.click(c));
  fireEvent.click(screen.getByRole("button", { name: /start|agree|continue/i }));
  const box = () => screen.getByRole("textbox", { name: /passage|ask anything/i });
  fireEvent.change(box(), { target: { value: "explain osmosis" } });
  fireEvent.keyDown(box(), { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: "Hinglish" }));
  await screen.findByText("Answer 1");
  expect(screen.getAllByRole("button", { name: "Make Notes" })).toHaveLength(2); // sidebar and answer
  expect(screen.queryByRole("button", { name: "Take a Quiz" })).toBeNull();
  fireEvent.change(box(), { target: { value: "give one example" } });
  fireEvent.keyDown(box(), { key: "Enter" });
  await screen.findByText("Answer 2");
  expect([sent[1].language, sent[1].history.length]).toEqual(["hinglish", 2]);
});
