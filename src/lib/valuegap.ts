export type Task = { id: string; title: string; minutes: number; done?: boolean; doneAt?: string; deferUntil?: string; started?: boolean; resumeNote?: string };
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
};

export const QUESTIONS = {
  start: ["Börjar helt från noll / Omstart", "Mitt i – har redan påbörjat", "Nära mållinjen"],
  horizon: ["Snabb sprint (< 4 veckor)", "Fokuserad period (1–3 månader)", "Utan fast deadline (öppet flöde)"],
  modular: ["Modulära, självständiga delar", "Sekventiell kedja"],
  deadline: ["Ja – välj datum", "Nej"],
  budget: ["Under 2 timmar/vecka", "2–5 timmar/vecka", "5–10 timmar/vecka", "En stund varje dag"],
};

export const uid = () => Math.random().toString(36).slice(2, 9);

const PLANS: { title: string; tasks: string[] }[][] = [
  [
    { title: "Klarhet", tasks: ["Skriv en mening om varför detta betyder något", "Lista tre saker som måste finnas med", "Stryk en sak du medvetet väljer bort"] },
    { title: "Skiss", tasks: ["Rita en grov skiss på ett papper", "Samla lösa anteckningar på ett ställe", "Skriv rubriken på första delen"] },
    { title: "Bygga", tasks: ["Gör den minsta fungerande biten", "Koppla ihop två delar", "Prova flödet själv en gång"] },
    { title: "Släppa", tasks: ["Skriv tre ärliga meningar om vad det är", "Visa det för en person", "Notera en sak du lärde dig"] },
  ],
  [
    { title: "Överblick", tasks: ["Öppna det du har och läs igenom i lugn takt", "Markera det som redan fungerar", "Skriv ner nästa naturliga steg"] },
    { title: "Fördjupa", tasks: ["Arbeta vidare på den svagaste delen", "Ta bort en sak som inte behövs", "Be om en kort reaktion från någon"] },
    { title: "Färdigställa", tasks: ["Putsa en sektion", "Rätta det som skaver mest", "Läs igenom helheten en gång"] },
    { title: "Släppa", tasks: ["Välj en kanal att dela i", "Publicera — bra nog är bra nog", "Skriv en tacksam rad till dig själv"] },
  ],
  [
    { title: "Inventera", tasks: ["Lista det som återstår", "Stryk det som inte är nödvändigt", "Välj den viktigaste kvarvarande biten"] },
    { title: "Slutputs", tasks: ["Gör den sista justeringen", "Kontrollera en detalj", "Läs igenom med nya ögon"] },
    { title: "Lansera", tasks: ["Förbered en kort presentation", "Dela med en första mottagare", "Publicera"] },
    { title: "Vila & reflektera", tasks: ["Skriv vad som gick bra", "Notera en lärdom", "Ta en medveten paus"] },
  ],
];

export const FIRST_STEPS = [
  "Öppna utkastet och skriv en enda rå rubrik",
  "Öppna filen och läs bara första stycket",
  "Skriv ner det enda som återstår, i en mening",
];

export function titleFromDump(dump: string) {
  const first = dump.trim().split(/[\n.!?]/)[0]?.trim() ?? "";
  return first.length > 70 ? first.slice(0, 67).trimEnd() + "…" : first || "Mitt projekt";
}

export function generatePlan(dump: string, start: number, horizon: number, modular: boolean): Project {
   const tpl = PLANS[start] ?? PLANS[0] ?? [];
  const perPhase = horizon === 0 ? 2 : 3;
  const phases: Phase[] = tpl.map((p, pi) => {
    let titles = p.tasks.slice(0, perPhase);
    if (modular && pi === 2) titles = titles.map((t, i) => (i === 0 ? "Välj en självständig del: " + t.toLowerCase() : t));
    if (pi === 0) titles = [FIRST_STEPS[start] ?? FIRST_STEPS[0] ?? "Skriv en rubrik", ...titles].slice(0, perPhase + 1);
    return { id: uid(), title: `Fas ${pi + 1} · ${p.title}`, tasks: titles.map((t) => ({ id: uid(), title: t, minutes: 5 })) };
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

export function parkTask(task: Task, note: string): Task {
  return { ...task, started: true, resumeNote: note.trim(), done: false };
}

export function finishTask(task: Task, doneAt: string): Task {
  return { ...task, done: true, doneAt, started: false, resumeNote: "" };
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

/** Panikspärren: trigger before a new ambition when ≥2 active projects or >4 open steps. */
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
export const WEEKDAYS = ["Mån", "Tis", "Ons", "Tor", "Fre", "Lör", "Sön"];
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
export function completeTask(d: AppData, taskId: string, today: string, doneAt: string): AppData {
  const owner = d.projects.find((p) => p.phases.some((ph) => ph.tasks.some((t) => t.id === taskId && !t.done)));
  if (!owner) return d;
  const title = owner.phases.flatMap((ph) => ph.tasks).find((t) => t.id === taskId)?.title ?? "";
  let projects = d.projects.map((p) => p.id !== owner.id ? p : { ...p, phases: p.phases.map((ph) => ({ ...ph, tasks: ph.tasks.map((t) => (t.id === taskId ? finishTask(t, doneAt) : t)) })) });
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
  return `Du dök upp och gav tid till ${title}`;
}

/** The work-log line for a session without check-offs: it always carries the time spent. */
export function showedUpLog(title: string, minutes: number) {
  return `Dök upp i ${minutes} min – ${title}`;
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
  if (/social|linkedin|instagram|inlägg|tiktok|facebook|twitter|nyhetsbrev|dela|posta|publicer/.test(n)) return [
    "Öppna anteckningar och välj en tanke från veckan",
    "Skriv ett utkast utan att redigera",
    "Publicera eller lägg i kö och stäng fliken",
  ];
  if (/trän|rörelse|promenad|yoga|stretch|spring|gym/.test(n)) return [
    "Ta på dig skorna eller rulla ut mattan",
    "Rör dig i lugn takt, utan krav på prestation",
    "Drick ett glas vatten och notera hur kroppen känns",
  ];
  if (/skriv|blogg|text|dagbok|journal/.test(n)) return [
    "Öppna dokumentet och läs den sista meningen",
    "Skriv vidare utan att stryka något",
    "Notera var du fortsätter nästa gång och stäng",
  ];
  if (/läs|plugg|stud|lär/.test(n)) return [
    "Lägg fram materialet och välj ett avsnitt",
    "Läs avsnittet i lugn takt",
    "Skriv en mening om det viktigaste du tog med dig",
  ];
  const label = name.trim() || "rutinen";
  return [
    `Öppna det du behöver för "${label}"`,
    "Gör det i din egen takt, utan att putsa",
    "Skriv en rad om hur det gick och stäng",
  ];
}

/* ---------------- Areas & today's 2-second choice ---------------- */
const isActive = (p: Project) => !p.paused && currentPhaseIndex(p) < p.phases.length;

/** The 1–10 priority from the intake; older projects only carry it inside their context line. */
export function priorityOf(p: Project): number | null {
  if (typeof p.priority === "number") return p.priority;
  const m = /Prioritet:\s*(\d+)\s*\/\s*10/.exec(p.context ?? "");
  return m?.[1] ? Number(m[1]) : null;
}

export function daysLeft(deadline: string | null | undefined, today: string): number | null {
  if (!deadline) return null;
  const ms = Date.parse(deadline.slice(0, 10) + "T12:00:00Z") - Date.parse(today + "T12:00:00Z");
  return Number.isFinite(ms) ? Math.round(ms / 86400000) : null;
}

/** The quiet line on a project card. A passed date is simply left out: nothing is ever "late". */
export function projectMeta(p: Project, today: string): string {
  const priority = priorityOf(p);
  const left = daysLeft(p.deadline, today);
  const parts = [priority !== null ? `Prioritet ${priority}/10` : `Fas ${Math.min(currentPhaseIndex(p) + 1, p.phases.length)} av ${p.phases.length}`];
  if (left !== null && left >= 0) parts.push(left === 0 ? "Måldatum idag" : left === 1 ? "1 dag kvar" : `${left} dagar kvar`);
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
    .map((r): TodayOption => ({ id: routineTrackId(r.id), kind: "routine", title: r.name, area: area(r.areaId), meta: "Rutin · Idag" }));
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
    principles: ["Dyk upp på de valda dagarna, även när passet blir kort", "Gör först det som för arbetet framåt", "Bra nog och delat går före perfekt och osynligt"],
    noGos: ["Inget putsande på detaljer innan kärnan är klar", "Inga nya sidospår mitt i ett pass – de skrivs ner i idéarkivet"],
  };
}
export function draftTrigger(firstStep: string) {
  return firstStep.trim() ? `Om jag öppnar datorn på en av mina dagar, så börjar jag med: ${firstStep.trim()}` : "Om jag öppnar datorn på en av mina dagar, så börjar jag med första steget i rutinen";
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
  if (!s) return "Länk";
  if (s !== "http" && s !== "https") return s.charAt(0).toUpperCase() + s.slice(1);
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return KNOWN_SITES.find(([re]) => re.test(host))?.[1] ?? host;
  } catch { return "Länk"; }
}

/** Keep only links that can be opened, each with a name. */
export function cleanLinks(links: ResourceLink[] | undefined): ResourceLink[] {
  return (links ?? []).flatMap((l) => {
    const url = normalizeLink(l.url);
    return url ? [{ id: l.id, title: l.title.trim() || linkLabel(url), url }] : [];
  });
}

/** The links to open when a step or session starts: all of them, unless the user switched that off. */
export function linksToOpen(x: { links?: ResourceLink[] | undefined; autoOpenLinks?: boolean | undefined } | undefined): ResourceLink[] {
  return x && x.autoOpenLinks !== false ? cleanLinks(x.links) : [];
}
