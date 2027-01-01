// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: (f: any) => { queueMicrotask(() => f("INITIAL_SESSION", { user: { id: "u1", user_metadata: {} } })); return { data: { subscription: { unsubscribe() {} } } }; },
    },
    from: () => ({
      select: () => ({ maybeSingle: async () => ({ data: { data: { chats: [{ id: "c1", pinned: false, talk: { text: "explain osmosis", asked: true, style: "en", turns: [{ q: "explain osmosis", a: "Saved answer" }] } }] } }, error: null }) }),
      upsert: async () => ({ error: null }),
    }),
  }),
}));
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); });

it("reopens the last chat after a reload, once consent is given", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "k");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
  localStorage.setItem("bodhi.open", "c1");
  const { default: App } = await import("./App");
  render(<App />);
  fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: "Asha" } });
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  screen.getAllByRole("checkbox").forEach((c) => fireEvent.click(c));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByText("Saved answer")).toBeTruthy();
});
