export interface A11ySettings { textScale: 1 | 1.25 | 1.5; highContrast: boolean; readingFont?: boolean; light?: boolean }
export const defaultSettings: A11ySettings = { textScale: 1, highContrast: false };
const KEY = "bodhi.a11y";

export function loadSettings(): A11ySettings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "");
    if ([1, 1.25, 1.5].includes(s.textScale) && typeof s.highContrast === "boolean") return s;
  } catch { /* storage blocked or empty */ }
  return defaultSettings;
}
export function saveSettings(s: A11ySettings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* setting lasts for this visit only */ }
}
export function applySettings(s: A11ySettings, root: HTMLElement = document.documentElement): void {
  root.style.setProperty("--text-scale", String(s.textScale));
  root.dataset.font = s.readingFont ? "dyslexic" : "";
  root.dataset.theme = s.light ? "light" : "dark";
  root.dataset.contrast = s.highContrast ? "high" : "normal";
}
