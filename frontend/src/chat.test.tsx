// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import App from "./App";
import { isQuestion } from "./text";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); });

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

it("keeps a chat through the side tabs and lists it under Recents", async () => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/api/chat")
    ? new Response(JSON.stringify({ text: "Saved answer" })) : new Response(null, { status: 204 })));
  render(<App />);
  fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: "Asha" } });
  const click = (name: string | RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0]);
  click("Next");
  screen.getAllByRole("checkbox").forEach((c) => fireEvent.click(c));
  click("Continue");
  const box = screen.getByRole("textbox", { name: /passage/i });
  fireEvent.change(box, { target: { value: "explain osmosis" } });
  fireEvent.keyDown(box, { key: "Enter" });
  click("English");
  await screen.findByText("Saved answer");
  click("Dyslexic reader");
  click("Chat");
  expect(screen.getByText("Saved answer")).toBeTruthy();
  click("New passage");
  expect(screen.queryByText("Saved answer")).toBeNull();
  click("explain osmosis");
  expect(screen.getByText("Saved answer")).toBeTruthy();
});

it("keeps generated notes across chats and a guest's reload, without asking the model again", async () => {
  const fetchMock = vi.fn(async (url: string) => url.endsWith("/api/chat") ? new Response(JSON.stringify({ text: "Saved answer" }))
    : url.endsWith("/api/study") ? new Response(JSON.stringify({ text: "My notes", questions: [] })) : new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
  const click = (name: string) => fireEvent.click(screen.getAllByRole("button", { name }).at(-1)!);
  const enter = () => {
    fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: "Asha" } });
    click("Next");
    screen.getAllByRole("checkbox").forEach((c) => fireEvent.click(c));
    click("Continue");
  };
  const first = render(<App />);
  enter();
  const box = screen.getByRole("textbox", { name: /passage/i });
  fireEvent.change(box, { target: { value: "explain osmosis" } });
  fireEvent.keyDown(box, { key: "Enter" });
  click("English");
  await screen.findByText("Saved answer");
  click("Make Notes"); // the one under the answer
  click("English");
  await screen.findByText("My notes");
  click("New passage");
  click("explain osmosis");
  expect(screen.getByText("My notes")).toBeTruthy();
  first.unmount();
  render(<App />);
  expect(screen.queryByLabelText(/first name/i)).toBeNull(); // welcome screens show once
  expect(await screen.findByText("My notes")).toBeTruthy();
  expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/api/study"))).toHaveLength(1);
});
