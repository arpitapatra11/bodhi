// Google sign-in and one private row per student. Without the two env vars the app works as a guest only.
import { createClient, type User } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { clearWords, loadWords, saveWords, type Word } from "./reviseStore";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const db = url && key ? createClient(url, key) : null;

// what is on this device wins over the saved copy
export function merge<T>(local: T[], saved: unknown, id: (x: T) => string): T[] {
  const seen = new Set(local.map(id));
  return [...local, ...(Array.isArray(saved) ? (saved as T[]) : []).filter((x) => !seen.has(id(x)))];
}

// the oldest unpinned chats are dropped first, so saving never fails for being too big
export function fit<C extends { id: string }>(chats: C[], max = 1_500_000): C[] {
  const out = chats.slice(0, 30);
  while (out.length > 1 && new TextEncoder().encode(JSON.stringify(out)).length > max) {
    const old = out.map((c) => !!(c as { pinned?: boolean }).pinned).lastIndexOf(false);
    out.splice(old > 0 ? old : out.length - 1, 1);
  }
  return out;
}

export function useCloud<C extends { id: string }, S>(
  chats: C[], setChats: (f: (all: C[]) => C[]) => void, settings: S, change: (s: S) => void,
) {
  const [user, setUser] = useState<User | null>(null);
  const [loaded, setLoaded] = useState(""); // nothing is written until the saved copy has been read
  const [failed, setFailed] = useState(false);
  const [words, setWords] = useState(0);

  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    const bump = () => setWords((n) => n + 1);
    window.addEventListener("bodhi:words", bump);
    return () => { data.subscription.unsubscribe(); window.removeEventListener("bodhi:words", bump); };
  }, []);

  useEffect(() => {
    if (!db || !user) return;
    let stale = false;
    (async () => {
      const { data, error } = await db.from("user_data").select("data").maybeSingle();
      if (stale) return;
      if (error) return setFailed(true);
      const saved = data?.data ?? {};
      setChats((all) => merge(all, saved.chats, (c) => c.id));
      saveWords(merge<Word>(loadWords(), saved.words, (w) => w.term.toLowerCase()));
      if (saved.settings) change(saved.settings);
      setFailed(false); setLoaded(user.id);
    })();
    return () => { stale = true; };
  }, [user?.id]);

  useEffect(() => {
    if (!db || !user || loaded !== user.id) return;
    const timer = setTimeout(async () => {
      const { error } = await db.from("user_data").upsert({
        user_id: user.id, updated_at: new Date().toISOString(),
        data: { chats: fit(chats), words: loadWords(), settings },
      });
      setFailed(!!error);
    }, 1000);
    return () => clearTimeout(timer);
  }, [loaded, user?.id, chats, settings, words]);

  // signing out leaves nothing behind on a shared phone
  const forget = () => { setLoaded(""); setChats(() => []); clearWords(); };
  return {
    enabled: !!db,
    user,
    failed,
    signIn: () => db?.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } }),
    signOut: async () => { forget(); await db?.auth.signOut({ scope: "local" }); },
    deleteAccount: async () => {
      if (!db || !user) return;
      setLoaded("");
      const { error } = await db.rpc("delete_me");
      if (error) { setLoaded(user.id); throw error; }
      await db.auth.signOut({ scope: "local" });
    },
  };
}
