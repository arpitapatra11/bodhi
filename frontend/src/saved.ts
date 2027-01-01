// like useState, but the value is kept with the chat on screen, so it is still there on return
import { createContext, useContext, useEffect, useRef, useState } from "react";

export const Saved = createContext<{ data: Record<string, unknown>; set: (key: string, value: unknown) => void } | null>(null);
export const textId = (s: string) => `${s.length}:${s.slice(0, 60)}`;

export function useSaved<T>(key: string, initial: T | (() => T)) {
  const store = useContext(Saved);
  const [value, setValue] = useState<T>(() => (store && key in store.data ? (store.data[key] as T) : initial instanceof Function ? initial() : initial));
  const first = useRef(value);
  useEffect(() => { if (value !== first.current) { first.current = value; store?.set(key, value); } }, [value]);
  return [value, setValue] as const;
}
