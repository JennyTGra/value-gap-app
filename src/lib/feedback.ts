import { locale, tr } from "./i18n";

/** Test notes the user writes while trying the app. Kept only in this browser. */
export const FEEDBACK_STORAGE = "user_feedback_notes";

export type FeedbackNote = { id: string; at: string; view: string; text: string };

export function loadFeedback(): FeedbackNote[] {
  try {
    const raw = JSON.parse(localStorage.getItem(FEEDBACK_STORAGE) ?? "[]") as unknown;
    return Array.isArray(raw) ? (raw as FeedbackNote[]).filter((n) => n && typeof n.text === "string") : [];
  } catch {
    return [];
  }
}

export function saveFeedback(notes: FeedbackNote[]): void {
  try { localStorage.setItem(FEEDBACK_STORAGE, JSON.stringify(notes)); } catch {}
}

/** Newest first; blank text is ignored. */
export function addFeedback(notes: FeedbackNote[], text: string, view: string, at: string, id: string): FeedbackNote[] {
  const t = text.trim();
  return t ? [{ id, at, view, text: t }, ...notes] : notes;
}

export const removeFeedback = (notes: FeedbackNote[], id: string): FeedbackNote[] => notes.filter((n) => n.id !== id);

export const feedbackWhen = (at: string) =>
  new Date(at).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Markdown list, oldest first, ready to paste into the chat. */
export function feedbackMarkdown(notes: FeedbackNote[]): string {
  const rows = [...notes].reverse().map((n) => `- **${feedbackWhen(n.at)} · ${n.view}:** ${n.text.replace(/\s*\n\s*/g, " ")}`);
  return `## ${tr("Feedback from testing Ypper")}\n\n${rows.join("\n")}\n`;
}
