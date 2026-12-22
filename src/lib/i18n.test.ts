import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getLang, setLang, tr } from "./i18n";
import { sv } from "./sv";
import { generatePlan, GREETINGS, projectMeta, showedUpLog, suggestRoutineSteps, WEEKDAYS } from "./valuegap";

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return e.name === "ui" ? [] : sources(path);
    return /\.tsx?$/.test(e.name) && !e.name.includes(".test.") ? [path] : [];
  });

describe("languages", () => {
  afterEach(() => setLang("en"));

  it("starts in English and switches to Swedish on request", () => {
    expect(getLang()).toBe("en");
    expect(tr("Start now")).toBe("Start now");
    setLang("sv");
    expect(tr("Start now")).toBe("Börja nu");
    expect(tr("Show {n} more", { n: 2 })).toBe("Visa 2 till");
  });

  it("every text written in the app has a Swedish line", () => {
    const missing = new Set<string>();
    for (const file of sources("src")) {
      const code = readFileSync(file, "utf8");
      for (const m of code.matchAll(/\btr\(\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g)) {
        const key = new Function(`return ${m[1]}`)() as string;
        if (!(key in sv)) missing.add(key);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it("built-in plans, routine suggestions, card lines and weekdays follow the language", () => {
    setLang("sv");
    const swedish = new Set(Object.values(sv));
    [0, 1, 2].forEach((start) => generatePlan("x", start, 1, false).phases.forEach((ph) => ph.tasks.forEach((t) => expect(swedish.has(t.title)).toBe(true))));
    expect(suggestRoutineSteps("Walk")[0]).toBe("Ta på dig skorna eller rulla ut mattan");
    expect(projectMeta({ ...generatePlan("x", 0, 1, false), priority: 8, deadline: "2026-12-19" }, "2026-12-14")).toBe("Fas 1 av 4 · 5 dagar kvar");
    GREETINGS.forEach((g) => expect(g in sv).toBe(true));
    expect(showedUpLog("Boken", 25)).toBe("Dök upp i 25 min – Boken");
    expect(WEEKDAYS.map((d) => tr(d))).toEqual(["Mån", "Tis", "Ons", "Tor", "Fre", "Lör", "Sön"]);
  });
});
