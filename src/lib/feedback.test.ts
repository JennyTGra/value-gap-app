import { describe, expect, it } from "vitest";
import { addFeedback, feedbackMarkdown, removeFeedback } from "./feedback";

describe("feedback notes", () => {
  it("saves a thought with its time and view, newest first, and skips blank text", () => {
    let notes = addFeedback([], "  Knappen syns dåligt  ", "Dagens vy", "2026-12-14T08:00:00", "a");
    notes = addFeedback(notes, "   ", "Dagens vy", "2026-12-14T08:01:00", "b");
    notes = addFeedback(notes, "Skönt tempo", "Fokuspass", "2026-12-14T09:00:00", "c");
    expect(notes.map((n) => n.id)).toEqual(["c", "a"]);
    expect(notes[1]).toEqual({ id: "a", at: "2026-12-14T08:00:00", view: "Dagens vy", text: "Knappen syns dåligt" });
  });

  it("removes a single thought", () => {
    const notes = addFeedback(addFeedback([], "Ett", "Dagens vy", "2026-12-14T08:00:00", "a"), "Två", "Avslut", "2026-12-14T09:00:00", "b");
    expect(removeFeedback(notes, "a").map((n) => n.text)).toEqual(["Två"]);
  });

  it("copies every thought as a markdown list, oldest first, with the view named", () => {
    const notes = addFeedback(addFeedback([], "Ett", "Dagens vy", "2026-12-14T08:00:00", "a"), "Två\nrader", "Avslut", "2026-12-14T09:00:00", "b");
    const lines = feedbackMarkdown(notes).trim().split("\n");
    expect(lines[0]).toBe("## Feedback från testning av Ypper");
    expect(lines.slice(2)).toHaveLength(2);
    expect(lines[2]).toMatch(/^- \*\*.* · Dagens vy:\*\* Ett$/);
    expect(lines[3]).toMatch(/· Avslut:\*\* Två rader$/);
  });
});
