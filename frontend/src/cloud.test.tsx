// @vitest-environment jsdom
import { renderHook, waitFor, act } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const calls: string[] = [];
let row: any = { data: { chats: [{ id: "old" }], words: [{ term: "mass", meaning: "m", done: false }] } };
let upserted: any;
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: (f: any) => { f("INITIAL_SESSION", { user: { id: "u1" } }); return { data: { subscription: { unsubscribe() {} } } }; },
      signOut: async () => { calls.push("signOut"); },
    },
    from: () => ({
      select: () => ({ maybeSingle: async () => ({ data: row, error: null }) }),
      upsert: async (v: any) => { upserted = v; return { error: null }; },
    }),
    rpc: async (name: string) => { calls.push(name); return { error: null }; },
  }),
}));
afterEach(() => vi.unstubAllEnvs());

it("merges the saved copy, saves it back, and deletes the account", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://x");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "k");
  const { useCloud } = await import("./cloud");
  const { useState } = await import("react");
  const { result } = renderHook(() => {
    const [chats, setChats] = useState([{ id: "new" }]);
    const cloud = useCloud(chats, setChats, { light: true }, () => {});
    return { chats, cloud };
  });
  await waitFor(() => expect(result.current.chats.map((c) => c.id)).toEqual(["new", "old"]));
  await waitFor(() => expect(upserted?.data.words[0].term).toBe("mass"), { timeout: 2500 });
  await act(() => result.current.cloud.deleteAccount());
  expect(calls).toEqual(["delete_me", "signOut"]);
});
