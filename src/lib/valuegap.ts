import { tr } from "./i18n";

export type Task = { id: string; title: string; minutes: number; done?: boolean; doneAt?: string; deferUntil?: string; started?: boolean; resumeNote?: string; /** Seconds actually spent on the step in focus sessions. */ spentSec?: number };
export type Phase = { id: string; title: string; tasks: Task[] };

/** A work tool: a web page or an app address such as obsidian://… */
export type ResourceLink = { id: string; title: string; url: string };

export type Project = {
  id: string;
  title: string;
  dump: string;
  start: number; // 0 noll/omstart, 1 mitt i, 2 nära mål
  horizon: number; // 0 sprint, 1 period, 2 öppet
  modular: boolean;
  phases: Phase[];
  paused: boolean;
  createdAt: string;
  deadline?: string | null;
  budget?: string | undefined;
  context?: string;
  areaId?: string | undefined;
  priority?: number | undefined; // 1–10 from the intake
  links?: ResourceLink[] | undefined;
  autoOpenLinks?: boolean | undefined; // off only when the user switched it off
  archived?: boolean | undefined; // a finished project put away by the user
  reflection?: string | undefined; // a short look back, written when the project is finished
};

export type AppState = "INTAKE" | "GATEWAY" | "ACTIVE_FOCUS" | "COMPLETION_REST";
export type LogStatus = "COMPLETED" | "OTHER_PRIORITIES" | "RECOVERY";
export type LogEntry = { date: string; status: LogStatus; taskName?: string; ambitionId?: string | undefined };

/** days: empty = every day, otherwise weekday indexes with 0 = Monday … 6 = Sunday. */
export type Routine = {
  id: string; name: string; days: number[]; steps: { id: string; title: string; note?: string }[]; createdAt: string;
  areaId?: string | undefined;
  links?: ResourceLink[] | undefined; autoOpenLinks?: boolean | undefined;
  /** Strategy written in the strategic intake; every line was approved by the user. */
  purpose?: string | undefined; milestone?: string | undefined;
  principles?: string[] | undefined; noGos?: string[] | undefined; trigger?: string | undefined;
};
export type Area = { id: string; name: string };
export type SessionLog = { id: string; date: string; title: string; minutes: number; items: string[]; ambitionId?: string | undefined };

export type AppData = {
  projects: Project[];
  activeId: string | null;
  appState: AppState;
  historyLog: LogEntry[];
  scratchpad: string;
  scratchpadBank: { id: string; date: string; text: string; project?: string | undefined; ambitionId?: string | undefined }[];
  ideas: { id: string; text: string; date: string }[];
  snoozeUntil: number | null;
  lastOpenDate: string | null;
  focusTaskId: string | null;
  completionProjectId: string | null;
  routines: Routine[];
  sessions: SessionLog[];
  routineDone: { date: string; ids: string[] };
  areas: Area[];
  /** The line that meets the user in today's view; null until they have chosen one. */
  greeting: string | null;
  /** The user's own library of recurring apps and links, added to a project with one click. */
  tools: ResourceLink[];
};

export const STORAGE_KEY = "valuegap.v2";

export const emptyData: AppData = {
  projects: [],
  activeId: null,
  appState: "INTAKE",
  historyLog: [],
  scratchpad: "",
  scratchpadBank: [],
  ideas: [],
  snoozeUntil: null,
  lastOpenDate: null,
  focusTaskId: null,
  completionProjectId: null,
  routines: [],
  sessions: [],
  routineDone: { date: "", ids: [] },
  areas: [],
  greeting: null,
  tools: [],
};

export const QUESTIONS = {
  start: ["Starting from scratch / restart", "In the middle – already started", "Near the finish line"],
  horizon: ["Quick sprint (< 4 weeks)", "Focused period (1–3 months)", "No fixed deadline (open flow)"],
  modular: ["Modular, self-contained parts", "Sequential chain"],
  deadline: ["Yes – choose a date", "No"],
  budget: ["Under 2 hours/week", "2–5 hours/week", "5–10 hours/week", "A while every day"],
};

export const uid = () => Math.random().toString(36).slice(2, 9);

const PLANS: { title: string; tasks: string[] }[][] = [
  [
    { title: "Clarity", tasks: ["Write one sentence about why this matters", "List three things that must be included", "Cross out one thing you deliberately leave out"] },
    { title: "Sketch", tasks: ["Draw a rough sketch on paper", "Gather loose notes in one place", "Write the heading of the first part"] },
    { title: "Build", tasks: ["Make the smallest working piece", "Connect two parts", "Try the flow yourself once"] },
    { title: "Release", tasks: ["Write three honest sentences about what it is", "Show it to one person", "Note one thing you learned"] },
  ],
  [
    { title: "Overview", tasks: ["Open what you have and read through it at a calm pace", "Mark what already works", "Write down the next natural step"] },
    { title: "Deepen", tasks: ["Keep working on the weakest part", "Remove one thing that isn't needed", "Ask someone for a short reaction"] },
    { title: "Finish", tasks: ["Polish one section", "Fix what chafes the most", "Read through the whole thing once"] },
    { title: "Release", tasks: ["Choose a channel to share in", "Publish — good enough is good enough", "Write a grateful line to yourself"] },
  ],
  [
    { title: "Take stock", tasks: ["List what remains", "Cross out what isn't necessary", "Choose the most important remaining piece"] },
    { title: "Final polish", tasks: ["Make the last adjustment", "Check one detail", "Read through with fresh eyes"] },
    { title: "Launch", tasks: ["Prepare a short presentation", "Share with a first recipient", "Publish"] },
    { title: "Rest & reflect", tasks: ["Write what went well", "Note one lesson", "Take a deliberate break"] },
  ],
];

export const FIRST_STEPS = [
  "Open the draft and write a single rough heading",
  "Open the file and read just the first paragraph",
  "Write down the one thing that remains, in one sentence",
];

export function titleFromDump(dump: string) {
  const first = dump.trim().split(/[\n.!?]/)[0]?.trim() ?? "";
  return first.length > 70 ? first.slice(0, 67).trimEnd() + "…" : first || tr("My project");
}

export function generatePlan(dump: string, start: number, horizon: number, modular: boolean): Project {
   const tpl = PLANS[start] ?? PLANS[0] ?? [];
  const perPhase = horizon === 0 ? 2 : 3;
  const phases: Phase[] = tpl.map((p, pi) => {
    let titles = p.tasks.slice(0, perPhase).map((x) => tr(x));
    if (modular && pi === 2) titles = titles.map((title, i) => (i === 0 ? tr("Choose a self-contained part: ") + title.toLowerCase() : title));
    if (pi === 0) titles = [tr(FIRST_STEPS[start] ?? FIRST_STEPS[0] ?? "Write a heading"), ...titles].slice(0, perPhase + 1);
    return { id: uid(), title: `Phase ${pi + 1} · ${tr(p.title)}`, tasks: titles.map((title) => ({ id: uid(), title, minutes: 5 })) };
  });
  return {
    id: uid(), title: titleFromDump(dump), dump, start, horizon, modular, phases, paused: false,
    createdAt: new Date().toISOString(),
  };
}

export function currentPhaseIndex(p: Project) {
  const i = p.phases.findIndex((ph) => ph.tasks.some((t) => !t.done));
  return i === -1 ? p.phases.length : i;
}

/** Add focus time to a step. Time is only ever added, and nothing is stored for a step that was never timed. */
export function addSpent(task: Task, seconds: number): Task {
  return seconds > 0 ? { ...task, spentSec: (task.spentSec ?? 0) + Math.round(seconds) } : task;
}

/** A step counts as started the moment it is opened, so today's view shows it right away. */
export function beginTask(task: Task): Task {
  return task.done || task.started ? task : { ...task, started: true };
}

export function parkTask(task: Task, note: string, spentSec = 0): Task {
  return addSpent({ ...task, started: true, resumeNote: note.trim(), done: false }, spentSec);
}

export function finishTask(task: Task, doneAt: string, spentSec = 0): Task {
  return addSpent({ ...task, done: true, doneAt, started: false, resumeNote: "" }, spentSec);
}

/** The work-log line for time given to a step that is not finished yet. */
export function effortLog(title: string, minutes: number) {
  return tr("Worked {minutes} min on {title}", { minutes, title });
}

/**
 * Stop on a step without finishing it: the step stays open as started, the time is kept on it,
 * and a sitting of at least a minute is written to the work log. Effort counts, done or not.
 */
export function logEffort(d: AppData, taskId: string, note: string, spentSec: number, today: string): AppData {
  const owner = d.projects.find((p) => p.phases.some((ph) => ph.tasks.some((t) => t.id === taskId && !t.done)));
  if (!owner) return d;
  const title = owner.phases.flatMap((ph) => ph.tasks).find((t) => t.id === taskId)?.title ?? "";
  const minutes = Math.round(Math.max(0, spentSec) / 60);
  const projects = d.projects.map((p) => p.id !== owner.id ? p : { ...p, phases: p.phases.map((ph) => ({ ...ph, tasks: ph.tasks.map((t) => (t.id === taskId ? parkTask(t, note, spentSec) : t)) })) });
  const historyLog: LogEntry[] = minutes >= 1 ? [...d.historyLog, { date: today, status: "COMPLETED", taskName: effortLog(title, minutes), ambitionId: owner.id }] : d.historyLog;
  return { ...d, projects, historyLog };
}

export function addReflection(data: AppData, ambitionId: string | null, text: string, date: string): AppData {
  const project = data.projects.find((p) => p.id === ambitionId);
  if (!project || !text.trim()) return data;
  return { ...data, scratchpadBank: [{ id: uid(), date, text: text.trim(), ambitionId: project.id, project: project.title }, ...data.scratchpadBank] };
}

/** Strictly max 2 open micro-steps from the current phase, skipping ones moved to a later day. */
export function todaysChoices(p: Project | undefined, today: string): Task[] {
  if (!p) return [];
  const out: Task[] = [];
  for (const ph of p.phases.slice(currentPhaseIndex(p))) {
    for (const t of ph.tasks) {
      if (out.length >= 2) return out;
      if (!t.done && !(t.deferUntil && t.deferUntil > today)) out.push(t);
    }
    if (out.length) return out; // stay within the current phase
  }
  return out;
}

export function openCount(projects: Project[]) {
  return projects.filter((p) => !p.paused).reduce((n, p) => {
    const ph = p.phases[currentPhaseIndex(p)];
    return n + (ph ? ph.tasks.filter((t) => !t.done).length : 0);
  }, 0);
}

/** The panic guard: trigger before a new ambition when ≥2 active projects or >4 open steps. */
export function shouldTriggerPanic(projects: Project[]) {
  const active = projects.filter((p) => !p.paused && currentPhaseIndex(p) < p.phases.length);
  return active.length >= 2 || openCount(active) > 4;
}

export function phasesActivated(projects: Project[]) {
  return projects.reduce((n, p) => n + p.phases.filter((ph) => ph.tasks.some((t) => t.done)).length, 0);
}

export function todayKey(d = new Date()) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}

function addDays(key: string, n: number) {
  const d = new Date(key + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export { addDays };

/** Midnight close: every past day since last open without an entry becomes OTHER_PRIORITIES. */
/** The view a new visit or a new day opens in: today's view once anything exists, otherwise the intake. */
export function openingView(d: Pick<AppData, "projects" | "routines">): AppState {
  return d.projects.length || d.routines.length ? "GATEWAY" : "INTAKE";
}

export function closeDays(log: LogEntry[], lastOpen: string | null, today: string): LogEntry[] {
  if (!lastOpen || lastOpen >= today) return log;
  const out = [...log];
  for (let d = lastOpen; d < today; d = addDays(d, 1)) {
    if (!out.some((e) => e.date === d)) out.push({ date: d, status: "OTHER_PRIORITIES" });
  }
  return out;
}

/* ---------------- Work sessions & routines ---------------- */
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const SESSION_LENGTHS = [15, 25, 45];
const ROUTINE_TRACK_PREFIX = "routine:";
export const routineTrackId = (routineId: string) => ROUTINE_TRACK_PREFIX + routineId;
export const isRoutineTrack = (trackId: string) => trackId.startsWith(ROUTINE_TRACK_PREFIX);

export function weekdayIndex(key: string) {
  return (new Date(key + "T12:00:00Z").getUTCDay() + 6) % 7;
}

export function routineDueOn(r: Routine, key: string) {
  return r.days.length === 0 || r.days.includes(weekdayIndex(key));
}

export function routinesDue(routines: Routine[], key: string) {
  return routines.filter((r) => r.steps.length > 0 && routineDueOn(r, key));
}

export function doneRoutineIds(d: AppData, today: string) {
  return d.routineDone.date === today ? d.routineDone.ids : [];
}

/** What a work session can be about: every active project, plus each of today's routines by its own name. */
export function sessionTracks(projects: Project[], routines: Routine[], today: string) {
  const tracks = projects.filter((p) => !p.paused && currentPhaseIndex(p) < p.phases.length).map((p) => ({ id: p.id, title: p.title }));
  routinesDue(routines, today).forEach((r) => tracks.push({ id: routineTrackId(r.id), title: r.name }));
  return tracks;
}

function dropLastLog(log: LogEntry[], match: (e: LogEntry) => boolean) {
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (e && match(e)) return [...log.slice(0, i), ...log.slice(i + 1)];
  }
  return log;
}

/** Finish a micro-step, log it, and wake the first resting project when its ambition is done. */
export function completeTask(d: AppData, taskId: string, today: string, doneAt: string, spentSec = 0): AppData {
  const owner = d.projects.find((p) => p.phases.some((ph) => ph.tasks.some((t) => t.id === taskId && !t.done)));
  if (!owner) return d;
  const title = owner.phases.flatMap((ph) => ph.tasks).find((t) => t.id === taskId)?.title ?? "";
  let projects = d.projects.map((p) => p.id !== owner.id ? p : { ...p, phases: p.phases.map((ph) => ({ ...ph, tasks: ph.tasks.map((t) => (t.id === taskId ? finishTask(t, doneAt, spentSec) : t)) })) });
  const after = projects.find((p) => p.id === owner.id);
  if (!owner.paused && after && currentPhaseIndex(after) >= after.phases.length) {
    const rest = projects.find((p) => p.paused);
    if (rest) projects = projects.map((p) => (p.id === rest.id ? { ...p, paused: false } : p));
  }
  return { ...d, projects, historyLog: [...d.historyLog, { date: today, status: "COMPLETED", taskName: title, ambitionId: owner.id }] };
}

/** Undo a check-off made by mistake: the step is open again and today's log line is removed. */
export function reopenTask(d: AppData, taskId: string, today: string): AppData {
  const owner = d.projects.find((p) => p.phases.some((ph) => ph.tasks.some((t) => t.id === taskId && t.done)));
  if (!owner) return d;
  let title = "";
  const projects = d.projects.map((p) => p.id !== owner.id ? p : { ...p, phases: p.phases.map((ph) => ({ ...ph, tasks: ph.tasks.map((t) => {
    if (t.id !== taskId) return t;
    title = t.title;
    const { doneAt: _doneAt, ...open } = t;
    return { ...open, done: false };
  }) })) });
  return { ...d, projects, historyLog: dropLastLog(d.historyLog, (e) => e.date === today && e.status === "COMPLETED" && e.taskName === title && e.ambitionId === owner.id) };
}

/** Check or uncheck one routine step for today. Other days are never touched. */
export function toggleRoutineStep(d: AppData, stepId: string, title: string, today: string): AppData {
  const ids = doneRoutineIds(d, today);
  if (ids.includes(stepId)) {
    return { ...d, routineDone: { date: today, ids: ids.filter((i) => i !== stepId) }, historyLog: dropLastLog(d.historyLog, (e) => e.date === today && e.status === "COMPLETED" && e.taskName === title && !e.ambitionId) };
  }
  return { ...d, routineDone: { date: today, ids: [...ids, stepId] }, historyLog: [...d.historyLog, { date: today, status: "COMPLETED", taskName: title }] };
}

export function showedUpLine(title: string) {
  return tr("You showed up and gave time to {title}", { title });
}

/** The work-log line for a session without check-offs: it always carries the time spent. */
export function showedUpLog(title: string, minutes: number) {
  return tr("Showed up for {minutes} min – {title}", { minutes, title });
}

/** Swap two steps' places, so the order chosen in today's view is kept. */
export function swapTasks(d: AppData, aId: string, bId: string): AppData {
  const all = d.projects.flatMap((p) => p.phases.flatMap((ph) => ph.tasks));
  const a = all.find((t) => t.id === aId), b = all.find((t) => t.id === bId);
  if (!a || !b || a === b) return d;
  return { ...d, projects: d.projects.map((p) => ({ ...p, phases: p.phases.map((ph) => ({ ...ph, tasks: ph.tasks.map((t) => (t.id === aId ? b : t.id === bId ? a : t)) })) })) };
}

/** Keep a short note on one routine step, so it is easy to pick up next time. */
export function setRoutineStepNote(d: AppData, routineId: string, stepId: string, note: string): AppData {
  return { ...d, routines: d.routines.map((r) => r.id !== routineId ? r : { ...r, steps: r.steps.map((s) => (s.id === stepId ? { ...s, note: note.trim() } : s)) }) };
}

/** Save a finished work session. A session without checked steps still counts as showing up. */
export function closeSession(d: AppData, s: Omit<SessionLog, "id">): AppData {
  const historyLog: LogEntry[] = s.items.length ? d.historyLog : [...d.historyLog, { date: s.date, status: "COMPLETED", taskName: showedUpLog(s.title, s.minutes), ambitionId: s.ambitionId }];
  return { ...d, historyLog, sessions: [{ ...s, id: uid() }, ...d.sessions].slice(0, 200) };
}

/** Local fallback when no AI key is saved: 3–4 steps fitted to the routine name, with no time limit. */
export function suggestRoutineSteps(name: string): string[] {
  const n = name.toLowerCase();
  if (/social|linkedin|instagram|inlägg|tiktok|facebook|twitter|nyhetsbrev|dela|posta|publicer|newsletter|post|share|publish/.test(n)) return [
    tr("Open your notes and choose one thought from the week"),
    tr("Write a draft without editing"),
    tr("Publish or queue it and close the tab"),
  ];
  if (/trän|rörelse|promenad|yoga|stretch|spring|gym|train|workout|exercise|movement|walk|run/.test(n)) return [
    tr("Put on your shoes or roll out the mat"),
    tr("Move at a calm pace, with no demand to perform"),
    tr("Drink a glass of water and notice how your body feels"),
  ];
  if (/skriv|blogg|text|dagbok|journal|writ|blog|diary/.test(n)) return [
    tr("Open the document and read the last sentence"),
    tr("Keep writing without deleting anything"),
    tr("Note where you will continue next time and close"),
  ];
  if (/läs|plugg|stud|lär|read|learn/.test(n)) return [
    tr("Lay out the material and choose one section"),
    tr("Read the section at a calm pace"),
    tr("Write one sentence about the most important thing you took away"),
  ];
  const label = name.trim() || tr("the routine");
  return [
    tr('Open what you need for "{label}"', { label }),
    tr("Do it at your own pace, without polishing"),
    tr("Write a line about how it went and close"),
  ];
}

/* ---------------- Areas & today's 2-second choice ---------------- */
const isActive = (p: Project) => !p.paused && currentPhaseIndex(p) < p.phases.length;

/** The 1–10 priority from the intake; older projects only carry it inside their context line. */
export function priorityOf(p: Project): number | null {
  if (typeof p.priority === "number") return p.priority;
  const m = /(?:Prioritet|Priority):\s*(\d+)\s*\/\s*10/.exec(p.context ?? "");
  return m?.[1] ? Number(m[1]) : null;
}

export function daysLeft(deadline: string | null | undefined, today: string): number | null {
  if (!deadline) return null;
  const ms = Date.parse(deadline.slice(0, 10) + "T12:00:00Z") - Date.parse(today + "T12:00:00Z");
  return Number.isFinite(ms) ? Math.round(ms / 86400000) : null;
}

/** The quiet line on a project card: no scores, and a passed date is simply left out, so nothing is ever "late". */
export function projectMeta(p: Project, today: string): string {
  const left = daysLeft(p.deadline, today);
  const parts = [tr("Phase {n} of {total}", { n: Math.min(currentPhaseIndex(p) + 1, p.phases.length), total: p.phases.length })];
  if (left !== null && left >= 0) parts.push(left === 0 ? tr("Target date today") : left === 1 ? tr("1 day left") : tr("{n} days left", { n: left }));
  return parts.join(" · ");
}

export type TodayOption = { id: string; kind: "project" | "routine"; title: string; area?: string | undefined; meta: string };
export const TODAY_LIMIT = 4;

/**
 * Today's 2-second choice: at most four cards. Projects come in order of priority, then nearest date;
 * routines are those due today that still have an open step. The rest waits behind "more".
 */
export function todayOptions(d: Pick<AppData, "projects" | "routines" | "routineDone" | "areas">, today: string): { shown: TodayOption[]; more: TodayOption[] } {
  const area = (id: string | undefined) => d.areas.find((a) => a.id === id)?.name;
  const done = d.routineDone.date === today ? d.routineDone.ids : [];
  const far = Number.MAX_SAFE_INTEGER;
  const projects = d.projects.filter(isActive)
    .map((p, i) => ({ p, i, priority: priorityOf(p) ?? 5, left: daysLeft(p.deadline, today) ?? far }))
    .sort((a, b) => b.priority - a.priority || a.left - b.left || a.i - b.i)
    .map(({ p }): TodayOption => ({ id: p.id, kind: "project", title: p.title, area: area(p.areaId), meta: projectMeta(p, today) }));
  const routines = routinesDue(d.routines, today).filter((r) => r.steps.some((s) => !done.includes(s.id)))
    .map((r): TodayOption => ({ id: routineTrackId(r.id), kind: "routine", title: r.name, area: area(r.areaId), meta: tr("Today") }));
  const routineSlots = Math.min(routines.length, Math.max(TODAY_LIMIT - projects.length, 2));
  const projectSlots = Math.min(projects.length, TODAY_LIMIT - routineSlots);
  return {
    shown: [...projects.slice(0, projectSlots), ...routines.slice(0, routineSlots)],
    more: [...projects.slice(projectSlots), ...routines.slice(routineSlots)],
  };
}

/** A chosen routine reveals at most its two next open steps. */
export function routineChoices(r: Routine, done: string[]) {
  return r.steps.filter((s) => !done.includes(s.id)).slice(0, 2);
}

/** What one area holds (null = everything without an area). Finished projects rest in the archive. */
export function areaContents(d: Pick<AppData, "projects" | "routines" | "areas">, areaId: string | null) {
  const known = (id: string | undefined) => !!id && d.areas.some((a) => a.id === id);
  const inArea = (x: { areaId?: string | undefined }) => (areaId === null ? !known(x.areaId) : x.areaId === areaId);
  const projects = d.projects.filter(inArea);
  const finished = (p: Project) => currentPhaseIndex(p) >= p.phases.length;
  return { active: projects.filter((p) => !finished(p)), archived: projects.filter(finished), routines: d.routines.filter(inArea) };
}

/** Removing an area never removes what was in it: projects and routines simply lose the label. */
export function removeArea(d: AppData, areaId: string): AppData {
  const free = <T extends { areaId?: string | undefined }>(x: T): T => {
    if (x.areaId !== areaId) return x;
    const { areaId: _gone, ...rest } = x;
    return rest as T;
  };
  return { ...d, areas: d.areas.filter((a) => a.id !== areaId), projects: d.projects.map(free), routines: d.routines.map(free) };
}

export const hasStrategy = (r: Routine) => !!(r.principles?.length || r.noGos?.length || r.trigger);

/** Built-in drafts for the strategic intake when no AI key is saved. They are starting points to rewrite. */
export function draftGuardrails(): { principles: string[]; noGos: string[] } {
  return {
    principles: [tr("Show up on the chosen days, even when the session is short"), tr("First do what moves the work forward"), tr("Good enough and shared beats perfect and unseen")],
    noGos: [tr("No polishing of details before the core is done"), tr("No new side tracks in the middle of a session – they go into the idea archive")],
  };
}
export function draftTrigger(firstStep: string) {
  return firstStep.trim() ? tr("If I open my computer on one of my days, then I start with: {step}", { step: firstStep.trim() }) : tr("If I open my computer on one of my days, then I start with the first step of the routine");
}

/* ---------- Work tools: the apps and pages a project or routine uses ---------- */
const UNSAFE_SCHEMES = ["javascript", "data", "vbscript", "blob", "file", "about"];
const KNOWN_SITES: [RegExp, string][] = [
  [/(^|\.)notion\.(so|site|com)$/, "Notion"], [/(^|\.)figma\.com$/, "Figma"], [/(^|\.)github\.com$/, "GitHub"],
  [/^docs\.google\.com$/, "Google Docs"], [/^drive\.google\.com$/, "Google Drive"], [/(^|\.)miro\.com$/, "Miro"],
  [/(^|\.)canva\.com$/, "Canva"], [/(^|\.)linear\.app$/, "Linear"], [/(^|\.)trello\.com$/, "Trello"],
];
// "example.com:8080" is a port, not an app address.
const schemeOf = (url: string) => /^([a-z][a-z0-9+.-]+):(?!\d+(\/|$))/i.exec(url)?.[1]?.toLowerCase() ?? null;

export const isWebLink = (url: string) => { const s = schemeOf(url); return s === "http" || s === "https"; };

/** Turn what the user pasted into an address that can be opened, or null when it is not one. */
export function normalizeLink(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  const s = schemeOf(text);
  if (s) return UNSAFE_SCHEMES.includes(s) ? null : text.replace(/ /g, "%20");
  return /^[\w-]+(\.[\w-]+)+([/?#:]\S*)?$/.test(text) ? `https://${text}` : null;
}

/** A calm default name for a link: the tool when we know it, otherwise the site. */
export function linkLabel(url: string): string {
  const s = schemeOf(url);
  if (!s) return tr("Link");
  if (s !== "http" && s !== "https") return s.charAt(0).toUpperCase() + s.slice(1);
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return KNOWN_SITES.find(([re]) => re.test(host))?.[1] ?? host;
  } catch { return tr("Link"); }
}

/** Keep only links that can be opened, each with a name. */
export function cleanLinks(links: ResourceLink[] | undefined): ResourceLink[] {
  return (links ?? []).flatMap((l) => {
    const url = normalizeLink(l.url);
    return url ? [{ id: l.id, title: l.title.trim() || linkLabel(url), url }] : [];
  });
}

/**
 * The links to open when a step or session starts: all of them, unless the user switched that off.
 * Tools already opened earlier in this visit are left alone, so moving on to the next step opens nothing twice.
 */
export function linksToOpen(x: { links?: ResourceLink[] | undefined; autoOpenLinks?: boolean | undefined } | undefined, alreadyOpen: string[] = []): ResourceLink[] {
  return x && x.autoOpenLinks !== false ? cleanLinks(x.links).filter((l) => !alreadyOpen.includes(l.url)) : [];
}

/* ---------- Moving steps, finished projects and the greeting ---------- */
/**
 * Move a step to a new place, in its own phase or another one. `toIndex` is the position in the
 * target phase as it looks before the move (its length means "last").
 */
export function moveStep(phases: Phase[], taskId: string, toPhaseId: string, toIndex: number): Phase[] {
  const from = phases.find((ph) => ph.tasks.some((t) => t.id === taskId));
  const task = from?.tasks.find((t) => t.id === taskId);
  if (!from || !task || !phases.some((ph) => ph.id === toPhaseId)) return phases;
  let index = Math.max(0, toIndex);
  if (from.id === toPhaseId && from.tasks.indexOf(task) < index) index -= 1;
  return phases.map((ph) => {
    let tasks = ph.id === from.id ? ph.tasks.filter((t) => t.id !== taskId) : ph.tasks;
    if (ph.id === toPhaseId) { const at = Math.min(index, tasks.length); tasks = [...tasks.slice(0, at), task, ...tasks.slice(at)]; }
    return tasks === ph.tasks ? ph : { ...ph, tasks };
  });
}

export const isFinished = (p: Project) => currentPhaseIndex(p) >= p.phases.length;

/** The overview page: what is going on, what is paused, what is finished and what has been put away. */
export function overviewGroups(projects: Project[]) {
  return {
    active: projects.filter((p) => !isFinished(p) && !p.paused),
    paused: projects.filter((p) => !isFinished(p) && p.paused),
    finished: projects.filter((p) => isFinished(p) && !p.archived),
    archived: projects.filter((p) => isFinished(p) && p.archived),
  };
}

/** Delete a project for good. Its lines in the history stay: what was done is still done. */
export function removeProject(d: AppData, id: string): AppData {
  return {
    ...d, projects: d.projects.filter((p) => p.id !== id),
    activeId: d.activeId === id ? null : d.activeId,
    completionProjectId: d.completionProjectId === id ? null : d.completionProjectId,
  };
}

/* ---------- The user's own tool library ---------- */
export const inLibrary = (tools: ResourceLink[], url: string) => tools.some((t) => t.url === url);

/** Keep a link for later projects. The same address is never kept twice. */
export function saveTool(tools: ResourceLink[], link: ResourceLink): ResourceLink[] {
  const [clean] = cleanLinks([link]);
  return !clean || inLibrary(tools, clean.url) ? tools : [...tools, { ...clean, id: uid() }];
}

export const dropTool = (tools: ResourceLink[], url: string) => tools.filter((t) => t.url !== url);

/** One click on a saved tool adds its own copy to the project; a tool already there is not added again. */
export function addFromLibrary(links: ResourceLink[], tool: ResourceLink): ResourceLink[] {
  return links.some((l) => l.url === tool.url) ? links : [...links, { id: uid(), title: tool.title, url: tool.url }];
}

/** Suggested greetings for today's view; the first one is used until the user chooses. */
export const GREETINGS = [
  "What suits your energy today?",
  "Good morning. One calm step is enough.",
  "Welcome back. Nice to see you.",
  "Hi there. Let's take it gently today.",
];
export const greetingOf = (d: Pick<AppData, "greeting">) => d.greeting?.trim() || (GREETINGS[0] ?? "");
