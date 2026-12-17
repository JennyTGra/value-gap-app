import { useEffect, useMemo, useState } from "react";
import { loadAppData, saveAppData } from "@/lib/dbSync";
import AmbitionOverview from "@/components/AmbitionOverview";
import FocusSession from "@/components/FocusSession";
import { Button } from "@/components/ui/button";
import AiKeySettings from "@/components/AiKeySettings";
import FeedbackNotes from "@/components/FeedbackNotes";
import WorkSession, { type SavedSession } from "@/components/WorkSession";
import PhaseEditor, { cleanPhases } from "@/components/PhaseEditor";
import { clearStored, loadStored, FOCUS_TIMER_KEY, WORK_SESSION_KEY } from "@/lib/timer";
import RoutinesPanel, { TodayRoutines } from "@/components/RoutinesPanel";
import { generatePlanWithOpenAI, PlanError } from "@/lib/openaiPlan";
import { Loader2 } from "lucide-react";
import {
  ArrowRight, Check, Clock, Feather, Lock, Sun, Moon, Pause, CalendarArrowUp, Leaf,
  Plus, PencilLine, Pencil, RotateCcw, ShieldCheck, X, Play, Coffee, Menu, ArrowUpDown,
  Lightbulb, FolderOpen, History, Settings2, Shuffle, Save, Target, Repeat, Timer,
} from "lucide-react";
import {
  type AppData, type AppState, type Project, type Task, type LogEntry,
  emptyData, generatePlan, todaysChoices, shouldTriggerPanic,
  todayKey, addDays, closeDays, openingView, currentPhaseIndex, uid, parkTask, addReflection,
  type Routine, completeTask, reopenTask, toggleRoutineStep, closeSession, routinesDue, doneRoutineIds, sessionTracks, routineTrackId, swapTasks, setRoutineStepNote,
} from "@/lib/valuegap";

const card = "rounded-2xl border bg-card shadow-soft";
const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 min-h-11 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary-hover active:scale-[0.98] disabled:opacity-40";
const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-full border bg-card px-6 min-h-11 py-2.5 text-sm font-medium text-foreground transition hover:bg-secondary active:scale-[0.98] disabled:opacity-40";
const eyebrow = "text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground";
const pageTitle = "text-3xl sm:text-4xl";
const input = "w-full rounded-xl border bg-background px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring";
const fmtDate = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("sv-SE", { day: "numeric", month: "short" });
const isFinished = (p: Project) => currentPhaseIndex(p) >= p.phases.length;

const VIEW_NAMES: Record<AppState, string> = { INTAKE: "Skapa plan", GATEWAY: "Dagens vy", ACTIVE_FOCUS: "Fokuspass", COMPLETION_REST: "Avslut" };

export default function ValueGapApp() {
  const [data, setData] = useState<AppData>(emptyData);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [panic, setPanic] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<Tab | null>(null);
  const [now, setNow] = useState(Date.now());
  const [closed, setClosed] = useState(false);
  const [loopClosed, setLoopClosed] = useState(false);
  const [overviewId, setOverviewId] = useState<string | null>(null);
  const [session, setSession] = useState<{ track: string | null; resume: boolean } | null>(null);
  const [pendingSession, setPendingSession] = useState<string | null>(null);
  const today = todayKey(new Date(now));

  useEffect(() => {
    let alive = true;
    loadAppData().catch(() => emptyData).then((loadedData) => {
      if (!alive) return;
      const t = todayKey();
      const d = { ...loadedData, historyLog: closeDays(loadedData.historyLog, loadedData.lastOpenDate, t), lastOpenDate: t };
      d.appState = openingView(d);
      setData(d);
      setLoaded(true);
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => { if (loaded) void saveAppData(data); }, [data, loaded]);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(i); }, []);
  useEffect(() => {
    if (!loaded || data.lastOpenDate === today) return;
    setData((d) => ({ ...d, historyLog: closeDays(d.historyLog, d.lastOpenDate, today), lastOpenDate: today, appState: d.appState === "COMPLETION_REST" ? openingView(d) : d.appState }));
    setLoopClosed(false);
  }, [today, loaded, data.lastOpenDate]);

  const live = data.projects.filter((p) => !p.paused && !isFinished(p));
  const project = live.find((p) => p.id === data.activeId) ?? live[0];
  const choices = todaysChoices(project, today);
  const allTasks = data.projects.flatMap((p) => p.phases.flatMap((ph) => ph.tasks));
  const current = allTasks.find((t) => t.id === (selected ?? data.focusTaskId) && !t.done) ?? choices[0] ?? null;
  const currentProject = data.projects.find((p) => p.phases.some((ph) => ph.tasks.some((t) => t.id === current?.id)));
  const overviewProject = data.projects.find((p) => p.id === overviewId);
  const dueRoutines = routinesDue(data.routines, today);
  const routineDone = doneRoutineIds(data, today);
  const tracks = sessionTracks(data.projects, data.routines, today);
  const toggleRoutine = (stepId: string, title: string) => setData((d) => toggleRoutineStep(d, stepId, title, today));
  const openSession = (track?: string | null, resume = false) => { setOverviewId(null); setMenuOpen(false); setSession({ track: track ?? project?.id ?? null, resume }); window.scrollTo(0, 0); };
  const routineNote = (routineId: string, stepId: string, note: string) => setData((d) => setRoutineStepNote(d, routineId, stepId, note));
  // A session left mid-way (menu, reload) stays stored, so today's view can offer the way back.
  useEffect(() => {
    if (!loaded || session) { setPendingSession(null); return; }
    const s = loadStored<SavedSession>(WORK_SESSION_KEY);
    setPendingSession(s && s.date === today ? sessionTracks(data.projects, data.routines, today).find((t) => t.id === s.trackId)?.title ?? null : null);
  }, [loaded, session, today, data.projects, data.routines]);
  const go = (appState: AppState) => setData((d) => ({ ...d, appState }));
  const nudge = data.snoozeUntil !== null && now >= data.snoozeUntil && data.appState === "GATEWAY";

  const updateTasks = (fn: (t: Task) => Task) =>
    setData((d) => ({ ...d, projects: d.projects.map((p) => ({ ...p, phases: p.phases.map((ph) => ({ ...ph, tasks: ph.tasks.map(fn) })) })) }));
  const log = (e: LogEntry) => setData((d) => ({ ...d, historyLog: [...d.historyLog, e] }));
  const setPaused = (id: string, paused: boolean) =>
    setData((d) => ({ ...d, projects: d.projects.map((p) => (p.id === id ? { ...p, paused } : p)), activeId: paused ? d.activeId : id }));

  const startTask = (id: string, ambitionId: string) => {
    setOverviewId(null); setSelected(id); setLoopClosed(false);
    setData((d) => ({ ...d, activeId: ambitionId, focusTaskId: id, appState: "ACTIVE_FOCUS", projects: d.projects.map((p) => p.id === ambitionId ? { ...p, paused: false } : p) }));
  };
  const resume = project?.phases.flatMap((ph) => ph.tasks).find((t) => t.started && !t.done);
  const completionProject = data.projects.find((p) => p.id === data.completionProjectId);
  const complete = () => {
    if (!current) return;
    setData((d) => ({ ...completeTask(d, current.id, today, new Date().toISOString()), completionProjectId: currentProject?.id ?? null, focusTaskId: null, appState: "COMPLETION_REST" }));
    setSelected(null); setLoopClosed(false);
  };

  const newAmbition = () => { setMenuOpen(false); shouldTriggerPanic(data.projects) ? setPanic(true) : go("INTAKE"); };
  const addIdea = (text: string) => setData((d) => ({ ...d, ideas: [{ id: uid(), text, date: today }, ...d.ideas] }));

  const reset = () => {
    clearStored(FOCUS_TIMER_KEY); clearStored(WORK_SESSION_KEY);
    setData({ ...emptyData, lastOpenDate: todayKey() });
    setSelected(null); setPanic(false); setClosed(false); setMenuOpen(false); setSession(null); setOverviewId(null);
  };

  if (!loaded) return <div className="min-h-screen" />;

  if (closed) {
    return (
      <div className="grid min-h-screen place-items-center bg-graphite px-6 text-center text-background animate-fade-up">
        <div>
          <Moon className="mx-auto opacity-60" size={22} />
          <h1 className="mt-6 text-3xl sm:text-4xl">Du kan stänga datorn nu.</h1>
          <p className="mt-4 opacity-70">Allt är sparat lokalt. Vi ses nästa gång.</p>
          <button className="mt-12 text-sm underline underline-offset-4 opacity-60 hover:opacity-100" onClick={() => setClosed(false)}>Öppna igen</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-24">
      <header className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pt-5 sm:px-8 sm:pt-7">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-champagne text-accent-foreground"><Feather size={16} /></span>
          <span className="truncate font-serif text-xl font-medium tracking-tight">Ypper</span>
        </div>
        <nav aria-label="Snabbåtkomst" className="order-3 -ml-3 flex w-full flex-wrap gap-1 md:order-none md:ml-0 md:w-auto">
          <Button variant="ghost" size="sm" disabled={!resume && !choices[0]} onClick={() => { const task = resume ?? choices[0]; if (task && project) { setSession(null); startTask(task.id, project.id); } }}><Play /> Mitt nästa steg</Button>
          <Button variant="ghost" size="sm" onClick={() => { setMenuTab("archive"); setMenuOpen(true); }}><Lightbulb /> Idé- &amp; Tankearkiv</Button>
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden items-center gap-1.5 px-2 text-xs text-muted-foreground min-[900px]:inline-flex"><Lock size={12} /> Endast lokalt</span>
          {data.projects.length > 0 && (
            <button onClick={() => setPanic(true)} className="rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground">För mycket just nu?</button>
          )}
          <button aria-label="Öppna menyn" onClick={() => setMenuOpen(true)} className="grid h-10 w-10 place-items-center rounded-full border bg-card transition hover:bg-secondary"><Menu size={17} /></button>
        </div>
      </header>

      {nudge && (
        <div className="fixed inset-x-0 top-4 z-40 flex justify-center px-4">
          <div className={`${card} animate-slide-down flex flex-wrap items-center gap-4 px-5 py-4`}>
            <span className="text-lg">Hej. Är du redo nu?</span>
            <div className="flex gap-2">
              <button className={btnPrimary} onClick={() => setData((d) => ({ ...d, snoozeUntil: null, appState: "ACTIVE_FOCUS" }))}>Ja, kör</button>
              <button className={btnGhost} onClick={() => setData((d) => ({ ...d, snoozeUntil: Date.now() + 30 * 60000 }))}>30 min till</button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-4xl px-5 pt-10 sm:px-8 sm:pt-14">
        {session && (
          <WorkSession
            tracks={tracks} initialTrack={session.track} resume={session.resume} onRoutineNote={routineNote} projects={live} routines={dueRoutines} routineDone={routineDone} today={today}
            onToggleTask={(id, done) => setData((d) => (done ? completeTask(d, id, today, new Date().toISOString()) : reopenTask(d, id, today)))}
            onToggleRoutine={toggleRoutine}
            onExtra={(title, ambitionId) => setData((d) => ({ ...d, historyLog: [...d.historyLog, { date: today, status: "COMPLETED", taskName: title, ambitionId: ambitionId ?? undefined }] }))}
            onCancel={() => setSession(null)}
            onFinish={(r) => {
              setData((d) => ({ ...closeSession(d, { ...r, date: today }), appState: "GATEWAY", focusTaskId: null }));
              setSession(null); setSelected(null);
              setOverviewId(r.ambitionId ?? null);
              window.scrollTo(0, 0);
            }}
          />
        )}
        {!session && overviewProject && (
          <AmbitionOverview
            data={data} project={overviewProject} today={today}
            onBack={() => setOverviewId(null)}
            onCloseDown={() => { setOverviewId(null); setSelected(null); if (data.appState !== "INTAKE") go("GATEWAY"); setClosed(true); window.scrollTo(0, 0); }}
            onFocus={(id) => startTask(id, overviewProject.id)}
            onDefer={(id) => updateTasks((t) => (t.id === id ? { ...t, deferUntil: addDays(today, 1) } : t))}
            onEdit={(patch) => setData((d) => ({ ...d, projects: d.projects.map((p) => (p.id === overviewProject.id ? { ...p, ...patch } : p)) }))}
            onAddNote={(text) => setData((d) => ({ ...d, scratchpadBank: [{ id: uid(), date: today, text, ambitionId: overviewProject.id, project: overviewProject.title }, ...d.scratchpadBank] }))}
            onRemoveNote={(id) => setData((d) => ({ ...d, scratchpadBank: d.scratchpadBank.filter((i) => i.id !== id) }))}
          />
        )}
        {!session && !overviewProject && data.appState === "INTAKE" && (
          <Intake
            canCancel={data.projects.length > 0 || data.routines.length > 0}
            onCancel={() => go("GATEWAY")}
            onIdea={addIdea}
            onApprove={(p, focus) => { const first = p.phases[0]?.tasks[0]; setSelected(focus ? first?.id ?? null : null); setData((d) => ({ ...d, projects: [...d.projects, p], activeId: p.id, focusTaskId: focus ? first?.id ?? null : null, appState: focus ? "ACTIVE_FOCUS" : "GATEWAY" })); }}
          />
        )}
        {!session && !overviewProject && data.appState === "GATEWAY" && (
          <Gateway
            data={data} project={project} live={live} choices={choices} selected={current?.id ?? null} setSelected={setSelected}
            today={today} now={now}
            onStart={(id) => { if (project) startTask(id, project.id); }}
            resume={resume}
            onSnooze={() => setData((d) => ({ ...d, snoozeUntil: Date.now() + 30 * 60000 }))}
            onWake={() => setData((d) => ({ ...d, snoozeUntil: null }))}
            onDefer={(days) => {
              const until = addDays(today, days);
              const ids = new Set(choices.map((c) => c.id));
              updateTasks((t) => (ids.has(t.id) ? { ...t, deferUntil: until } : t));
            }}
            onRecovery={() => log({ date: today, status: "RECOVERY" })}
            onSwitch={(id) => { setSelected(null); setData((d) => ({ ...d, activeId: id })); }}
            onNew={newAmbition}
            onRename={(id, title) => updateTasks((t) => (t.id === id ? { ...t, title } : t))}
            onOverview={() => { setMenuTab("ambitions"); setMenuOpen(true); }}
            routines={dueRoutines} routineDone={routineDone} onToggleRoutine={toggleRoutine}
            onSession={tracks.length ? () => openSession() : undefined}
            onStartRoutine={(id) => openSession(routineTrackId(id))} onRoutineNote={routineNote}
            onSwap={(x, y) => setData((d) => swapTasks(d, x, y))}
            pendingSession={pendingSession} onResumeSession={() => openSession(null, true)}
            onDropSession={() => { clearStored(WORK_SESSION_KEY); setPendingSession(null); }}
            onRoutines={() => { setMenuTab("routines"); setMenuOpen(true); }}
          />
        )}
        {!session && !overviewProject && data.appState === "ACTIVE_FOCUS" && current && (
          <FocusSession key={current.id}
            task={current} projectTitle={currentProject?.title ?? ""} scratch={data.scratchpad}
            setScratch={(s) => setData((d) => ({ ...d, scratchpad: s }))}
            onSave={() => setData((d) => d.scratchpad.trim() ? ({
              ...d, scratchpad: "",
              scratchpadBank: [{ id: uid(), date: today, text: d.scratchpad.trim(), project: currentProject?.title, ambitionId: currentProject?.id }, ...d.scratchpadBank],
            }) : d)}
            onComplete={complete} onBack={() => go("GATEWAY")}
            onPark={(note) => { updateTasks((t) => t.id === current.id ? parkTask(t, note) : t); setSelected(null); setData((d) => ({ ...d, focusTaskId: null, appState: "GATEWAY" })); }}
          />
        )}
        {!session && !overviewProject && data.appState === "ACTIVE_FOCUS" && !current && (
          <p className="text-center text-muted-foreground">Inget steg är valt just nu.</p>
        )}
        {!session && !overviewProject && data.appState === "COMPLETION_REST" && (
          <Completion data={data} today={today} project={completionProject} onReflect={(text) => setData((d) => addReflection(d, d.completionProjectId, text, today))} onClose={() => setLoopClosed(true)} onNext={() => { const task = todaysChoices(completionProject, today)[0]; if (task && completionProject) startTask(task.id, completionProject.id); }} />
        )}
      </main>

      {loopClosed && <div className="fixed inset-0 z-50 grid place-items-center bg-background/95 p-6"><div role="dialog" aria-modal="true" aria-label="Loopen är stängd" className="animate-fade-up w-full max-w-lg rounded-2xl border bg-card p-8 shadow-soft sm:p-10"><p className={eyebrow}>Loopen är stängd</p><h2 className="mt-4 text-2xl sm:text-3xl">Bra jobbat idag!</h2><ul className="my-6 space-y-2.5">{data.historyLog.filter((e) => e.date === today && e.status === "COMPLETED" && e.ambitionId === completionProject?.id).map((e, i) => <li key={i} className="flex items-start gap-2.5"><Check size={16} className="mt-1 shrink-0 text-success-deep" /><span className="min-w-0">{e.taskName}</span></li>)}</ul><div className="flex flex-wrap gap-3"><Button variant="outline" onClick={() => { setLoopClosed(false); setOverviewId(completionProject?.id ?? null); }}>Tillbaka till översikten</Button><Button onClick={() => { setLoopClosed(false); go("GATEWAY"); setClosed(true); }}>Låt skärmen vila</Button></div></div></div>}

      {menuOpen && (
        <SideMenu
          data={data} today={today} initialTab={menuTab}
          onClose={() => { setMenuOpen(false); setMenuTab(null); }}
          onNew={() => { setOverviewId(null); setSession(null); newAmbition(); }}
          onSaveRoutine={(r) => setData((d) => ({ ...d, routines: d.routines.some((x) => x.id === r.id) ? d.routines.map((x) => (x.id === r.id ? r : x)) : [...d.routines, r] }))}
          onRemoveRoutine={(id) => setData((d) => ({ ...d, routines: d.routines.filter((x) => x.id !== id) }))}
          onOpen={(id) => { setSession(null); setOverviewId(id); setMenuOpen(false); setMenuTab(null); window.scrollTo(0, 0); }}
          onPause={(id) => setPaused(id, true)}
          onResume={(id) => { setPaused(id, false); setSelected(null); }}
          onEdit={(id, patch) => setData((d) => ({ ...d, projects: d.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)) }))}
          onIdea={addIdea}
          onRemoveIdea={(id) => setData((d) => ({ ...d, ideas: d.ideas.filter((i) => i.id !== id) }))}
          onRemoveNote={(id) => setData((d) => ({ ...d, scratchpadBank: d.scratchpadBank.filter((i) => i.id !== id) }))}
          onState={(s) => { if (s !== "INTAKE" && !data.projects.length && !(s === "GATEWAY" && data.routines.length)) return; setSession(null); setOverviewId(null); go(s); setMenuOpen(false); }}
          onPanic={() => { setMenuOpen(false); setPanic(true); }}
          onNudge={() => { setMenuOpen(false); setData((d) => ({ ...d, snoozeUntil: Date.now() - 1, appState: d.projects.length ? "GATEWAY" : d.appState })); }}
          onReset={reset}
        />
      )}

      <AiKeySettings />
      <FeedbackNotes view={session ? "Arbetspass" : overviewProject ? `Ambitionsöversikt – ${overviewProject.title}` : VIEW_NAMES[data.appState]} />
      {panic && (
        <PanicModal
          projects={live}
          onPause={(id) => { setData((d) => ({ ...d, projects: d.projects.map((p) => (p.id === id ? { ...p, paused: true } : p)), appState: "INTAKE" })); setPanic(false); }}
          onContinue={() => { setPanic(false); go("INTAKE"); }}
          onCancel={() => setPanic(false)}
        />
      )}
    </div>
  );
}

/* ---------------- Screen 1: Intake ---------------- */
function Intake({ onApprove, canCancel, onCancel, onIdea }: { onApprove: (p: Project, focus: boolean) => void; canCancel: boolean; onCancel: () => void; onIdea: (t: string) => void }) {
  const [step, setStep] = useState<"dump" | "domain" | "q" | "context" | "plan">("dump");
  const [dump, setDump] = useState("");
  const [domain, setDomain] = useState<number | null>(null);
  const [domainCustom, setDomainCustom] = useState("");
  const [currentState, setCurrentState] = useState("");
  const [bandwidth, setBandwidth] = useState<number | null>(null);
  const [drive, setDrive] = useState<number | null>(null);
  const [priority, setPriority] = useState<number | null>(null);
  const [pitfall, setPitfall] = useState<number | null>(null);
  const [micro, setMicro] = useState("");
  const [deadline, setDeadline] = useState("");
  const [plan, setPlan] = useState<Project | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  void onIdea;
  const build = async (useAi: boolean) => {
    const domainLabel = domain === DOMAINS.length - 1 && domainCustom.trim() ? `Annat (${domainCustom.trim()})` : plain(DOMAINS[domain ?? 0] ?? "");
    const context = `Livsområde: ${domainLabel} · Nuläge: ${currentState.trim() || "okänt"} · Daglig energi: ${plain(BANDWIDTH[bandwidth ?? 0] ?? "")} · Drivkraft: ${plain(DRIVES[drive ?? 0] ?? "")} · Prioritet: ${priority}/10 · Fallgrop: ${plain(PITFALLS[pitfall ?? 0] ?? "")}`;
    const base = generatePlan(dump, 0, 1, pitfall === 0);
    let phases = base.phases;
    let title = base.title;
    setAiError("");
    if (useAi) {
      setAiLoading(true);
      try {
        const r = await generatePlanWithOpenAI(`Hjärndump:\n${dump}\n\n${context}\nMitt eget första mikrosteg: ${micro.trim()}${deadline ? `\nMåldatum: ${deadline}` : ""}`);
        phases = r.phases; if (r.title) title = r.title;
      } catch (e) {
        const k = e instanceof PlanError ? e.kind : "network";
        setAiError(k === "missing_key" ? "Ingen AI-nyckel är sparad. Lägg in den via kugghjulet nere till vänster."
          : k === "invalid_key" ? "AI-nyckeln verkar vara ogiltig. Kontrollera den via kugghjulet nere till vänster."
          : (e as Error).message || "Något gick fel med AI-anropet.");
        setAiLoading(false);
        return;
      }
      setAiLoading(false);
    }
    phases = phases.map((ph, i) => i === 0 && ph.tasks[0] ? { ...ph, tasks: [{ ...ph.tasks[0], title: micro.trim(), minutes: 5 }, ...ph.tasks.slice(1)] } : ph);
    setPlan({ ...base, title, phases, deadline: deadline || null, context });
    setStep("plan");
  };
  const DRIVES = [
    "Lösa egen frustration|Bygga verktyget som saknas",
    "Skapa en tillgång|Bygga något som ger värde/intäkter",
    "Stolt hantverk|Bevisa att du kan ta en idé från koncept till färdigt projekt",
    "Slutföra en surdeg|Få bockat av något som legat och dragit energi",
  ];
  const PITFALLS = [
    "Scope Creep|Projektet sväller och blir oöverskådligt",
    "Detaljpill|Fastna i småsaker i stället för att färdigställa kärnan",
    "Tidsbrist|Svårt att hålla uppe tempot vid sidan om",
    "Osäkerhet / Dåligt självförtroende|Tvekan kring om det håller",
  ];
  const DOMAINS = [
    "Jobb|Något inom ditt yrke eller anställning",
    "Eget företag|Något du bygger eller driver själv",
    "Sidoprojekt|En idé vid sidan av jobb eller studier",
    "Studier|Kurs, examensarbete eller eget lärande",
    "Gemenskap|Förening, ideellt eller något tillsammans med andra",
    "Annat|Beskriv själv vad det handlar om",
  ];
  const BANDWIDTH = [
    "En kort stund|< 15 minuter om dagen räcker långt",
    "En halvtimme|Cirka 30 minuter av fokus per dag",
    "En timme eller mer|Jag har gott om utrymme just nu",
  ];
  const plain = (s: string) => s.split("|")[0] ?? "";

  if (step === "dump") {
    return (
      <section className="animate-fade-up mx-auto max-w-2xl">
        <p className={eyebrow}>Steg 1 av 4 · Projekt & ambition</p>
        <h1 className={pageTitle + " mt-3"}>Skapa din plan</h1>
        <p className="mt-8 text-lg font-medium">Vad för projekt vill du skapa eller färdigställa?</p>
        <textarea
          autoFocus rows={4} value={dump} onChange={(e) => setDump(e.target.value)}
          placeholder="t.ex. Genomföra min huvudambition och färdigställa underlaget"
          className={`${card} mt-4 w-full resize-y p-6 text-base leading-relaxed outline-hidden focus:ring-2 focus:ring-ring`}
        />
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          {canCancel ? <button className="text-sm text-muted-foreground" onClick={onCancel}>Avbryt</button> : <span />}
          <button className={btnPrimary} disabled={dump.trim().length < 3} onClick={() => setStep("domain")}>
            Vidare <ArrowRight size={16} />
          </button>
        </div>
      </section>
    );
  }

  if (step === "domain") {
    const isOther = domain === DOMAINS.length - 1;
    const ready = domain !== null && (!isOther || domainCustom.trim().length > 0) && bandwidth !== null;
    return (
      <section className={`${card} animate-fade-up mx-auto max-w-2xl p-6 sm:p-10`}>
        <p className={eyebrow}>Steg 2 av 4 · Din vardag</p>
        <Choice label="Vilket livsområde hör projektet till?" options={DOMAINS} value={domain} onChange={setDomain} />
        {isOther && (
          <input autoFocus value={domainCustom} onChange={(e) => setDomainCustom(e.target.value)} placeholder="t.ex. Renovering, hälsa, flytt"
            aria-label="Beskriv livsområdet"
            className={input + " mt-3"} />
        )}
        <fieldset className="mt-10">
          <legend className="text-lg font-medium">Var befinner du dig idag?</legend>
          <p className="mt-1 text-sm text-muted-foreground">En mening räcker – t.ex. "bara en idé än så länge" eller "halvvägs men fast".</p>
          <input value={currentState} onChange={(e) => setCurrentState(e.target.value)} placeholder="t.ex. Har ett utkast som legat i tre månader"
            aria-label="Nuläge"
            className={input + " mt-3"} />
        </fieldset>
        <Choice label="Hur mycket fokusenergi har du per dag just nu?" options={BANDWIDTH} value={bandwidth} onChange={setBandwidth} />
        <div className="mt-12 flex items-center justify-between">
          <button className="text-sm text-muted-foreground" onClick={() => setStep("dump")}>Tillbaka</button>
          <button className={btnPrimary} disabled={!ready} onClick={() => setStep("q")}>Vidare <ArrowRight size={16} /></button>
        </div>
      </section>
    );
  }

  if (step === "q") {
    const ready = drive !== null && priority !== null && pitfall !== null;
    return (
      <section className={`${card} animate-fade-up mx-auto max-w-2xl p-6 sm:p-10`}>
        <p className={eyebrow}>Steg 3 av 4 · Tre frågor</p>
        <Choice label="Varför måste det här projektet existera i världen?" options={DRIVES} value={drive} onChange={setDrive} />
        <fieldset className="mt-10">
          <legend className="text-lg font-medium">Hur viktigt är det att påbörja eller bli klar med det här projektet?</legend>
          <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button key={n} onClick={() => setPriority(n)}
                className={`h-11 rounded-xl border text-sm tabular-nums transition active:scale-[0.96] ${priority === n ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-secondary"}`}>
                {n}
              </button>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>Inte så viktigt</span><span>Mycket viktigt</span></div>
          {priority !== null && (
            <p className="mt-4 animate-fade-up rounded-xl bg-champagne/40 px-4 py-3 text-sm italic">
              Varför valde du {priority} och inte en 2:a?
            </p>
          )}
        </fieldset>
        <Choice label="Vad brukar stanna av dina byggen innan mållinjen?" options={PITFALLS} value={pitfall} onChange={setPitfall} />
        <div className="mt-12 flex items-center justify-between">
          <button className="text-sm text-muted-foreground" onClick={() => setStep("domain")}>Tillbaka</button>
          <button className={btnPrimary} disabled={!ready} onClick={() => setStep("context")}>Vidare <ArrowRight size={16} /></button>
        </div>
      </section>
    );
  }

  if (step === "context") {
    return (
      <section className="animate-fade-up mx-auto max-w-2xl">
        <p className={eyebrow}>Steg 4 av 4 · Första mikrosteget</p>
        <h1 className="mt-3 text-2xl leading-snug sm:text-3xl">Skriv ett första mikrosteg (&lt; 5 min) för att skapa omedelbart momentum</h1>
        <input autoFocus value={micro} onChange={(e) => setMicro(e.target.value)} placeholder="t.ex. Skriv en rå rubrik i utkastet"
          className={`${card} mt-8 w-full px-6 py-5 text-base outline-hidden focus:ring-2 focus:ring-ring`} />
        <p className="mt-8 text-sm font-medium">Måldatum (Valfritt)</p>
        <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} aria-label="Måldatum"
          className="mt-2 rounded-xl border bg-card px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4">
          <button className="text-sm text-muted-foreground" onClick={() => setStep("q")}>Tillbaka</button>
          <button className={btnPrimary} disabled={!micro.trim() || aiLoading} onClick={() => build(true)}>
            {aiLoading ? <><Loader2 size={16} className="animate-spin" /> Bryter ner din ambition i 4 lugna faser…</> : <>Skapa din plan & Se nästa steg <ArrowRight size={16} /></>}
          </button>
        </div>
        {aiError && (
          <div role="alert" className={`${card} mt-6 p-5 text-sm`}>
            <p>{aiError}</p>
            <button className="mt-3 text-sm underline" onClick={() => build(false)}>Använd den inbyggda mallen istället</button>
          </div>
        )}
      </section>
    );
  }

  if (!plan) return null;
  const first = plan.phases[0]?.tasks[0];
  const ready = cleanPhases(plan.phases);
  const firstReady = ready[0]?.tasks[0];
  const approve = (focus: boolean) => onApprove({ ...plan, phases: ready }, focus);

  return (
    <section className="animate-fade-up">
      <p className={eyebrow}>Din 4-fasplan</p>
      {editing === "title" ? (
        <input autoFocus defaultValue={plan.title} aria-label="Redigera mål"
          onBlur={(e) => { if (e.target.value.trim()) setPlan({ ...plan, title: e.target.value.trim() }); setEditing(null); }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className="mt-3 w-full rounded-xl border bg-card px-4 py-2 font-serif text-2xl tracking-tight outline-hidden focus:ring-2 focus:ring-ring sm:text-3xl" />
      ) : (
        <h1 className={pageTitle + " mt-3 flex items-start gap-4"}>
          <span className="min-w-0">{plan.title}</span>
          <button className="mt-2.5 inline-flex shrink-0 items-center gap-1.5 font-sans text-xs font-normal tracking-normal text-muted-foreground hover:text-foreground" onClick={() => setEditing("title")}><Pencil size={12} /> Redigera</button>
        </h1>
      )}
      <p className="mt-3 text-sm text-muted-foreground">
        {[plan.budget, plan.deadline ? `Deadline ${fmtDate(plan.deadline)}` : "Ingen fast deadline"].filter(Boolean).join(" · ")}
      </p>
      <p className="mt-6 max-w-2xl text-sm leading-relaxed text-muted-foreground">Planen är ett utkast. Skriv direkt i stegen, lägg till nya eller ta bort dem som inte behövs – ingenting är hugget i sten.</p>
      <div className="mt-8"><PhaseEditor phases={plan.phases} onChange={(phases) => setPlan({ ...plan, phases })} firstId={first?.id} /></div>
      {firstReady && (
        <div className="mt-6 rounded-2xl bg-champagne/60 p-6 sm:p-7">
          <p className="text-lg">Vill du ta ett första mikrosteg?</p>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"><Clock size={14} className="shrink-0 text-sand-deep" /> <span className="min-w-0">{firstReady.title}</span> <span className="text-muted-foreground">· &lt; 5 min</span></p>
        </div>
      )}
      <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
        <button className={btnGhost} onClick={() => setStep("q")}>Justera val</button>
        <div className="flex flex-wrap items-center gap-2"><Button variant="ghost" size="lg" className="h-11 px-5 text-sm" disabled={!firstReady} onClick={() => approve(false)}>Spara och börja senare</Button><Button className="h-auto min-h-11 whitespace-normal px-6 py-2.5" disabled={!firstReady} onClick={() => approve(true)}>Ta första steget nu (5 min) <ArrowRight size={16} /></Button></div>
      </div>
    </section>
  );
}

function Choice({ label, options, value, onChange }: { label: string; options: string[]; value: number | null; onChange: (i: number) => void }) {
  return (
    <fieldset className="mt-10 first-of-type:mt-6">
      <legend className="text-lg font-medium">{label}</legend>
      <div className={`mt-4 grid gap-2 ${options.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {options.map((opt, i) => (
          <button key={opt} onClick={() => onChange(i)}
            className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 text-left text-sm transition ${value === i ? "border-sand-deep bg-champagne/60" : "bg-background hover:bg-secondary"}`}>
            <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${value === i ? "border-primary bg-primary text-primary-foreground" : ""}`}>
              {value === i && <Check size={10} />}
            </span>
            <span className="min-w-0 font-medium">{opt.split("|")[0]}{opt.includes("|") && <span className="mt-1 block text-xs font-normal leading-relaxed text-muted-foreground">{opt.split("|")[1]}</span>}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/* ---------------- Screen 2: Morgonvyn ---------------- */
function Gateway(props: {
  data: AppData; project: Project | undefined; live: Project[]; choices: Task[]; selected: string | null; setSelected: (id: string) => void;
  today: string; now: number; onStart: (id: string) => void; resume?: Task | undefined; onSnooze: () => void; onWake: () => void; onDefer: (days: number) => void;
  onRecovery: () => void; onSwitch: (id: string) => void; onNew: () => void;
  onRename: (id: string, title: string) => void; onOverview: () => void;
  routines: Routine[]; routineDone: string[]; onToggleRoutine: (stepId: string, title: string) => void;
  onSession: (() => void) | undefined; onRoutines: () => void;
  onStartRoutine: (routineId: string) => void; onRoutineNote: (routineId: string, stepId: string, note: string) => void;
  onSwap: (a: string, b: string) => void;
  pendingSession: string | null; onResumeSession: () => void; onDropSession: () => void;
}) {
  const { data, project, live, choices, selected, setSelected, today, now } = props;
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const restedToday = data.historyLog.some((e) => e.date === today && e.status === "RECOVERY");
  const snoozed = data.snoozeUntil !== null && now < data.snoozeUntil;
  const others = live.filter((p) => p.id !== project?.id);
  const todayRoutines = <TodayRoutines routines={props.routines} done={props.routineDone} onToggle={props.onToggleRoutine} onNote={props.onRoutineNote} onStart={props.onSession ? props.onStartRoutine : undefined} />;
  const pending = props.pendingSession && (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sand-deep/30 bg-champagne/40 p-5 text-left sm:p-6">
      <div className="min-w-0"><p className={eyebrow}>Pågående arbetspass</p><p className="mt-1.5 text-sm">{props.pendingSession} – passet väntar där du lämnade det.</p></div>
      <div className="flex flex-wrap items-center gap-1"><Button onClick={props.onResumeSession}><Play /> Återgå till passet</Button><Button variant="ghost" size="sm" onClick={props.onDropSession}>Släpp passet</Button></div>
    </div>
  );

  if (!project) {
    return (
      <section className="animate-fade-up text-center">
        <h1 className={pageTitle}>Alla projekt vilar just nu.</h1>
        <p className="mt-3 text-muted-foreground">Det är helt i sin ordning. Du hittar dem i menyn när du vill.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {props.onSession && <button className={btnPrimary} onClick={props.onSession}><Timer size={15} /> Starta arbetspass</button>}
          <button className={btnGhost} onClick={props.onNew}><Plus size={15} /> Ny ambition</button>
        </div>
        {pending}
        <div className="text-left">{todayRoutines}</div>
      </section>
    );
  }

  return (
    <section className="animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
        <div className="min-w-0">
          <p className={eyebrow + " flex items-center gap-2"}><Sun size={14} className="text-sand-deep" /> Idag</p>
          <h1 className={pageTitle + " mt-3"}>Dina nästa steg</h1>
        </div>
        {props.onSession && <button className={btnPrimary} onClick={props.onSession}><Timer size={15} /> Starta arbetspass</button>}
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <span>{project.title} · Fas {Math.min(currentPhaseIndex(project) + 1, 4)} av 4</span>
        <button className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-foreground" onClick={props.onOverview}><Target size={12} /> Ambitionsöversikt</button>
      </p>

      {pending}
      {props.resume && <div className="mt-8 rounded-2xl border border-sand-deep/30 bg-champagne/40 p-5 sm:p-6"><p className={eyebrow}>Påbörjat · {props.resume.title}</p><p className="mt-2 text-sm">Här var du: {props.resume.resumeNote || "Du påbörjade det här steget."} – Vill du fortsätta?</p><Button className="mt-4" onClick={() => props.resume && props.onStart(props.resume.id)}>Fortsätt steget <Play size={14} /></Button></div>}

      {restedToday ? (
        <div className={`${card} mt-8 px-6 py-12 text-center`}>
          <Leaf className="mx-auto text-sand-deep" size={20} />
          <p className="mt-4 text-2xl">Du har gjort det bra idag!</p>
          <p className="mt-2 text-sm text-muted-foreground">Planerad återhämtning. En vilodag bevarar din kognitiva energi.</p>
        </div>
      ) : !choices.length ? (
        <div className={`${card} mt-8 px-6 py-12 text-center`}>
          <p className="text-2xl">Inget väntar på dig idag.</p>
          <p className="mt-2 text-sm text-muted-foreground">Stegen ligger lugnt kvar till sin dag.</p>
        </div>
      ) : (
        <>
          <div className={`mt-8 grid gap-4 sm:grid-cols-2 transition-opacity duration-700 ${snoozed ? "opacity-50" : ""}`}>
            {choices.map((t) => {
              const on = selected === t.id;
              if (editing === t.id) {
                return (
                  <div key={t.id} className={`${card} p-6 sm:p-7`}>
                    <input autoFocus defaultValue={t.title} aria-label="Redigera steg"
                      onBlur={(e) => { if (e.target.value.trim()) props.onRename(t.id, e.target.value.trim()); setEditing(null); }}
                      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                      className="w-full rounded-xl border bg-background px-4 py-3 text-lg outline-hidden focus:ring-2 focus:ring-ring" />
                  </div>
                );
              }
              return (
                <div key={t.id}
                  className={`${card} flex flex-col p-6 text-left transition sm:p-7 ${on ? "border-sand-deep ring-2 ring-accent" : ""}`}>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs text-muted-foreground"><Clock size={12} />&lt; 5 min</span>
                    <span className="flex items-center gap-3">
                      <button aria-label="Redigera" className="text-muted-foreground hover:text-foreground" onClick={(e) => { e.stopPropagation(); setEditing(t.id); }}><Pencil size={14} /></button>
                      <span className={`grid h-5 w-5 place-items-center rounded-full border ${on ? "border-primary bg-primary text-primary-foreground" : ""}`}>{on && <Check size={12} />}</span>
                    </span>
                  </div>
                  <p className="mt-5 flex-1 font-serif text-xl leading-snug tracking-tight">{t.title}</p>
                  <Button className="mt-7 h-auto min-h-11 w-full whitespace-normal py-2.5" onClick={() => props.onStart(t.id)}>Jag vill ta ett mikrosteg! <ArrowRight size={14} /></Button>
                  <Button variant="link" className="mt-2 h-auto w-full whitespace-normal py-1.5 text-xs font-normal text-muted-foreground" onClick={() => { setSelected(t.id); setMenu(!menu); }}>Börja senare (skuldfri förskjutning)</Button>
                </div>
              );
            })}
          </div>
          {choices.length > 1 && !snoozed && (
            <button className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground" onClick={() => { const [x, y] = choices; if (x && y) props.onSwap(x.id, y.id); }}>
              <ArrowUpDown size={12} /> Byt ordning
            </button>
          )}

          {snoozed ? (
            <div className="mt-10 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span className="h-2 w-2 animate-pulse rounded-full bg-sand-deep" />
              Vilar i bakgrunden till {new Date(data.snoozeUntil ?? now).toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" })}.
              <button className="underline underline-offset-4" onClick={props.onWake}>Jag är redo nu</button>
            </div>
          ) : (
            <div>
                {menu && (
                  <div className={`${card} animate-fade-up mt-3 grid max-w-sm gap-1 p-2`}>
                    <MenuItem icon={<Pause size={15} />} label="+30 minuters lugn vila" onClick={() => { setMenu(false); props.onSnooze(); }} />
                    <MenuItem icon={<CalendarArrowUp size={15} />} label="Flytta varsamt till imorgon" onClick={() => { setMenu(false); props.onDefer(1); }} />
                    <MenuItem icon={<CalendarArrowUp size={15} />} label="Flytta till nästa vecka" onClick={() => { setMenu(false); props.onDefer(7); }} />
                    <MenuItem icon={<Leaf size={15} />} label="Markera som planerad återhämtning" onClick={() => { setMenu(false); props.onRecovery(); }} />
                    {others.map((p) => <MenuItem key={p.id} icon={<Shuffle size={15} />} label={`Byt till: ${p.title}`} onClick={() => { setMenu(false); props.onSwitch(p.id); }} />)}
                  </div>
                )}
            </div>
          )}
        </>
      )}
      {todayRoutines}
      <button className="mt-8 inline-flex items-center gap-2 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={props.onRoutines}><Repeat size={14} /> Rutiner &amp; Närvaro</button>
    </section>
  );
}

function MenuItem({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-secondary">
      <span className="shrink-0 text-sand-deep">{icon}</span><span className="min-w-0 truncate">{label}</span>
    </button>
  );
}

/* ---------------- History (shared) ---------------- */
function HistoryList({ log, today, range }: { log: LogEntry[]; today: string; range: 7 | 30 }) {
  const days = useMemo(() => {
    const out: [string, LogEntry[]][] = [];
    for (let i = 0; i < range; i++) {
      const d = addDays(today, -i);
      const entries = log.filter((e) => e.date === d);
      if (entries.length || d === today) out.push([d, entries]);
    }
    return out;
  }, [log, today, range]);

  return (
    <ul className="divide-y">
      {days.map(([date, entries]) => {
        const done = entries.filter((e) => e.status === "COMPLETED");
        const rest = entries.some((e) => e.status === "RECOVERY");
        const isToday = date === today;
        return (
          <li key={date} className={`flex items-start gap-3 py-3 text-sm ${isToday && done.length ? "-mx-3 rounded-xl bg-champagne/60 px-3" : ""}`}>
            <span className="w-14 shrink-0 text-xs text-muted-foreground">{isToday ? "Idag" : fmtDate(date)}</span>
            {done.length ? (
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                {isToday && <span className="text-xs font-medium text-sand-deep">Titta vad jag har gjort idag!</span>}
                {done.map((e, i) => <span key={i} className="flex items-center gap-2"><Check size={13} className="shrink-0 text-sand-deep" />{e.taskName}</span>)}
              </span>
            ) : rest ? (
              <span className="flex items-center gap-2 text-muted-foreground"><Leaf size={13} className="text-sand-deep" /> Planerad återhämtning</span>
            ) : isToday ? (
              <span className="text-muted-foreground">Dagen är fortfarande öppen.</span>
            ) : (
              <span className="flex flex-col gap-0.5">
                <span className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground"><Coffee size={13} /> Andra prioriteringar</span>
                <span className="text-xs text-muted-foreground">Du gjorde det bra, även om inget blev gjort här. Kanske åstadkom du något annat viktigt?</span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function RangeToggle({ range, setRange }: { range: 7 | 30; setRange: (r: 7 | 30) => void }) {
  return (
    <div className="flex gap-1 text-xs">
      {([7, 30] as const).map((r) => (
        <button key={r} onClick={() => setRange(r)} className={`rounded-full px-2.5 py-1 ${range === r ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary"}`}>{r} dagar</button>
      ))}
    </div>
  );
}

/* ---------------- Screen 4: Avslut ---------------- */
function Completion({ data, today, project, onNext, onReflect, onClose }: { data: AppData; today: string; project: Project | undefined; onNext: () => void; onReflect: (text: string) => void; onClose: () => void }) {
  const [reflection, setReflection] = useState("");
  const [saved, setSaved] = useState(false);
  const save = () => { if (reflection.trim()) { onReflect(reflection); setReflection(""); setSaved(true); } };
  const next = todaysChoices(project, today)[0];
  const [range, setRange] = useState<7 | 30>(7);
  const started = data.projects.filter((p) => p.phases.some((ph) => ph.tasks.some((t) => t.done))).length;

  return (
    <section className="animate-fade-up">
      <div className="text-center">
        <h1 className={pageTitle + " mx-auto max-w-lg"}>Bra gjort! Ett första steg framåt</h1>
        <div className="mx-auto mt-10 max-w-lg text-left">
          <label htmlFor="reflection" className="text-sm font-medium">Lärde du dig något eller fick du ny inspiration?</label>
          <textarea id="reflection" value={reflection} onChange={(e) => { setReflection(e.target.value); setSaved(false); }} rows={3} placeholder="Valfritt…" className="mt-3 w-full rounded-xl border bg-card p-4 text-sm leading-relaxed outline-hidden focus:ring-2 focus:ring-ring" />
          <div className="mt-2 flex items-center justify-between gap-3"><span role="status" className="text-xs text-muted-foreground">{saved ? "Sparat till ambitionens anteckningar" : project?.title}</span><Button variant="ghost" size="sm" disabled={!reflection.trim()} onClick={save}><Save /> Spara</Button></div>
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button size="lg" className="h-11 px-6 text-sm" disabled={!next} onClick={() => { save(); onNext(); }}>Ta nästa steg <ArrowRight size={14} /></Button>
          <Button variant="outline" className="h-auto min-h-11 whitespace-normal px-6 py-2.5" onClick={() => { save(); onClose(); }}>Stäng loopen – bra jobbat idag!</Button>
        </div>
      </div>

      <div className="mt-16 grid gap-4 sm:grid-cols-3">
      <div className={`${card} p-6 sm:p-7`}>
        <p className={eyebrow}>Aktiverade planer</p>
        <p className="mt-4 font-serif text-5xl font-light tabular-nums tracking-tight">{started}</p>
      </div>

      <div className={`${card} min-w-0 p-6 sm:col-span-2 sm:p-7`}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className={eyebrow}>Senast gjort</p>
          <RangeToggle range={range} setRange={setRange} />
        </div>
        <HistoryList log={data.historyLog} today={today} range={range} />
      </div>
      </div>
    </section>
  );
}

/* ---------------- Ambitionsöversikt ---------------- */
function progressOf(p: Project) {
  const all = p.phases.flatMap((ph) => ph.tasks);
  const done = all.filter((t) => t.done).length;
  return { done, total: all.length, pct: all.length ? Math.round((done / all.length) * 100) : 0 };
}

function AmbitionCard({ p, onEdit, onPause, onResume }: {
  p: Project; onEdit: (patch: Partial<Project>) => void; onPause: () => void; onResume: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(p.title);
  const [deadline, setDeadline] = useState(p.deadline ?? "");
  const { done, total, pct } = progressOf(p);
  const fin = isFinished(p);
  return (
    <div className="rounded-2xl border bg-card p-5 text-sm">
      {editing ? (
        <div className="grid gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Titel"
            className="rounded-xl border bg-background px-4 py-2.5 outline-hidden focus:ring-2 focus:ring-ring" />
          <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} aria-label="Måldatum"
            className="rounded-xl border bg-background px-4 py-2.5 outline-hidden focus:ring-2 focus:ring-ring" />
          <div className="flex justify-end gap-3 text-xs">
            <button className="text-muted-foreground" onClick={() => setEditing(false)}>Avbryt</button>
            <button className="font-medium underline underline-offset-4" onClick={() => { onEdit({ title: title.trim() || p.title, deadline: deadline || null }); setEditing(false); }}>Spara</button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <span className="min-w-0 font-medium">{p.title}</span>
            <button className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-foreground" onClick={() => setEditing(true)}><Pencil size={11} /> Redigera</button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {p.deadline ? `Måldatum ${fmtDate(p.deadline)}` : "Inget måldatum"} · {fin ? "Alla faser klara" : `Fas ${currentPhaseIndex(p) + 1} av 4`} · {total - done} steg kvar{p.paused ? " · Vilar" : ""}
          </p>
          <div className="mt-3 flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-sand-deep" style={{ width: `${pct}%` }} /></div>
            <span className="w-10 text-right text-xs tabular-nums">{pct}%</span>
          </div>
          {!fin && (
            <div className="mt-3 text-right">
              {p.paused
                ? <button className="inline-flex items-center gap-1 text-xs underline underline-offset-4" onClick={onResume}><Play size={11} /> Väck</button>
                : <button className="inline-flex items-center gap-1 text-xs underline underline-offset-4" onClick={onPause}><Pause size={11} /> Vila</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ---------------- Hamburgermeny ---------------- */
export type Tab = "ambitions" | "routines" | "archive" | "history" | "projects" | "settings";
function SideMenu(props: {
  data: AppData; today: string; initialTab: Tab | null; onClose: () => void; onNew: () => void; onOpen: (id: string) => void;
  onPause: (id: string) => void; onResume: (id: string) => void; onEdit: (id: string, patch: Partial<Project>) => void;
  onIdea: (t: string) => void; onRemoveIdea: (id: string) => void; onRemoveNote: (id: string) => void;
  onState: (s: AppState) => void; onPanic: () => void; onNudge: () => void; onReset: () => void;
  onSaveRoutine: (r: Routine) => void; onRemoveRoutine: (id: string) => void;
}) {
  const { data, today } = props;
  const [tab, setTab] = useState<Tab | null>(props.initialTab);
  const [idea, setIdea] = useState("");
  const [range, setRange] = useState<7 | 30>(7);
  const active = data.projects.filter((p) => !p.paused && !isFinished(p));
  const resting = data.projects.filter((p) => p.paused);
  const archive = [
    ...data.ideas.map((i) => ({ id: i.id, date: i.date, text: i.text, kind: "Idé" as const, sub: "" })),
    ...data.scratchpadBank.map((n) => ({ id: n.id, date: n.date, text: n.text, kind: "Tanke" as const, sub: n.project ?? "" })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));
  const tabs: [Tab, string, React.ReactNode, number?][] = [
    ["ambitions", "Ambitionsöversikt", <Target size={16} />, data.projects.length],
    ["routines", "Rutiner & Närvaro", <Repeat size={16} />, data.routines.length],
    ["archive", "Idé- & Tankearkiv", <Lightbulb size={16} />, archive.length],
    ["history", "Senast gjort", <History size={16} />],
    ["projects", "Aktiva & vilande projekt", <FolderOpen size={16} />],
    ["settings", "Nollställ & demo", <Settings2 size={16} />],
  ];
  const current = tabs.find((t) => t[0] === tab);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-foreground/15 animate-fade-up" onMouseDown={(e) => { if (e.target === e.currentTarget) props.onClose(); }}>
      <aside role="dialog" aria-label="Meny" className="flex h-full w-full max-w-md flex-col border-l bg-background shadow-soft">
        <div className="flex items-center justify-between border-b px-6 py-5">
          {tab ? (
            <button className="text-sm text-muted-foreground hover:text-foreground" onClick={() => setTab(null)}>← Meny</button>
          ) : <span className="text-lg font-medium">Meny</span>}
          <button aria-label="Stäng menyn" onClick={props.onClose} className="text-muted-foreground hover:text-foreground"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-7">
          {!tab && (
            <>
              <button className={btnPrimary + " w-full"} onClick={props.onNew}><Plus size={15} /> Ny ambition</button>
              <ul className="mt-6 grid gap-1">
                {tabs.map(([id, label, icon, n]) => (
                  <li key={id}>
                    <button onClick={() => setTab(id)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm hover:bg-secondary">
                      <span className="text-sand-deep">{icon}</span><span className="flex-1">{label}</span>
                      {n ? <span className="text-xs text-muted-foreground">{n}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {current && <h2 className="mb-5 text-xl">{current[1]}</h2>}

          {tab === "ambitions" && (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
              {data.projects.length ? data.projects.map((p) => (
                <div key={p.id} className="grid grid-cols-[minmax(0,1fr)] gap-2">
                <button onClick={() => props.onOpen(p.id)} className="inline-flex items-center justify-between gap-3 rounded-2xl border bg-card px-5 py-3.5 text-left text-sm hover:bg-secondary">
                  <span className="truncate font-medium">{p.title}</span><span className="shrink-0 text-xs text-muted-foreground">Öppna översikt →</span>
                </button>
                <AmbitionCard p={p} onEdit={(patch) => props.onEdit(p.id, patch)} onPause={() => props.onPause(p.id)} onResume={() => props.onResume(p.id)} />
                </div>
              )) : <Empty>Inga ambitioner än.</Empty>}
            </div>
          )}

          {tab === "routines" && <RoutinesPanel routines={data.routines} onSave={props.onSaveRoutine} onRemove={props.onRemoveRoutine} />}

          {tab === "projects" && (
            <div className="grid gap-6">
              <Group title="Aktiva">
                {active.length ? active.map((p) => (
                  <Row key={p.id} title={p.title} sub={`Fas ${Math.min(currentPhaseIndex(p) + 1, 4)} av 4`}
                    action={<button className="inline-flex items-center gap-1 text-xs underline underline-offset-4" onClick={() => props.onPause(p.id)}><Pause size={11} /> Vila</button>} />
                )) : <Empty>Inga aktiva projekt.</Empty>}
              </Group>
              <Group title="Vilande">
                {resting.length ? resting.map((p) => (
                  <Row key={p.id} title={p.title} sub="Vilar tryggt"
                    action={<button className="inline-flex items-center gap-1 text-xs underline underline-offset-4" onClick={() => props.onResume(p.id)}><Play size={11} /> Väck</button>} />
                )) : <Empty>Inga vilande projekt.</Empty>}
              </Group>
            </div>
          )}

          {tab === "archive" && (
            <>
              <p className="text-sm text-muted-foreground">Sparade tankeskisser, sidotankar och idéer – samlat på ett ställe.</p>
              <div className="mt-4 flex gap-2">
                <input value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Ny idé…"
                  onKeyDown={(e) => { if (e.key === "Enter" && idea.trim()) { props.onIdea(idea.trim()); setIdea(""); } }}
                  className="min-w-0 flex-1 rounded-xl border bg-card px-4 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
                <button className={btnGhost + " px-5"} disabled={!idea.trim()} onClick={() => { props.onIdea(idea.trim()); setIdea(""); }}>Spara</button>
              </div>
              <ul className="mt-5 grid gap-2">
                {archive.length ? archive.map((i) => (
                  <li key={i.id} className={`${card} flex items-start gap-3 p-4 text-sm`}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs text-muted-foreground">{i.kind} · {i.date === today ? "Idag" : fmtDate(i.date)}{i.sub ? ` · ${i.sub}` : ""}</span>
                      <span className="mt-1 block whitespace-pre-wrap leading-relaxed">{i.text}</span>
                    </span>
                    <button aria-label="Ta bort" className="text-muted-foreground hover:text-foreground" onClick={() => (i.kind === "Idé" ? props.onRemoveIdea(i.id) : props.onRemoveNote(i.id))}><X size={14} /></button>
                  </li>
                )) : <Empty>Arkivet är tomt.</Empty>}
              </ul>
            </>
          )}

          {tab === "history" && (
            <>
              <div className="mb-3 flex justify-end"><RangeToggle range={range} setRange={setRange} /></div>
              <HistoryList log={data.historyLog} today={today} range={range} />
              {data.sessions.length > 0 && (
                <div className="mt-8">
                  <p className={eyebrow}>Arbetspass</p>
                  <ul className="mt-2 divide-y text-sm">
                    {data.sessions.slice(0, 10).map((s) => (
                      <li key={s.id} className="flex items-start gap-3 py-3">
                        <span className="w-14 shrink-0 text-xs text-muted-foreground">{s.date === today ? "Idag" : fmtDate(s.date)}</span>
                        <span className="min-w-0 flex-1">{s.title}<span className="block text-xs text-muted-foreground">{s.items.length ? `${s.minutes} min · ${s.items.length} steg` : `Dök upp i ${s.minutes} min`}</span></span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {tab === "settings" && (
            <div className="grid gap-6">
              <Group title="Visa vy">
                <div className="flex flex-wrap gap-2">
                  {([["INTAKE", "Intake"], ["GATEWAY", "Morgonvy"], ["ACTIVE_FOCUS", "Fokus"], ["COMPLETION_REST", "Avslut"]] as [AppState, string][]).map(([s, l]) => (
                    <button key={s} onClick={() => props.onState(s)} className={`rounded-full border px-3 py-1.5 text-xs hover:bg-secondary ${data.appState === s ? "bg-secondary" : ""}`}>{l}</button>
                  ))}
                </div>
              </Group>
              <Group title="Simulera">
                <div className="flex flex-wrap gap-2">
                  <button onClick={props.onPanic} className="rounded-full border px-3 py-1.5 text-xs hover:bg-secondary">Panikspärren</button>
                  <button onClick={props.onNudge} className="rounded-full border px-3 py-1.5 text-xs hover:bg-secondary">Påminnelse</button>
                </div>
              </Group>
              <Group title="Data">
                <p className="text-xs text-muted-foreground">Allt sparas bara i den här webbläsaren.</p>
                <button onClick={props.onReset} className={btnGhost + " mt-2"}><RotateCcw size={14} /> Nollställ allt</button>
              </Group>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div><p className={eyebrow + " mb-2"}>{title}</p><div className="grid gap-2">{children}</div></div>
);
const Row = ({ title, sub, action }: { title: string; sub: string; action?: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-sm">
    <span className="min-w-0"><span className="block truncate">{title}</span><span className="text-xs text-muted-foreground">{sub}</span></span>
    {action}
  </div>
);
const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

/* ---------------- Panikspärren ---------------- */
function PanicModal({ projects, onPause, onContinue, onCancel }: {
  projects: Project[]; onPause: (id: string) => void; onContinue: () => void; onCancel: () => void;
}) {
  const [choosing, setChoosing] = useState(false);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/20 px-4 backdrop-blur-sm animate-fade-up" role="dialog" aria-modal="true" aria-labelledby="panic-title">
      <div className={`${card} relative w-full max-w-md p-8 sm:p-9`}>
        <button aria-label="Stäng" className="absolute right-4 top-4 text-muted-foreground hover:text-foreground" onClick={onCancel}><X size={16} /></button>
        <ShieldCheck className="text-sand-deep" size={22} />
        <h2 id="panic-title" className="mt-4 text-2xl">Känns det mycket just nu?</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Att hålla för många aktiva projekt igång samtidigt skapar oro och kognitiv utmattning. Vill du låta ett projekt VILA en stund?
        </p>
        {choosing ? (
          <ul className="mt-6 grid gap-2">
            {projects.length ? projects.map((p) => (
              <li key={p.id}>
                <button onClick={() => onPause(p.id)} className="flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm hover:bg-secondary">
                  <span className="min-w-0 truncate">{p.title}</span><Pause size={14} className="shrink-0 text-sand-deep" />
                </button>
              </li>
            )) : <li className="text-sm text-muted-foreground">Inga aktiva projekt att vila.</li>}
            <button className="mt-2 text-xs text-muted-foreground underline underline-offset-4" onClick={() => setChoosing(false)}>Tillbaka</button>
          </ul>
        ) : (
          <div className="mt-8 grid gap-2">
            <button className={btnPrimary} onClick={() => setChoosing(true)}><Pause size={15} /> Låt ett projekt vila</button>
            <button className={btnGhost} onClick={onContinue}>Fortsätt ändå, medvetet</button>
          </div>
        )}
      </div>
    </div>
  );
}
