import { describe, expect, it } from "vitest";
import { elapsedSeconds, pauseCountdown, startCountdown } from "./timer";
import { timeHistory, timeHistoryLine } from "./timeHistory";
import { completeTask, emptyData, parkTask, type AppData, type Project } from "./valuegap";

const project = (id: string, title: string, areaId: string | undefined, steps: { title: string; minutes: number; spentSec?: number; done?: boolean }[]): Project => ({
  id, title, dump: `Secret dump about ${title}`, start: 0, horizon: 1, modular: true, paused: false, createdAt: "2026-11-01T08:00:00.000Z",
  context: "Secret context", ...(areaId ? { areaId } : {}),
  phases: [{ id: `${id}-ph`, title: "Phase 1 · Secret phase", tasks: steps.map((s, i) => ({
    id: `${id}-${i}`, title: s.title, minutes: s.minutes,
    ...(s.done === false ? {} : { done: true, doneAt: "2026-11-11T08:00:00.000Z" }), ...(s.spentSec ? { spentSec: s.spentSec } : {}),
  })) }],
});

const data: AppData = {
  ...emptyData,
  areas: [{ id: "writing", name: "Hemligt skrivande" }, { id: "other", name: "Annat" }],
  projects: [
    project("a", "Textserien Vinter", "writing", [{ title: "Putsa avsnitt tre", minutes: 5, spentSec: 16 * 60 }, { title: "Skriv ingress", minutes: 10, spentSec: 28 * 60 }]),
    project("b", "Bokföring", "other", [{ title: "Sortera kvitton", minutes: 5, spentSec: 5 * 60 }]),
  ],
  sessions: [{ id: "s1", date: "2026-11-05", title: "Textserien Vinter", minutes: 47, items: ["Putsa avsnitt tre"], ambitionId: "a" }],
  scratchpadBank: [{ id: "n", date: "2026-11-05", text: "Privat anteckning", ambitionId: "a" }],
};

describe("time history", () => {
  it("counts similar projects from the same area and rounds the numbers", () => {
    expect(timeHistory(data, "writing")).toEqual({
      scope: "area", projects: 1, steps: 2, stepMinutes: 20, stepRatio: 3,
      sessions: 1, sessionMinutes: 45, finished: 1, finishedHours: 1.5, finishedDays: 10,
    });
  });

  it("falls back to all projects when the area has nothing measured, and to nothing when no time is measured", () => {
    expect(timeHistory(data, "unknown")).toMatchObject({ scope: "all", projects: 2, steps: 3 });
    expect(timeHistory(data, null)).toMatchObject({ scope: "all" });
    const unmeasured = { ...emptyData, projects: [project("c", "Otajmat", undefined, [{ title: "Steg", minutes: 5 }])] };
    expect(timeHistory(unmeasured, null)).toBeNull();
  });

  it("the line sent to the AI holds numbers only: no names, steps, notes or areas", () => {
    const line = timeHistoryLine(timeHistory(data, "writing")!);
    expect(line).toContain("about 3 times the planned time");
    expect(line).toContain("about 1.5 hours");
    for (const secret of ["Textserien", "Vinter", "Putsa", "ingress", "Hemligt", "Privat", "Secret", "Bokföring", "2026"]) expect(line).not.toContain(secret);
  });

  it("focus time is added to the step when it is completed or left for later", () => {
    const open = { ...emptyData, projects: [project("d", "Nytt", undefined, [{ title: "Steg", minutes: 5, done: false }])] };
    const parked = parkTask(open.projects[0]!.phases[0]!.tasks[0]!, "", 120);
    expect(parked.spentSec).toBe(120);
    const again = { ...open, projects: [{ ...open.projects[0]!, phases: [{ ...open.projects[0]!.phases[0]!, tasks: [parked] }] }] };
    const done = completeTask(again, "d-0", "2026-12-26", "2026-12-26T10:00:00.000Z", 300);
    expect(done.projects[0]!.phases[0]!.tasks[0]).toMatchObject({ done: true, spentSec: 420 });
    expect(parkTask({ id: "x", title: "Otajmat", minutes: 5 }, "")).not.toHaveProperty("spentSec");
  });

  it("paused time is never counted as time spent", () => {
    const c = startCountdown(5, 0);
    expect(elapsedSeconds(5, c, 90_000)).toBe(90);
    expect(elapsedSeconds(5, pauseCountdown(c, 90_000), 500_000)).toBe(90);
    expect(elapsedSeconds(5, c, 900_000)).toBe(300);
  });
});
