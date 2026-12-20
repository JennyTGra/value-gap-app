import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setLang } from "@/lib/i18n";
import { PlanError } from "@/lib/openaiPlan";
import { sv } from "@/lib/sv";
import {
  LAB_AREAS, LAB_BANDWIDTH, LAB_PITFALLS, LAB_STORAGE, clearLab, editLabStep, emptyLab, intakeReady, labUserPrompt, loadLab,
  ownership, parseLabPlan, saveLab, templateLabPlan, type LabIntake,
} from "./lab";
import { labSystemPrompt } from "./prompts";

const steps = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, text: `step ${i}`, estimated_minutes: 20, technique_tag: "Active Recall" }));
const phase = (n: number) => ({ phase_number: n, phase_name: `Phase ${n}: P${n}`, guideline: "g", micro_steps: steps(5) });
const answer = (phases: unknown[]) => JSON.stringify({ title: "Stats", planning_logic_summary: "s", bandwidth_calibration: "c", phases, if_then_trigger: "If a, then b.", guardrail_or_recalibration: "gr" });
const intake: LabIntake = { area: "essay", goal: "Paper on remote work", state: "Topic but no outline", bandwidth: 0, deadline: "2027-01-15", pitfall: 0, priority: 8, micro: "" };

describe("Planning Lab plan rules", () => {
  it("keeps exactly 4 phases, at most 3 small steps in phase 1 and 2 in the later phases", () => {
    const plan = parseLabPlan(answer([1, 2, 3, 4, 5].map(phase)), "exam");
    expect(plan.phases).toHaveLength(4);
    expect(plan.phases.map((p) => p.steps.length)).toEqual([3, 2, 2, 2]);
    expect(plan.phases[0]!.steps.every((s) => s.minutes <= 5)).toBe(true);
    expect(plan.phases[1]!.steps[0]!.minutes).toBe(20);
    expect(plan.phases[0]!.name).toBe("P1");
    expect(plan.trigger).toBe("If a, then b.");
    expect(plan.guardrail).toBe("gr");
  });
  it("leaves every step unowned until the user ticks it", () => {
    const plan = parseLabPlan(answer([1, 2, 3, 4].map(phase)), "exam");
    expect(ownership(plan)).toEqual({ owned: 0, total: 9 });
    const id = plan.phases[0]!.steps[0]!.id;
    const next = editLabStep(plan, id, { owned: true, text: "My own words" });
    expect(ownership(next)).toEqual({ owned: 1, total: 9 });
    expect(next.phases[0]!.steps[0]!.text).toBe("My own words");
  });
  it("rejects a plan with fewer than 4 phases, an empty phase or invalid JSON", () => {
    expect(() => parseLabPlan(answer([1, 2, 3].map(phase)), "exam")).toThrow(PlanError);
    expect(() => parseLabPlan(answer([phase(1), phase(2), phase(3), { phase_name: "x", micro_steps: [] }]), "exam")).toThrow(PlanError);
    expect(() => parseLabPlan("hello", "exam")).toThrow(PlanError);
  });
});

describe("Planning Lab intake", () => {
  afterEach(() => setLang("en"));

  it("needs area, goal, bandwidth, pitfall and priority; the rest is optional", () => {
    expect(intakeReady(intake)).toBe(true);
    expect(intakeReady({ ...intake, state: "", deadline: "", micro: "" })).toBe(true);
    expect(intakeReady({ ...intake, area: null })).toBe(false);
    expect(intakeReady({ ...intake, bandwidth: null })).toBe(false);
    expect(intakeReady({ ...intake, pitfall: null })).toBe(false);
    expect(intakeReady({ ...intake, priority: null })).toBe(false);
  });
  it("tells the AI today's date, the target date, bandwidth, current state, pitfall and priority", () => {
    const text = labUserPrompt({ ...intake, micro: "Open the document" }, "2026-12-20");
    expect(text).toContain("Today's date: 2026-12-20");
    expect(text).toContain("Target date: 2027-01-15 (26 days from today)");
    expect(text).toContain("under 15 minutes a day");
    expect(text).toContain("Topic but no outline");
    expect(text).toContain("Perfectionism");
    expect(text).toContain("Priority: 8/10");
    expect(text).toContain("Open the document");
  });
  it("picks the engine for the chosen area and always sends the shared schema", () => {
    expect(labSystemPrompt("exam")).toContain("EXAM PREPARATION");
    expect(labSystemPrompt("exam")).toContain("NEVER suggest passive methods");
    expect(labSystemPrompt("essay")).toContain("SRSD");
    expect(labSystemPrompt("venture")).toContain("affordable loss");
    for (const a of LAB_AREAS) {
      expect(labSystemPrompt(a.id)).toContain("guardrail_or_recalibration");
      expect(labSystemPrompt(a.id)).toContain("bandwidth_calibration");
    }
  });
  it("gives the built-in plan 4 phases, two phase-1 steps for a short day and three otherwise", () => {
    for (const a of LAB_AREAS) {
      const short = templateLabPlan({ ...intake, area: a.id, bandwidth: 0 });
      expect(short.phases).toHaveLength(4);
      expect(short.phases[0]!.steps).toHaveLength(2);
      expect(short.phases[0]!.steps.every((s) => s.minutes <= 5)).toBe(true);
      expect(templateLabPlan({ ...intake, area: a.id, bandwidth: 1 }).phases[0]!.steps).toHaveLength(3);
    }
  });
  it("puts the user's own first micro-step first", () => {
    const plan = templateLabPlan({ ...intake, bandwidth: 1, micro: " Open the document " });
    expect(plan.phases[0]!.steps[0]!.text).toBe("Open the document");
    expect(plan.phases[0]!.steps).toHaveLength(3);
  });
  it("has a Swedish line for every choice and writes the built-in plan in the chosen language", () => {
    const keys = [...LAB_BANDWIDTH, ...Object.values(LAB_PITFALLS).flat(), ...LAB_AREAS.flatMap((a) => [a.label, a.sub])];
    expect(keys.filter((k) => !(k in sv))).toEqual([]);
    setLang("sv");
    const swedish = new Set(Object.values(sv));
    for (const a of LAB_AREAS) {
      const plan = templateLabPlan({ ...intake, area: a.id, bandwidth: 1 });
      plan.phases.forEach((ph) => { expect(swedish.has(ph.name)).toBe(true); ph.steps.forEach((s) => expect(swedish.has(s.text)).toBe(true)); });
      expect(swedish.has(plan.trigger)).toBe(true);
    }
  });
});

describe("Planning Lab isolation", () => {
  beforeEach(() => localStorage.clear());

  it("saves only under its own key and restores the state after a reload", () => {
    const state = { step: 3, intake, plan: templateLabPlan(intake) };
    saveLab(state);
    expect(Object.keys(localStorage)).toEqual([LAB_STORAGE]);
    expect(LAB_STORAGE).toBe("ypper_lab_state");
    expect(loadLab()).toEqual(state);
  });
  it("clears back to an empty sheet", () => {
    saveLab({ step: 3, intake, plan: templateLabPlan(intake) });
    clearLab();
    expect(localStorage.getItem(LAB_STORAGE)).toBeNull();
    expect(loadLab()).toEqual(emptyLab());
  });
  it("starts empty when the saved state is broken", () => {
    localStorage.setItem(LAB_STORAGE, "{not json");
    expect(loadLab()).toEqual(emptyLab());
  });
  it("never imports the app's database or its sync", () => {
    const files = [...readdirSync("src/lib/lab").filter((f) => !f.includes(".test.")).map((f) => `src/lib/lab/${f}`), "src/components/PlanningLab.tsx"];
    for (const f of files) expect(readFileSync(f, "utf8")).not.toMatch(/lib\/db(Sync)?["']|from ["']dexie/);
  });
});
