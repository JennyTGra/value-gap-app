import { describe, expect, it } from "vitest";
import { parsePlanJson, parseRoutineSteps, PlanError } from "./openaiPlan";

const phase = (n: number) => ({ title: `P${n}`, steps: Array.from({ length: 9 }, (_, i) => ({ title: `s${i}`, minutes: 20 })) });

describe("parsePlanJson", () => {
  it("keeps exactly 4 phases and caps steps at 7", () => {
    const r = parsePlanJson(JSON.stringify({ phases: [phase(1), phase(2), phase(3), phase(4), phase(5)] }));
    expect(r.phases).toHaveLength(4);
    expect(r.phases[0]!.tasks).toHaveLength(7);
  });
  it("forces the first step to at most 5 minutes", () => {
    const r = parsePlanJson(JSON.stringify({ phases: [phase(1), phase(2), phase(3), phase(4)] }));
    expect(r.phases[0]!.tasks[0]!.minutes).toBe(5);
  });
  it("rejects invalid JSON", () => {
    expect(() => parsePlanJson("hej")).toThrow(PlanError);
  });
});

describe("parseRoutineSteps", () => {
  it("keeps at most 4 suggestions and does not cap a step at 5 minutes", () => {
    const steps = Array.from({ length: 6 }, (_, i) => ({ title: `${i + 1}. Steg ${i}`, minutes: 12 }));
    const r = parseRoutineSteps(JSON.stringify({ steps }));
    expect(r).toHaveLength(4);
    expect(r[0]).toBe("Steg 0 (12 min)");
  });
  it("rejects a reply without steps", () => {
    expect(() => parseRoutineSteps(JSON.stringify({ steps: [] }))).toThrow(PlanError);
  });
});
