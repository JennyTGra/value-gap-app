import { describe, it, expect } from "vitest";
import {
  generatePlan, todaysChoices, shouldTriggerPanic, closeDays, parkTask, finishTask, addReflection, emptyData,
  routineDueOn, routinesDue, sessionTracks, toggleRoutineStep, doneRoutineIds, completeTask, reopenTask, closeSession,
  suggestRoutineSteps, openingView, SESSION_LENGTHS, routineTrackId, isRoutineTrack, swapTasks, setRoutineStepNote, type Routine,
  todayOptions, projectMeta, priorityOf, routineChoices, areaContents, removeArea, type Project,
} from "./valuegap";

describe("valuegap", () => {
  it("parking keeps a step unfinished with its return note", () => {
    const parked = parkTask({ id: "step", title: "Rubrik", minutes: 5 }, "  Fortsätt vid stycke två  ");
    expect(parked.started).toBe(true);
    expect(parked.done).toBe(false);
    expect(parked.resumeNote).toBe("Fortsätt vid stycke två");
    expect(finishTask(parked, "2026-10-27")).toMatchObject({ done: true, started: false, resumeNote: "" });
  });
  it("reflection belongs to the completed ambition even with identical titles", () => {
    const first = { ...generatePlan("Samma titel", 0, 1, false), id: "first" };
    const second = { ...generatePlan("Samma titel", 0, 1, false), id: "second" };
    const data = { ...emptyData, projects: [first, second], activeId: "second" };
    const updated = addReflection(data, "first", "  En lärdom  ", "2026-10-27");
    expect(updated.scratchpadBank[0]).toMatchObject({ ambitionId: "first", text: "En lärdom", date: "2026-10-27" });
    expect(addReflection(data, "first", "   ", "2026-10-27").scratchpadBank).toHaveLength(0);
  });
  it("plan has exactly 4 phases with 2–3 steps plus a first micro-step", () => {
    const p = generatePlan("Skriva en bok", 0, 1, false);
    expect(p.phases).toHaveLength(4);
    p.phases.slice(1).forEach((ph) => expect(ph.tasks.length).toBeGreaterThanOrEqual(2));
    p.phases.slice(1).forEach((ph) => expect(ph.tasks.length).toBeLessThanOrEqual(3));
    expect(p.phases[0]!.tasks[0]!.title).toBe("Open the draft and write a single rough heading");
  });
  it("morning offers max 2 micro-steps", () => {
    expect(todaysChoices(generatePlan("x", 0, 1, false), "2026-10-14")).toHaveLength(2);
  });
  it("Panikspärren triggers at 2 active projects, not at 1 small one", () => {
    const small = generatePlan("a", 0, 0, false);
    small.phases[0]!.tasks.forEach((t, i) => (t.done = i > 0)); // 1 open step
    expect(shouldTriggerPanic([small])).toBe(false);
    expect(shouldTriggerPanic([small, generatePlan("b", 0, 0, false)])).toBe(true);
  });
  it("Panikspärren triggers when backlog exceeds 4 open steps", () => {
    expect(shouldTriggerPanic([generatePlan("a", 0, 1, false)])).toBe(false); // 4 open
    const p = generatePlan("a", 0, 1, false);
    p.phases[0]!.tasks.push({ id: "z", title: "extra", minutes: 5 });
    expect(shouldTriggerPanic([p])).toBe(true);
  });
  it("missed days are logged neutrally as OTHER_PRIORITIES", () => {
    const log = closeDays([{ date: "2026-10-11", status: "COMPLETED" }], "2026-10-11", "2026-10-14");
    expect(log.filter((e) => e.status === "OTHER_PRIORITIES").map((e) => e.date)).toEqual(["2026-10-12", "2026-10-13"]);
  });
});

describe("work sessions and routines", () => {
  const routine = (days: number[]): Routine => ({ id: "r", name: "Visa upp mig på sociala medier", days, steps: [{ id: "s1", title: "Skriv 3 meningar" }], createdAt: "2026-12-01" });
  const monday = "2026-12-14", tuesday = "2026-12-15", sunday = "2026-12-20";

  it("session lengths are 15, 25 and 45 minutes", () => {
    expect(SESSION_LENGTHS).toEqual([15, 25, 45]);
  });
  it("an every-day routine is due every day", () => {
    [monday, tuesday, sunday].forEach((d) => expect(routineDueOn(routine([]), d)).toBe(true));
  });
  it("a routine for Mån and Sön is due only those days", () => {
    const r = routine([0, 6]);
    expect(routineDueOn(r, monday)).toBe(true);
    expect(routineDueOn(r, tuesday)).toBe(false);
    expect(routineDueOn(r, sunday)).toBe(true);
    expect(routinesDue([r], tuesday)).toHaveLength(0);
  });
  it("project picker is needed only with more than one track", () => {
    const one = generatePlan("a", 0, 1, false);
    expect(sessionTracks([one], [], monday)).toHaveLength(1);
    expect(sessionTracks([one, { ...generatePlan("b", 0, 1, false), paused: true }], [], monday)).toHaveLength(1);
    const withRoutine = sessionTracks([one], [routine([])], monday);
    expect(withRoutine.map((t) => t.id)).toEqual([one.id, routineTrackId("r")]);
    expect(sessionTracks([one], [routine([1])], monday)).toHaveLength(1);
  });
  it("a routine step checked today is logged, can be undone and is open again tomorrow", () => {
    const checked = toggleRoutineStep({ ...emptyData, routines: [routine([])] }, "s1", "Skriv 3 meningar", monday);
    expect(doneRoutineIds(checked, monday)).toEqual(["s1"]);
    expect(checked.historyLog).toEqual([{ date: monday, status: "COMPLETED", taskName: "Skriv 3 meningar" }]);
    expect(doneRoutineIds(checked, tuesday)).toEqual([]);
    const undone = toggleRoutineStep(checked, "s1", "Skriv 3 meningar", monday);
    expect(doneRoutineIds(undone, monday)).toEqual([]);
    expect(undone.historyLog).toHaveLength(0);
  });
  it("a step checked off during a session is done and logged, and can be reopened", () => {
    const p = generatePlan("a", 0, 1, false);
    const id = p.phases[0]!.tasks[0]!.id;
    const done = completeTask({ ...emptyData, projects: [p] }, id, monday, "2026-12-14T10:00:00Z");
    expect(done.projects[0]!.phases[0]!.tasks[0]!.done).toBe(true);
    expect(done.historyLog).toEqual([{ date: monday, status: "COMPLETED", taskName: p.phases[0]!.tasks[0]!.title, ambitionId: p.id }]);
    const back = reopenTask(done, id, monday);
    expect(back.projects[0]!.phases[0]!.tasks[0]!.done).toBe(false);
    expect(back.historyLog).toHaveLength(0);
  });
  it("a closed session is saved; with nothing checked it still counts as showing up", () => {
    const empty = closeSession(emptyData, { date: monday, title: "Boken", minutes: 25, items: [], ambitionId: "p1" });
    expect(empty.sessions[0]).toMatchObject({ date: monday, title: "Boken", minutes: 25, items: [] });
    expect(empty.historyLog).toEqual([{ date: monday, status: "COMPLETED", taskName: "Showed up for 25 min – Boken", ambitionId: "p1" }]);
    const full = closeSession(emptyData, { date: monday, title: "Boken", minutes: 15, items: ["Rubrik"] });
    expect(full.sessions).toHaveLength(1);
    expect(full.historyLog).toHaveLength(0);
  });
  it("each routine due today is its own session track, named after the routine", () => {
    const other: Routine = { ...routine([]), id: "r2", name: "Kvällsrunda" };
    const tracks = sessionTracks([], [routine([]), other, { ...routine([1]), id: "r3", name: "Bara tisdagar" }], monday);
    expect(tracks.map((t) => t.title)).toEqual(["Visa upp mig på sociala medier", "Kvällsrunda"]);
    expect(tracks.every((t) => isRoutineTrack(t.id))).toBe(true);
  });
  it("swapping today's two steps keeps the new order", () => {
    const p = generatePlan("a", 0, 1, false);
    const [a, b] = todaysChoices(p, monday);
    const swapped = swapTasks({ ...emptyData, projects: [p] }, a!.id, b!.id);
    expect(todaysChoices(swapped.projects[0], monday).map((t) => t.id)).toEqual([b!.id, a!.id]);
    expect(swapped.projects[0]!.phases[0]!.tasks).toHaveLength(p.phases[0]!.tasks.length);
  });
  it("a note is kept on the routine step it was written for", () => {
    const d = setRoutineStepNote({ ...emptyData, routines: [routine([])] }, "r", "s1", "  Fortsätt vid bild två  ");
    expect(d.routines[0]!.steps[0]).toMatchObject({ id: "s1", note: "Fortsätt vid bild två" });
  });
  it("fallback suggestions give 3–4 steps for any routine name", () => {
    ["Visa upp mig på sociala medier", "Promenad", "Något helt annat", ""].forEach((n) => {
      const steps = suggestRoutineSteps(n);
      expect(steps.length).toBeGreaterThanOrEqual(3);
      expect(steps.length).toBeLessThanOrEqual(4);
    });
  });
  it("routine suggestions carry no time limit", () => {
    ["Visa upp mig på sociala medier", "Promenad", "Skriva dagbok", "Plugga", "Något helt annat"].forEach((n) => {
      suggestRoutineSteps(n).forEach((step) => expect(step).not.toMatch(/\bmin\b/));
    });
  });
});

describe("opening view", () => {
  it("opens today's view when a project or a routine exists, otherwise the intake", () => {
    const routine: Routine = { id: "r", name: "Morgon", days: [], steps: [], createdAt: "2026-12-14" };
    expect(openingView(emptyData)).toBe("INTAKE");
    expect(openingView({ projects: [], routines: [routine] })).toBe("GATEWAY");
    expect(openingView({ projects: [generatePlan("Skriv en bok", 0, 1, true)], routines: [] })).toBe("GATEWAY");
  });
});

describe("areas and today's 2-second choice", () => {
  const today = "2026-12-14";
  const proj = (id: string, patch: Partial<Project> = {}): Project => ({ ...generatePlan(id, 0, 1, false), id, title: id, ...patch });
  const rout = (id: string, patch: Partial<Routine> = {}): Routine => ({ id, name: id, days: [], steps: [{ id: id + "1", title: "ett" }, { id: id + "2", title: "två" }, { id: id + "3", title: "tre" }], createdAt: today, ...patch });
  const base = { ...emptyData, areas: [{ id: "a1", name: "Studier" }] };

  it("a card shows the phase and days left, never a priority score or a passed date", () => {
    expect(projectMeta(proj("p", { priority: 10, deadline: "2026-12-19" }), today)).toBe("Phase 1 of 4 · 5 days left");
    expect(projectMeta(proj("p", { priority: 10, deadline: "2026-12-01" }), today)).toBe("Phase 1 of 4");
    expect(priorityOf(proj("p", { context: "Drivkraft: x · Prioritet: 7/10 · Fallgrop: y" }))).toBe(7);
    expect(priorityOf(proj("p", { context: "Drive: x · Priority: 6/10 · Pitfall: y" }))).toBe(6);
  });
  it("shows at most four cards, highest priority first, then the nearest date", () => {
    const projects = [proj("low", { priority: 2 }), proj("far", { priority: 9, deadline: "2027-03-01" }), proj("near", { priority: 9, deadline: "2026-12-20" }), proj("mid", { priority: 5 }), proj("rest", { priority: 10, paused: true })];
    const { shown, more } = todayOptions({ ...base, projects, routines: [rout("r")] }, today);
    expect(shown).toHaveLength(4);
    expect(shown.map((o) => o.title)).toEqual(["near", "far", "mid", "r"]);
    expect(more.map((o) => o.title)).toEqual(["low"]);
    expect(shown[3]).toMatchObject({ kind: "routine", meta: "Today" });
  });
  it("cards carry the area name, and a routine finished today is no longer offered", () => {
    const d = { ...base, projects: [proj("p", { areaId: "a1" })], routines: [rout("r", { areaId: "a1" })] };
    expect(todayOptions(d, today).shown.map((o) => o.area)).toEqual(["Studier", "Studier"]);
    const done = { ...d, routineDone: { date: today, ids: ["r1", "r2", "r3"] } };
    expect(todayOptions(done, today).shown.map((o) => o.title)).toEqual(["p"]);
  });
  it("a chosen routine reveals at most two open steps", () => {
    expect(routineChoices(rout("r"), ["r1"]).map((s) => s.id)).toEqual(["r2", "r3"]);
    expect(routineChoices(rout("r"), [])).toHaveLength(2);
  });
  it("an area separates projects from routines and archives finished projects", () => {
    const finished = proj("klar", { areaId: "a1" });
    finished.phases.forEach((ph) => ph.tasks.forEach((t) => (t.done = true)));
    const d = { ...base, projects: [proj("p", { areaId: "a1" }), finished, proj("fri")], routines: [rout("r", { areaId: "a1" })] };
    const inside = areaContents(d, "a1");
    expect(inside.active.map((p) => p.id)).toEqual(["p"]);
    expect(inside.archived.map((p) => p.id)).toEqual(["klar"]);
    expect(inside.routines.map((r) => r.id)).toEqual(["r"]);
    expect(areaContents(d, null).active.map((p) => p.id)).toEqual(["fri"]);
  });
  it("removing an area keeps its projects and routines, without the label", () => {
    const d = removeArea({ ...base, projects: [proj("p", { areaId: "a1" })], routines: [rout("r", { areaId: "a1" })] }, "a1");
    expect(d.areas).toHaveLength(0);
    expect(d.projects).toHaveLength(1);
    expect(d.routines).toHaveLength(1);
    expect(d.projects[0]!.areaId).toBeUndefined();
    expect(d.routines[0]!.areaId).toBeUndefined();
  });
});

import { cleanLinks, linkLabel, linksToOpen, normalizeLink, moveStep, overviewGroups, removeProject, greetingOf, GREETINGS, beginTask, logEffort, effortLog, saveTool, dropTool, inLibrary, addFromLibrary } from "./valuegap";

describe("work tools on projects and routines", () => {
  it("accepts web addresses and app addresses such as obsidian://", () => {
    expect(normalizeLink(" https://notion.so/sida ")).toBe("https://notion.so/sida");
    expect(normalizeLink("obsidian://open?vault=Mitt valv&file=Projekt X")).toBe("obsidian://open?vault=Mitt%20valv&file=Projekt%20X");
    expect(normalizeLink("notion.so/sida")).toBe("https://notion.so/sida");
  });
  it("turns away text that is not a link, and addresses that run code", () => {
    expect(normalizeLink("min anteckning")).toBeNull();
    expect(normalizeLink("")).toBeNull();
    expect(normalizeLink("javascript:alert(1)")).toBeNull();
  });
  it("names a link after its tool, otherwise after the site", () => {
    expect(linkLabel("obsidian://open?vault=A")).toBe("Obsidian");
    expect(linkLabel("https://www.notion.so/x")).toBe("Notion");
    expect(linkLabel("https://www.example.se/x")).toBe("example.se");
  });
  it("opens every tool when you begin, unless that is switched off", () => {
    const links = [{ id: "1", title: "", url: "notion.so/x" }, { id: "2", title: "Valv", url: "obsidian://open?vault=A" }, { id: "3", title: "Trasig", url: "inte en länk" }];
    expect(linksToOpen({ links }).map((l) => l.title)).toEqual(["Notion", "Valv"]);
    expect(linksToOpen({ links, autoOpenLinks: false })).toEqual([]);
    expect(linksToOpen(undefined)).toEqual([]);
    expect(cleanLinks(links)).toHaveLength(2);
  });
  it("does not reopen a tool that is already open when you move on to the next step", () => {
    const links = [{ id: "1", title: "Notion", url: "https://notion.so/x" }, { id: "2", title: "Valv", url: "obsidian://open?vault=A" }];
    expect(linksToOpen({ links }, ["https://notion.so/x"]).map((l) => l.title)).toEqual(["Valv"]);
    expect(linksToOpen({ links }, links.map((l) => l.url))).toEqual([]);
  });
});

describe("test feedback: moving steps, finished projects and the importance question", () => {
  const step = (id: string) => ({ id, title: id, minutes: 5 });
  const phases = [{ id: "p1", title: "Phase 1 · A", tasks: [step("a"), step("b"), step("c")] }, { id: "p2", title: "Phase 2 · B", tasks: [step("d")] }, { id: "p3", title: "Phase 3 · C", tasks: [] }];
  const order = (ps: typeof phases) => ps.map((ph) => ph.tasks.map((t) => t.id).join(""));

  it("reorders a step within its phase", () => {
    expect(order(moveStep(phases, "c", "p1", 0))).toEqual(["cab", "d", ""]);
    expect(order(moveStep(phases, "a", "p1", 3))).toEqual(["bca", "d", ""]);
    expect(order(moveStep(phases, "a", "p1", 2))).toEqual(["bac", "d", ""]);
    expect(order(moveStep(phases, "b", "p1", 1))).toEqual(["abc", "d", ""]);
  });
  it("moves a step to an exact place in another phase, also an empty one, and never loses or copies a step", () => {
    expect(order(moveStep(phases, "b", "p2", 0))).toEqual(["ac", "bd", ""]);
    expect(order(moveStep(phases, "b", "p2", 1))).toEqual(["ac", "db", ""]);
    expect(order(moveStep(phases, "d", "p3", 0))).toEqual(["abc", "", "d"]);
    expect(moveStep(phases, "missing", "p2", 0)).toBe(phases);
    expect(moveStep(phases, "a", "nowhere", 0)).toBe(phases);
  });
  it("sorts the overview into active, paused, completed and archived, and deletes a project without touching the history", () => {
    const plan = (id: string, patch: Partial<Project> = {}): Project => ({ ...generatePlan(id, 0, 1, false), id, title: id, ...patch });
    const done = (id: string, patch: Partial<Project> = {}) => { const p = plan(id, patch); return { ...p, phases: p.phases.map((ph) => ({ ...ph, tasks: ph.tasks.map((t) => ({ ...t, done: true })) })) }; };
    const projects = [plan("on"), plan("off", { paused: true }), done("klar"), done("undan", { archived: true })];
    const g = overviewGroups(projects);
    expect([g.active, g.paused, g.finished, g.archived].map((l) => l.map((p) => p.id))).toEqual([["on"], ["off"], ["klar"], ["undan"]]);
    const d = { ...emptyData, projects, activeId: "klar", historyLog: [{ date: "2026-12-14", status: "COMPLETED" as const, taskName: "x", ambitionId: "klar" }] };
    const after = removeProject(d, "klar");
    expect(after.projects.map((p) => p.id)).toEqual(["on", "off", "undan"]);
    expect(after.activeId).toBeNull();
    expect(after.historyLog).toHaveLength(1);
  });
  it("a step is marked as started the moment it is opened", () => {
    expect(beginTask({ id: "s", title: "Skriv", minutes: 5 }).started).toBe(true);
    expect(beginTask({ id: "s", title: "Skriv", minutes: 5, done: true }).started).toBeUndefined();
  });
  it("logs the effort on a step that was not finished: the step stays open and the minutes count", () => {
    const p = generatePlan("Textserien", 0, 1, false);
    const step = p.phases[0]!.tasks[0]!;
    const after = logEffort({ ...emptyData, projects: [p] }, step.id, " mitt i stycke tre ", 25 * 60, "2026-12-28");
    const kept = after.projects[0]!.phases[0]!.tasks[0]!;
    expect(kept).toMatchObject({ done: false, started: true, resumeNote: "mitt i stycke tre", spentSec: 1500 });
    expect(after.historyLog).toEqual([{ date: "2026-12-28", status: "COMPLETED", taskName: `Worked 25 min on ${step.title}`, ambitionId: p.id }]);
    expect(effortLog("Skriv", 12)).toBe("Worked 12 min on Skriv");
    // Less than a minute keeps the step open without a line in the log.
    expect(logEffort({ ...emptyData, projects: [p] }, step.id, "", 20, "2026-12-28").historyLog).toEqual([]);
  });
  it("any step can be checked off, not only the next one in line", () => {
    const p = generatePlan("Boken", 0, 1, false);
    const late = p.phases[2]!.tasks[1]!;
    const after = completeTask({ ...emptyData, projects: [p] }, late.id, "2026-12-28", "2026-12-28T10:00:00Z");
    expect(after.projects[0]!.phases[2]!.tasks[1]!.done).toBe(true);
    expect(after.projects[0]!.phases[0]!.tasks.every((t) => !t.done)).toBe(true);
    expect(after.historyLog.at(-1)).toMatchObject({ taskName: late.title, ambitionId: p.id });
  });
  it("keeps the user's own tools once each and adds one to a project with a single click", () => {
    const notion = { id: "a", title: "Notion", url: "https://notion.so/x" };
    const tools = saveTool(saveTool([], notion), { ...notion, id: "b" });
    expect(tools.map((t) => t.url)).toEqual(["https://notion.so/x"]);
    expect(inLibrary(tools, notion.url)).toBe(true);
    expect(saveTool(tools, { id: "c", title: "", url: "javascript:alert(1)" })).toBe(tools);
    const links = addFromLibrary([], tools[0]!);
    expect(links).toMatchObject([{ title: "Notion", url: "https://notion.so/x" }]);
    expect(addFromLibrary(links, tools[0]!)).toBe(links);
    expect(dropTool(tools, notion.url)).toEqual([]);
  });
  it("greets with the user's own words, or the first suggestion until they choose", () => {
    expect(greetingOf({ greeting: null })).toBe(GREETINGS[0]);
    expect(greetingOf({ greeting: "  " })).toBe(GREETINGS[0]);
    expect(greetingOf({ greeting: "Hej Jenny" })).toBe("Hej Jenny");
  });
});
