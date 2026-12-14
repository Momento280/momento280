import { useSyncExternalStore } from "react";
import en from "./translations/en.json";

export type Lang = "es" | "en";
export const LANGS: Lang[] = ["es", "en"];
const STORAGE_KEY = "momento280.lang";
const EN: Record<string, string> = en;

// Spanish is the source language: the Spanish text is the key, and en.json holds its English version.
// The server always renders Spanish; the browser switches after it knows the user's choice.
let current: Lang = "es";
const listeners = new Set<() => void>();

export function isLang(v: unknown): v is Lang {
  return v === "es" || v === "en";
}

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Private mode: the choice simply lasts for this visit.
    }
    document.documentElement.lang = lang;
  }
  if (lang === current) return;
  current = lang;
  listeners.forEach((l) => l());
}

/** The language this browser last used, for screens shown before sign-in. */
export function storedLang(): Lang | null {
  if (typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return isLang(v) ? v : null;
  } catch {
    return null;
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Re-renders the caller when the language changes. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, () => "es" as Lang);
}

export function translate(
  lang: Lang,
  text: string,
  vars?: Record<string | number, string | number>,
): string {
  const base = lang === "en" ? (EN[text] ?? text) : text;
  if (!vars) return base;
  return base.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Text in the current language. `text` is the Spanish wording; `{name}` marks are filled from `vars`. */
export function tr(text: string, vars?: Record<string | number, string | number>): string {
  return translate(current, text, vars);
}

/** Picks the wording for the current language when both are at hand. */
export function pick(es: string, en: string): string {
  return current === "en" ? en : es;
}

/** Locale for dates and numbers in the current language. */
export function locale(): string {
  return current === "en" ? "en-GB" : "es-ES";
}
