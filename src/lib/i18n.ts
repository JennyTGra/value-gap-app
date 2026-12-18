import { sv } from "./sv";

export type Lang = "en" | "sv";
export const LANG_KEY = "ypper_language";
export const LANGUAGES: { id: Lang; name: string }[] = [{ id: "en", name: "English" }, { id: "sv", name: "Svenska" }];

// English is the source text and the default; the server always renders English.
let current: Lang = "en";

export const getLang = () => current;
/** Date and time formatting that follows the chosen language. */
export const locale = () => (current === "sv" ? "sv-SE" : "en-GB");

/** Browser-only: read the saved choice. Call it from an effect, never during render. */
export function loadLang(): Lang {
  try { current = localStorage.getItem(LANG_KEY) === "sv" ? "sv" : "en"; document.documentElement.lang = current; } catch {}
  return current;
}

/** Switch language. The caller re-renders the app so every text is read again. */
export function setLang(lang: Lang): void {
  current = lang;
  try { localStorage.setItem(LANG_KEY, lang); document.documentElement.lang = lang; } catch {}
}

/** The English text is the key. Swedish comes from sv.ts; a text without a Swedish line stays English. */
export function tr(text: string, vars?: Record<string, string | number>): string {
  let out = current === "sv" ? sv[text] ?? text : text;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}
