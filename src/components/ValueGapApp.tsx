import { LANGUAGES, loadLang, locale, setLang, tr, type Lang } from "@/lib/i18n";
import { useEffect, useMemo, useState } from "react";
import { loadAppData, saveAppData } from "@/lib/dbSync";
import AmbitionOverview from "@/components/AmbitionOverview";
import FocusSession, { StepDone, StepParked } from "@/components/FocusSession";
import OverviewPage, { ProjectCelebration } from "@/components/OverviewPage";
import GreetingPicker from "@/components/GreetingPicker";
import { Button } from "@/components/ui/button";
import AiKeySettings from "@/components/AiKeySettings";
import FeedbackNotes from "@/components/FeedbackNotes";
import WorkSession, { type SavedSession } from "@/components/WorkSession";
import PhaseEditor, { cleanPhases } from "@/components/PhaseEditor";
import { clearStored, loadStored, FOCUS_TIMER_KEY, WORK_SESSION_KEY } from "@/lib/timer";
import RoutinesPanel from "@/components/RoutinesPanel";
import TodayChoice from "@/components/TodayChoice";
import AreasPanel from "@/components/AreasPanel";
import PlanningLab, { SandboxBadge } from "@/components/PlanningLab";
import AreaPicker from "@/components/AreaPicker";
import LinksEditor from "@/components/LinksEditor";
import { openedLinks, openLinks } from "@/lib/links";
import { generatePlanWithOpenAI, getOpenAIKey, PlanError } from "@/lib/openaiPlan";
import { loadShareTime, saveShareTime, timeHistory, timeHistoryLine } from "@/lib/timeHistory";
import { Loader2 } from "lucide-react";
import {
  ArrowRight, Check, Clock, Feather, Lock, Sun, Moon, Pause, Leaf,
  Plus, Pencil, RotateCcw, ShieldCheck, X, Play, Coffee, Menu,
  Lightbulb, History, Settings2, Save, Target, Repeat, Layers, FlaskConical,
} from "lucide-react";
import {
  type AppData, type AppState, type Project, type Task, type LogEntry,
  emptyData, generatePlan, todaysChoices, shouldTriggerPanic,
  todayKey, addDays, closeDays, openingView, currentPhaseIndex, uid, beginTask, logEffort, addReflection,
  type Routine, completeTask, reopenTask, toggleRoutineStep, closeSession, routinesDue, doneRoutineIds, sessionTracks, routineTrackId, swapTasks, setRoutineStepNote,
  type Area, todayOptions, removeArea, type ResourceLink, cleanLinks, linksToOpen,
  isFinished, removeProject, greetingOf, GREETINGS,
} from "@/lib/valuegap";

const card = "rounded-xl border bg-card";
const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 min-h-11 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary-hover active:scale-[0.98] disabled:opacity-40";
const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-full border bg-card px-6 min-h-11 py-2.5 text-sm font-medium text-foreground transition hover:bg-secondary active:scale-[0.98] disabled:opacity-40";
const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre";
const pageTitle = "text-4xl leading-[1.1] md:text-[42px] lg:text-5xl";
const input = "w-full rounded-xl border bg-background px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring";
const fmtDate = (d: string) => new Date(d + "T12:00:00").toLocaleDateString(locale(), { day: "numeric", month: "short" });

const VIEW_NAMES: Record<AppState, string> = { INTAKE: "Create plan", GATEWAY: "Today's view", ACTIVE_FOCUS: "Focus session", COMPLETION_REST: "Wrap-up" };

export default function ValueGapApp() {
  const [data, setData] = useState<AppData>(emptyData);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  // "new" when the guard stepped in before a new ambition, "manual" when the user asked for it.
  const [panic, setPanic] = useState<false | "manual" | "new">(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<Tab | null>(null);
  const [now, setNow] = useState(Date.now());
  const [closed, setClosed] = useState(false);
  const [loopClosed, setLoopClosed] = useState(false);
  const [overviewId, setOverviewId] = useState<string | null>(null);
  // The page that lists every plan and routine.
  const [page, setPage] = useState<"overview" | null>(null);
  // A step was just checked off in the focus session: wait for the user's choice before anything continues.
  const [stepDone, setStepDone] = useState<{ title: string; projectId: string | null } | null>(null);
  const [celebrateId, setCelebrateId] = useState<string | null>(null);
  // The user stopped on a step without finishing it: the effort is named before anything else happens.
  const [parked, setParked] = useState<{ title: string; minutes: number; projectTitle: string } | null>(null);
  // The Planning Lab sandbox covers the main view while open; it keeps its own state.
  const [lab, setLab] = useState(false);
  const [session, setSession] = useState<{ track: string | null; resume: boolean } | null>(null);
  const [pendingSession, setPendingSession] = useState<string | null>(null);
  // Held in state only so a language change re-renders every text.
  const [lang, setLanguage] = useState<Lang>("en");
  const [heldLinks, setHeldLinks] = useState<ResourceLink[]>([]);
  const today = todayKey(new Date(now));

  useEffect(() => {
    let alive = true;
    loadAppData().catch(() => emptyData).then((loadedData) => {
      if (!alive) return;
      const t = todayKey();
      const d = { ...loadedData, historyLog: closeDays(loadedData.historyLog, loadedData.lastOpenDate, t), lastOpenDate: t };
      d.appState = openingView(d);
      setData(d);
      setLanguage(loadLang());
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
  const options = todayOptions(data, today);
  /** Returns the id of the area with this name, creating it when it is new. */
  const addArea = (name: string) => {
    const found = data.areas.find((a) => a.name.toLowerCase() === name.trim().toLowerCase());
    if (found) return found.id;
    const id = uid();
    setData((d) => ({ ...d, areas: [...d.areas, { id, name: name.trim() }] }));
    return id;
  };
  const moveToArea = <T extends { id: string; areaId?: string | undefined }>(list: T[], id: string, areaId: string | null): T[] =>
    list.map((x) => { if (x.id !== id) return x; const { areaId: _old, ...rest } = x; return (areaId ? { ...rest, areaId } : rest) as T; });
  const toggleRoutine = (stepId: string, title: string) => setData((d) => toggleRoutineStep(d, stepId, title, today));
  /** Leave whatever sits on top of the main views. */
  const leave = () => { setLab(false); setSession(null); setOverviewId(null); setPage(null); setCelebrateId(null); setStepDone(null); setParked(null); };
  const openSession = (track?: string | null, resume = false) => { leave(); setMenuOpen(false); setSession({ track: track ?? project?.id ?? null, resume }); window.scrollTo(0, 0); };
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
    leave(); setSelected(id); setLoopClosed(false);
    // Opened straight from the click, so the browser lets the tools through. Tools already opened in this visit stay as they are.
    setHeldLinks(openLinks(linksToOpen(data.projects.find((p) => p.id === ambitionId), openedLinks())));
    setData((d) => ({ ...d, activeId: ambitionId, focusTaskId: id, appState: "ACTIVE_FOCUS", projects: d.projects.map((p) => p.id === ambitionId ? { ...p, paused: false, phases: p.phases.map((ph) => ({ ...ph, tasks: ph.tasks.map((t) => (t.id === id ? beginTask(t) : t)) })) } : p) }));
  };
  /** Check off any step, in any order, or undo a check. Finishing the last one celebrates the project. */
  const toggleStep = (id: string, done: boolean) => {
    if (!done) { setData((d) => reopenTask(d, id, today)); return; }
    const doneAt = new Date().toISOString();
    const owner = completeTask(data, id, today, doneAt).projects.find((p) => p.phases.some((ph) => ph.tasks.some((t) => t.id === id)));
    setData((d) => completeTask(d, id, today, doneAt));
    if (owner && isFinished(owner)) { leave(); setCelebrateId(owner.id); window.scrollTo(0, 0); }
  };
  const resume = project?.phases.flatMap((ph) => ph.tasks).find((t) => t.started && !t.done);
  const completionProject = data.projects.find((p) => p.id === data.completionProjectId);
  const complete = (spentSec = 0) => {
    if (!current) return;
    const doneAt = new Date().toISOString();
    const owner = completeTask(data, current.id, today, doneAt, spentSec).projects.find((p) => p.id === currentProject?.id);
    const finished = !!owner && isFinished(owner);
    // Nothing continues by itself: the focus view asks what comes next, and a finished project is celebrated.
    setData((d) => ({ ...completeTask(d, current.id, today, doneAt, spentSec), completionProjectId: currentProject?.id ?? null, focusTaskId: null, appState: finished ? "GATEWAY" : "ACTIVE_FOCUS" }));
    setSelected(null); setLoopClosed(false);
    if (finished && owner) setCelebrateId(owner.id); else setStepDone({ title: current.title, projectId: owner?.id ?? null });
  };

  const newAmbition = () => { setMenuOpen(false); if (shouldTriggerPanic(data.projects)) setPanic("new"); else { leave(); go("INTAKE"); } };
  const editProject = (id: string, patch: Partial<Project>) => setData((d) => ({ ...d, projects: d.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  const deleteProject = (id: string) => { setOverviewId(null); setCelebrateId(null); setData((d) => removeProject(d, id)); };
  const stepDoneProject = data.projects.find((p) => p.id === stepDone?.projectId);
  const celebrated = data.projects.find((p) => p.id === celebrateId);
  const inFocus = !lab && !session && !celebrated && !overviewProject && !page && data.appState === "ACTIVE_FOCUS";
  const hasContent = data.projects.length > 0 || data.routines.length > 0;
  const addIdea = (text: string) => setData((d) => ({ ...d, ideas: [{ id: uid(), text, date: today }, ...d.ideas] }));

  const reset = () => {
    clearStored(FOCUS_TIMER_KEY); clearStored(WORK_SESSION_KEY);
    setData({ ...emptyData, lastOpenDate: todayKey() });
    setSelected(null); setPanic(false); setClosed(false); setMenuOpen(false); leave();
  };

  if (!loaded) return <div className="min-h-screen" />;

  if (closed) {
    return (
      <div className="grid min-h-screen place-items-center bg-graphite px-6 text-center text-background animate-fade-up">
        <div>
          <Moon className="mx-auto opacity-60" size={22} />
          <h1 className="mt-6 text-4xl leading-[1.1] md:text-[42px] lg:text-5xl">{tr("You can close your computer now.")}</h1>
          <p className="mt-4 opacity-70">{tr("Everything is saved locally. See you next time.")}</p>
          <button className="mt-12 text-sm underline underline-offset-4 opacity-60 hover:opacity-100" onClick={() => setClosed(false)}>{tr("Open again")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-24">
      <header className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pt-5 sm:px-8 sm:pt-7">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-champagne text-accent-foreground"><Feather size={16} /></span>
          <span className="truncate font-serif text-xl tracking-tight">Ypper</span>
        </div>
        <nav aria-label={tr("Quick access")} className="order-3 -ml-3 flex w-full flex-wrap gap-1 md:order-none md:ml-0 md:w-auto">
          {hasContent && <Button variant="ghost" size="sm" onClick={() => { leave(); go("GATEWAY"); window.scrollTo(0, 0); }}><Sun /> {tr("Today")}</Button>}
          {/* Inside the focus session the next step is chosen there, not from up here. */}
          {!inFocus && <Button variant="ghost" size="sm" disabled={!resume && !choices[0]} onClick={() => { const task = resume ?? choices[0]; if (task && project) startTask(task.id, project.id); }}><Play /> {tr("My next step")}</Button>}
          <Button variant="ghost" size="sm" aria-current={page === "overview" && !overviewProject ? "page" : undefined} onClick={() => { leave(); setPage("overview"); window.scrollTo(0, 0); }}><Target /> {tr("Ambition overview")}</Button>
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden items-center gap-1.5 px-2 text-xs text-muted-foreground min-[900px]:inline-flex"><Lock size={12} /> {tr("Local only")}</span>
          {data.projects.length > 0 && (
            <button onClick={() => setPanic("manual")} className="rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground">{tr("Too much right now?")}</button>
          )}
          <button aria-label={tr("Open menu")} onClick={() => setMenuOpen(true)} className="grid h-10 w-10 place-items-center rounded-full border bg-card transition hover:bg-secondary"><Menu size={17} /></button>
        </div>
      </header>

      {nudge && (
        <div className="fixed inset-x-0 top-4 z-40 flex justify-center px-4">
          <div className={`${card} animate-slide-down flex flex-wrap items-center gap-4 px-5 py-4`}>
            <span className="text-lg">{tr("Hi. Are you ready now?")}</span>
            <div className="flex gap-2">
              <button className={btnPrimary} onClick={() => setData((d) => ({ ...d, snoozeUntil: null, appState: "ACTIVE_FOCUS" }))}>{tr("Yes, let's go")}</button>
              <button className={btnGhost} onClick={() => setData((d) => ({ ...d, snoozeUntil: Date.now() + 30 * 60000 }))}>{tr("30 more min")}</button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-4xl px-5 pt-10 sm:px-8 sm:pt-14">
        {lab && <PlanningLab today={today} onBack={() => { setLab(false); window.scrollTo(0, 0); }} />}
        <div className={lab ? "hidden" : undefined}>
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
              const worked = data.projects.find((p) => p.id === r.ambitionId);
              if (worked && isFinished(worked)) setCelebrateId(worked.id); else setOverviewId(r.ambitionId ?? null);
              window.scrollTo(0, 0);
            }}
          />
        )}
        {!session && celebrated && (
          <ProjectCelebration key={celebrated.id} project={celebrated}
            onReflect={(text) => editProject(celebrated.id, { reflection: text })}
            onArchive={() => { editProject(celebrated.id, { archived: true }); leave(); setPage("overview"); window.scrollTo(0, 0); }}
            onRest={() => { leave(); go("GATEWAY"); setClosed(true); window.scrollTo(0, 0); }}
            onToday={() => { leave(); go("GATEWAY"); window.scrollTo(0, 0); }}
          />
        )}
        {!session && !celebrated && overviewProject && (
          <AmbitionOverview
            data={data} project={overviewProject} today={today}
            onBack={() => setOverviewId(null)}
            onCloseDown={() => { setOverviewId(null); setSelected(null); if (data.appState !== "INTAKE") go("GATEWAY"); setClosed(true); window.scrollTo(0, 0); }}
            onFocus={(id) => startTask(id, overviewProject.id)}
            onDefer={(id) => updateTasks((t) => (t.id === id ? { ...t, deferUntil: addDays(today, 1) } : t))}
            onEdit={(patch) => editProject(overviewProject.id, patch)}
            onArchive={(archived) => editProject(overviewProject.id, { archived })}
            onDelete={() => deleteProject(overviewProject.id)}
            onAddNote={(text) => setData((d) => ({ ...d, scratchpadBank: [{ id: uid(), date: today, text, ambitionId: overviewProject.id, project: overviewProject.title }, ...d.scratchpadBank] }))}
            onRemoveNote={(id) => setData((d) => ({ ...d, scratchpadBank: d.scratchpadBank.filter((i) => i.id !== id) }))}
            onToggleStep={toggleStep} tools={data.tools} onTools={(tools) => setData((d) => ({ ...d, tools }))}
          />
        )}
        {!session && !celebrated && !overviewProject && page === "overview" && (
          <OverviewPage data={data} today={today}
            onOpen={(id) => { setOverviewId(id); window.scrollTo(0, 0); }}
            onPause={(id) => setPaused(id, true)} onStart={(id) => { setPaused(id, false); setSelected(null); }}
            onNew={newAmbition} onStartRoutine={(id) => openSession(routineTrackId(id))}
            onRoutines={() => { setMenuTab("routines"); setMenuOpen(true); }}
            onReflect={(id, text) => editProject(id, { reflection: text })}
            onArchive={(id, archived) => editProject(id, { archived })}
            onDelete={deleteProject}
          />
        )}
        {!session && !celebrated && !page && !overviewProject && data.appState === "INTAKE" && (
          <Intake history={data}
            askGreeting={!hasContent && data.greeting === null} onGreeting={(greeting) => setData((d) => ({ ...d, greeting }))}
            areas={data.areas} onAddArea={addArea} tools={data.tools} onTools={(tools) => setData((d) => ({ ...d, tools }))}
            canCancel={data.projects.length > 0 || data.routines.length > 0}
            onCancel={() => go("GATEWAY")}
            onIdea={addIdea}
            onApprove={(p, focus) => { const first = p.phases[0]?.tasks[0]; if (focus) setHeldLinks(openLinks(linksToOpen(p, openedLinks()))); setSelected(focus ? first?.id ?? null : null); setData((d) => ({ ...d, projects: [...d.projects, focus && first ? { ...p, phases: p.phases.map((ph) => ({ ...ph, tasks: ph.tasks.map((t) => (t.id === first.id ? beginTask(t) : t)) })) } : p], activeId: p.id, focusTaskId: focus ? first?.id ?? null : null, appState: focus ? "ACTIVE_FOCUS" : "GATEWAY" })); }}
          />
        )}
        {!session && !celebrated && !page && !overviewProject && data.appState === "GATEWAY" && (
          <TodayChoice
            data={data} today={today} now={now} shown={options.shown} more={options.more} greeting={greetingOf(data)}
            onPick={(id) => { setSelected(null); setData((d) => ({ ...d, activeId: id })); }}
            onStart={startTask}
            onSnooze={() => setData((d) => ({ ...d, snoozeUntil: Date.now() + 30 * 60000 }))}
            onWake={() => setData((d) => ({ ...d, snoozeUntil: null }))}
            onDefer={(ids, days) => { const until = addDays(today, days); updateTasks((t) => (ids.includes(t.id) ? { ...t, deferUntil: until } : t)); }}
            onRecovery={() => log({ date: today, status: "RECOVERY" })}
            onNew={newAmbition}
            onRename={(id, title) => updateTasks((t) => (t.id === id ? { ...t, title } : t))}
            onOverview={(id) => { setOverviewId(id); window.scrollTo(0, 0); }}
            onToggleRoutine={toggleRoutine}
            onLongSession={(id) => openSession(id)}
            onStartRoutine={(id) => openSession(routineTrackId(id))} onRoutineNote={routineNote}
            onSwap={(x, y) => setData((d) => swapTasks(d, x, y))}
            pendingSession={pendingSession} onResumeSession={() => openSession(null, true)}
            onDropSession={() => { clearStored(WORK_SESSION_KEY); setPendingSession(null); }}
            onRoutines={() => { setMenuTab("routines"); setMenuOpen(true); }}
            onToggleStep={toggleStep} onPause={(id) => setPaused(id, true)} onStartProject={(id) => { setPaused(id, false); setSelected(null); }}
          />
        )}
        {!session && !celebrated && !page && !overviewProject && data.appState === "ACTIVE_FOCUS" && parked && (
          <StepParked title={parked.title} minutes={parked.minutes} projectTitle={parked.projectTitle}
            onToday={() => { setParked(null); go("GATEWAY"); window.scrollTo(0, 0); }}
            onDone={() => { setParked(null); go("COMPLETION_REST"); window.scrollTo(0, 0); }}
          />
        )}
        {!session && !celebrated && !page && !overviewProject && data.appState === "ACTIVE_FOCUS" && !parked && stepDone && (
          <StepDone doneTitle={stepDone.title} projectTitle={stepDoneProject?.title ?? ""} next={todaysChoices(stepDoneProject, today)[0]}
            onNext={() => { const task = todaysChoices(stepDoneProject, today)[0]; if (task && stepDoneProject) startTask(task.id, stepDoneProject.id); }}
            onDone={() => { setStepDone(null); go("COMPLETION_REST"); window.scrollTo(0, 0); }}
          />
        )}
        {!session && !celebrated && !page && !overviewProject && data.appState === "ACTIVE_FOCUS" && !parked && !stepDone && current && (
          <FocusSession key={current.id}
            task={current} projectTitle={currentProject?.title ?? ""} links={currentProject?.links} heldLinks={heldLinks} scratch={data.scratchpad}
            setScratch={(s) => setData((d) => ({ ...d, scratchpad: s }))}
            onSave={() => setData((d) => d.scratchpad.trim() ? ({
              ...d, scratchpad: "",
              scratchpadBank: [{ id: uid(), date: today, text: d.scratchpad.trim(), project: currentProject?.title, ambitionId: currentProject?.id }, ...d.scratchpadBank],
            }) : d)}
            onComplete={complete} onBack={() => go("GATEWAY")}
            onNote={(note) => updateTasks((t) => (t.id === current.id ? { ...t, resumeNote: note.trim() } : t))}
            onPark={(note, spentSec) => {
              setParked({ title: current.title, minutes: Math.round(Math.max(0, spentSec) / 60), projectTitle: currentProject?.title ?? "" });
              setSelected(null);
              setData((d) => ({ ...logEffort(d, current.id, note, spentSec, today), focusTaskId: null, completionProjectId: currentProject?.id ?? d.completionProjectId }));
              window.scrollTo(0, 0);
            }}
          />
        )}
        {!session && !celebrated && !page && !overviewProject && data.appState === "ACTIVE_FOCUS" && !parked && !stepDone && !current && (
          <p className="text-center text-muted-foreground">{tr("No step is selected right now.")}</p>
        )}
        {!session && !celebrated && !page && !overviewProject && data.appState === "COMPLETION_REST" && (
          <Completion data={data} today={today} project={completionProject} onReflect={(text) => setData((d) => addReflection(d, d.completionProjectId, text, today))} onClose={() => setLoopClosed(true)} onNext={() => { const task = todaysChoices(completionProject, today)[0]; if (task && completionProject) startTask(task.id, completionProject.id); }} />
        )}
        </div>
      </main>

      {loopClosed && <div className="fixed inset-0 z-50 grid place-items-center bg-background/95 p-6"><div role="dialog" aria-modal="true" aria-label={tr("The loop is closed")} className="animate-fade-up w-full max-w-lg rounded-2xl border bg-card p-8 sm:p-10"><p className={eyebrow}>{tr("The loop is closed")}</p><h2 className="mt-4 text-2xl sm:text-3xl">{tr("Well done today!")}</h2><ul className="my-6 space-y-2.5">{data.historyLog.filter((e) => e.date === today && e.status === "COMPLETED" && e.ambitionId === completionProject?.id).map((e, i) => <li key={i} className="flex items-start gap-2.5"><Check size={16} className="mt-1 shrink-0 text-success-deep" /><span className="min-w-0">{e.taskName}</span></li>)}</ul><div className="flex flex-wrap gap-3"><Button variant="outline" onClick={() => { setLoopClosed(false); setOverviewId(completionProject?.id ?? null); }}>{tr("Back to the overview")}</Button><Button onClick={() => { setLoopClosed(false); go("GATEWAY"); setClosed(true); }}>{tr("Let the screen rest")}</Button></div></div></div>}

      {menuOpen && (
        <SideMenu
          data={data} today={today} initialTab={menuTab}
          onAddArea={addArea}
          onRenameArea={(id, name) => setData((d) => ({ ...d, areas: d.areas.map((a) => (a.id === id ? { ...a, name } : a)) }))}
          onRemoveArea={(id) => setData((d) => removeArea(d, id))}
          onMoveProject={(id, areaId) => setData((d) => ({ ...d, projects: moveToArea(d.projects, id, areaId) }))}
          onMoveRoutine={(id, areaId) => setData((d) => ({ ...d, routines: moveToArea(d.routines, id, areaId) }))}
          onClose={() => { setMenuOpen(false); setMenuTab(null); }}
          onLab={() => { setLab(true); setMenuOpen(false); setMenuTab(null); window.scrollTo(0, 0); }}
          onNew={newAmbition}
          onOverview={() => { leave(); setPage("overview"); setMenuOpen(false); setMenuTab(null); window.scrollTo(0, 0); }}
          greeting={greetingOf(data)} onGreeting={(greeting) => setData((d) => ({ ...d, greeting }))}
          onTools={(tools) => setData((d) => ({ ...d, tools }))}
          onSaveRoutine={(r) => setData((d) => ({ ...d, routines: d.routines.some((x) => x.id === r.id) ? d.routines.map((x) => (x.id === r.id ? r : x)) : [...d.routines, r] }))}
          onRemoveRoutine={(id) => setData((d) => ({ ...d, routines: d.routines.filter((x) => x.id !== id) }))}
          onOpen={(id) => { leave(); setOverviewId(id); setMenuOpen(false); setMenuTab(null); window.scrollTo(0, 0); }}
          onIdea={addIdea}
          onRemoveIdea={(id) => setData((d) => ({ ...d, ideas: d.ideas.filter((i) => i.id !== id) }))}
          onRemoveNote={(id) => setData((d) => ({ ...d, scratchpadBank: d.scratchpadBank.filter((i) => i.id !== id) }))}
          onState={(s) => { if (s !== "INTAKE" && !data.projects.length && !(s === "GATEWAY" && data.routines.length)) return; leave(); go(s); setMenuOpen(false); }}
          onPanic={() => { setMenuOpen(false); setPanic("manual"); }}
          onNudge={() => { leave(); setMenuOpen(false); setData((d) => ({ ...d, snoozeUntil: Date.now() - 1, appState: d.projects.length ? "GATEWAY" : d.appState })); }}
          onReset={reset}
          lang={lang} onLang={(l) => { setLang(l); setLanguage(l); }}
        />
      )}

      <AiKeySettings />
      <FeedbackNotes view={lab ? tr("Planning Lab") : session ? tr("Work session") : page && !overviewProject ? tr("Ambition overview") : overviewProject ? `${tr("Ambition overview")} – ${overviewProject.title}` : tr(VIEW_NAMES[data.appState])} />
      {panic && (
        <PanicModal
          projects={live}
          canContinue={panic === "new"}
          onPause={(id) => setPaused(id, true)}
          onContinue={() => { setPanic(false); leave(); go("INTAKE"); }}
          onCancel={() => setPanic(false)}
        />
      )}
    </div>
  );
}

/* ---------------- Screen 1: Intake ---------------- */
function Intake({ onApprove, canCancel, onCancel, onIdea, areas, onAddArea, askGreeting, onGreeting, history, tools, onTools }: { history: AppData; tools: ResourceLink[]; onTools: (tools: ResourceLink[]) => void; onApprove: (p: Project, focus: boolean) => void; canCancel: boolean; onCancel: () => void; onIdea: (t: string) => void; areas: Area[]; onAddArea: (name: string) => string; askGreeting: boolean; onGreeting: (greeting: string) => void }) {
  const [greet, setGreet] = useState(GREETINGS[0] ?? "");
  const [areaId, setAreaId] = useState<string | null>(null);
  const [links, setLinks] = useState<ResourceLink[]>([]);
  const [autoOpen, setAutoOpen] = useState(true);
  // A smaller project inside an area skips the big questions; the full intake is one click away.
  const [light, setLight] = useState(true);
  const areaName = areas.find((a) => a.id === areaId)?.name;
  const small = light && !!areaName;
  const [step, setStep] = useState<"greet" | "dump" | "domain" | "q" | "context" | "plan">(askGreeting ? "greet" : "dump");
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
  // Counted on this device from numbers alone; it only leaves the browser when the user has switched it on.
  const [hasKey, setHasKey] = useState(false);
  const [shareTime, setShareTime] = useState(false);
  useEffect(() => { setHasKey(!!getOpenAIKey()); setShareTime(loadShareTime()); }, [step]);
  const stats = timeHistory(history, areaId);
  const timeLine = stats ? timeHistoryLine(stats) : "";
  const build = async (useAi: boolean) => {
    const domainLabel = domain === DOMAINS.length - 1 && domainCustom.trim() ? `${tr("Other")} (${domainCustom.trim()})` : plain(DOMAINS[domain ?? 0] ?? "");
    const context = small ? `${tr("Area")}: ${areaName}` : `${tr("Life area")}: ${domainLabel} · ${tr("Current state")}: ${currentState.trim() || tr("unknown")} · ${tr("Daily energy")}: ${plain(BANDWIDTH[bandwidth ?? 0] ?? "")} · ${tr("Drive")}: ${plain(DRIVES[drive ?? 0] ?? "")} · ${tr("Priority")}: ${priority}/10 · ${tr("Pitfall")}: ${plain(PITFALLS[pitfall ?? 0] ?? "")}`;
    const base = generatePlan(dump, 0, 1, !small && pitfall === 0);
    let phases = base.phases;
    let title = base.title;
    setAiError("");
    if (useAi) {
      setAiLoading(true);
      try {
        const r = await generatePlanWithOpenAI(`${tr("Brain dump")}:\n${dump}\n\n${context}\n${tr("My own first micro-step")}: ${micro.trim()}${deadline ? `\n${tr("Target date")}: ${deadline}` : ""}${shareTime && timeLine ? `\n${timeLine}` : ""}`);
        phases = r.phases; if (r.title) title = r.title;
      } catch (e) {
        const k = e instanceof PlanError ? e.kind : "network";
        setAiError(k === "missing_key" ? tr("No AI key is saved. Add one via the cog in the bottom left.")
          : k === "invalid_key" ? tr("The AI key doesn't seem to be valid. Check it via the cog in the bottom left.")
          : (e as Error).message || tr("Something went wrong with the AI request."));
        setAiLoading(false);
        return;
      }
      setAiLoading(false);
    }
    phases = phases.map((ph, i) => i === 0 && ph.tasks[0] ? { ...ph, tasks: [{ ...ph.tasks[0], title: micro.trim(), minutes: 5 }, ...ph.tasks.slice(1)] } : ph);
    setPlan({ ...base, title, phases, deadline: deadline || null, context, ...(!small && priority !== null ? { priority } : {}), ...(areaId ? { areaId } : {}), links: cleanLinks(links), autoOpenLinks: autoOpen });
    setStep("plan");
  };
  const DRIVES = [
    tr("Solve my own frustration|Build the tool that's missing"),
    tr("Create an asset|Build something that brings value or income"),
    tr("Proud craft|Prove you can take an idea from concept to finished project"),
    tr("Finish a lingering task|Tick off something that has been draining your energy"),
  ];
  const PITFALLS = [
    tr("Scope creep|The project swells and becomes hard to grasp"),
    tr("Fiddling with details|Getting stuck on small things instead of finishing the core"),
    tr("Lack of time|Hard to keep up the pace alongside everything else"),
    tr("Uncertainty / low confidence|Doubt about whether it is good enough"),
  ];
  const DOMAINS = [
    tr("Work|Something within your profession or job"),
    tr("Own business|Something you build or run yourself"),
    tr("Side project|An idea alongside work or studies"),
    tr("Studies|A course, a thesis or your own learning"),
    tr("Community|A club, volunteering or something together with others"),
    tr("Other|Describe what it is about in your own words"),
  ];
  const BANDWIDTH = [
    tr("A short while|< 15 minutes a day goes a long way"),
    tr("Half an hour|About 30 minutes of focus per day"),
    tr("An hour or more|I have plenty of room right now"),
  ];
  const plain = (s: string) => s.split("|")[0] ?? "";

  // First visit only: choose how today's view greets you. It can be changed later in the menu.
  if (step === "greet") {
    return (
      <section className="animate-fade-up mx-auto max-w-2xl">
        <span aria-hidden="true" className="grid h-16 w-16 place-items-center rounded-full border bg-card text-ochre"><Sun size={32} strokeWidth={1.6} /></span>
        <p className={eyebrow + " mt-8"}>{tr("Welcome to Ypper")}</p>
        <h1 className={pageTitle + " mt-3"}>{tr("How do you want Ypper to greet you?")}</h1>
        <p className="mt-4 text-muted-foreground">{tr("You see the greeting each time you open today's view. You can change it later under Settings in the menu.")}</p>
        <div className="mt-8"><GreetingPicker value={greet} onChange={setGreet} /></div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
          <button className="text-sm text-muted-foreground" onClick={() => { onGreeting(GREETINGS[0] ?? ""); setStep("dump"); }}>{tr("Skip")}</button>
          <button className={btnPrimary} onClick={() => { onGreeting(greet.trim() || (GREETINGS[0] ?? "")); setStep("dump"); }}>{tr("Continue")} <ArrowRight size={16} /></button>
        </div>
      </section>
    );
  }

  if (step === "dump") {
    return (
      <section className="animate-fade-up mx-auto max-w-2xl">
        <p className={eyebrow}>{small ? tr("Step 1 of 2 · Project & ambition") : tr("Step 1 of 4 · Project & ambition")}</p>
        <h1 className={pageTitle + " mt-3"}>{tr("Create your plan")}</h1>
        <p className="mt-8 text-lg font-medium">{tr("What project do you want to create or finish?")}</p>
        <textarea
          autoFocus rows={4} value={dump} onChange={(e) => setDump(e.target.value)}
          placeholder={tr("e.g. Carry out my main ambition and finish the groundwork")}
          className={`${card} mt-4 w-full resize-y p-6 text-base leading-relaxed outline-hidden focus:ring-2 focus:ring-ring`}
        />
        <p className="mt-8 text-sm font-medium">{tr("Area (optional)")}</p>
        <p className="mt-1 text-sm text-muted-foreground">{tr("Group the project with other things that belong together, e.g. Studies.")}</p>
        <div className="mt-3"><AreaPicker areas={areas} value={areaId} onChange={setAreaId} onCreate={onAddArea} /></div>
        {areaName && (
          <button type="button" role="switch" aria-checked={light} onClick={() => setLight(!light)} className="mt-4 flex w-full items-center justify-between gap-4 rounded-xl border bg-card px-4 py-3.5 text-left text-sm transition hover:bg-secondary">
            <span className="min-w-0"><span className="font-medium">{tr("A smaller project in {area}", { area: areaName })}</span><span className="block text-xs text-muted-foreground">{tr("Skip the big questions – just a first step and an optional date.")}</span></span>
            <span className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${light ? "bg-primary" : "bg-border"}`}><span className={`h-5 w-5 rounded-full bg-card transition-transform ${light ? "translate-x-5" : ""}`} /></span>
          </button>
        )}
        <p className="mt-8 text-sm font-medium">{tr("Work tools & links (optional)")}</p>
        <p className="mt-1 text-sm text-muted-foreground">{tr("Apps and pages you use in the project, e.g. a page in Notion or a note in Obsidian.")}</p>
        <div className="mt-3"><LinksEditor links={links} onChange={setLinks} auto={autoOpen} onAuto={setAutoOpen} library={tools} onLibrary={onTools} /></div>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          {canCancel ? <button className="text-sm text-muted-foreground" onClick={onCancel}>{tr("Cancel")}</button> : <span />}
          <button className={btnPrimary} disabled={dump.trim().length < 3} onClick={() => setStep(small ? "context" : "domain")}>
            {tr("Continue")} <ArrowRight size={16} />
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
        <p className={eyebrow}>{tr("Step 2 of 4 · Your everyday life")}</p>
        <Choice label={tr("Which area of life does the project belong to?")} options={DOMAINS} value={domain} onChange={setDomain} />
        {isOther && (
          <input autoFocus value={domainCustom} onChange={(e) => setDomainCustom(e.target.value)} placeholder={tr("e.g. Renovation, health, moving house")}
            aria-label={tr("Describe the area of life")}
            className={input + " mt-3"} />
        )}
        <fieldset className="mt-10">
          <legend className="text-lg font-medium">{tr("Where are you today?")}</legend>
          <textarea rows={5} value={currentState} onChange={(e) => setCurrentState(e.target.value)} placeholder={tr("e.g. I have a draft that has been sitting for three months")}
            aria-label={tr("Current state")}
            className={input + " mt-3 resize-y leading-relaxed"} />
        </fieldset>
        <Choice label={tr("How much focus energy do you have per day right now?")} options={BANDWIDTH} value={bandwidth} onChange={setBandwidth} />
        <div className="mt-12 flex items-center justify-between">
          <button className="text-sm text-muted-foreground" onClick={() => setStep("dump")}>{tr("Back")}</button>
          <button className={btnPrimary} disabled={!ready} onClick={() => setStep("q")}>{tr("Continue")} <ArrowRight size={16} /></button>
        </div>
      </section>
    );
  }

  if (step === "q") {
    const ready = drive !== null && priority !== null && pitfall !== null;
    return (
      <section className={`${card} animate-fade-up mx-auto max-w-2xl p-6 sm:p-10`}>
        <p className={eyebrow}>{tr("Step 3 of 4 · Three questions")}</p>
        <Choice label={tr("Why does this project need to exist in the world?")} options={DRIVES} value={drive} onChange={setDrive} />
        <fieldset className="mt-10">
          <legend className="text-lg font-medium">{tr("How important is it to start or finish this project?")}</legend>
          <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button key={n} onClick={() => setPriority(n)}
                className={`h-11 rounded-xl border text-sm tabular-nums transition active:scale-[0.96] ${priority === n ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-secondary"}`}>
                {n}
              </button>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>{tr("Not that important")}</span><span>{tr("Very important")}</span></div>
        </fieldset>
        <Choice label={tr("What usually stalls your projects before the finish line?")} options={PITFALLS} value={pitfall} onChange={setPitfall} />
        <div className="mt-12 flex items-center justify-between">
          <button className="text-sm text-muted-foreground" onClick={() => setStep("domain")}>{tr("Back")}</button>
          <button className={btnPrimary} disabled={!ready} onClick={() => setStep("context")}>{tr("Continue")} <ArrowRight size={16} /></button>
        </div>
      </section>
    );
  }

  if (step === "context") {
    return (
      <section className="animate-fade-up mx-auto max-w-2xl">
        <p className={eyebrow}>{small ? tr("Step 2 of 2 · The first micro-step") : tr("Step 4 of 4 · The first micro-step")}</p>
        <h1 className="mt-3 text-2xl leading-snug sm:text-3xl">{tr("Write a first micro-step (< 5 min) to create immediate momentum")}</h1>
        <input autoFocus value={micro} onChange={(e) => setMicro(e.target.value)} placeholder={tr("e.g. Write a rough heading in the draft")}
          className={`${card} mt-8 w-full px-6 py-5 text-base outline-hidden focus:ring-2 focus:ring-ring`} />
        <p className="mt-8 text-sm font-medium">{tr("Target date (optional)")}</p>
        <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} aria-label={tr("Target date")}
          className="mt-2 rounded-xl border bg-card px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
        {hasKey && (
          <div className={`${card} mt-8 p-6`}>
            <p className={eyebrow}>{tr("Your time history")}</p>
            {timeLine ? (
              <>
                <label className="mt-4 flex items-start gap-3">
                  <input type="checkbox" checked={shareTime} onChange={(e) => { setShareTime(e.target.checked); saveShareTime(e.target.checked); }} className="mt-1 h-4 w-4 shrink-0 accent-foreground" />
                  <span className="min-w-0">
                    <span className="block font-medium">{tr("Let the AI plan with my real pace")}</span>
                    <span className="mt-1 block text-sm text-muted-foreground">{tr("Counted on this device. Only numbers are sent – no project names, steps or notes.")}</span>
                  </span>
                </label>
                <p className="mt-5 text-xs text-muted-foreground">{shareTime ? tr("Exactly this line is sent with your plan:") : tr("Exactly this line would be sent. Right now nothing is sent:")}</p>
                <p data-testid="time-line" className="mt-2 rounded-xl border bg-background p-4 text-sm leading-relaxed">{timeLine}</p>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">{tr("Nothing measured yet. Ypper now keeps the time of your focus and work sessions, so your next plan can build on your real pace.")}</p>
            )}
          </div>
        )}
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4">
          <button className="text-sm text-muted-foreground" onClick={() => setStep(small ? "dump" : "q")}>{tr("Back")}</button>
          <button className={btnPrimary} disabled={!micro.trim() || aiLoading} onClick={() => build(true)}>
            {aiLoading ? <><Loader2 size={16} className="animate-spin" /> {tr("Breaking your ambition down into 4 calm phases…")}</> : <>{tr("Create your plan & see the next step")} <ArrowRight size={16} /></>}
          </button>
        </div>
        {aiError && (
          <div role="alert" className={`${card} mt-6 p-5 text-sm`}>
            <p>{aiError}</p>
            <button className="mt-3 text-sm underline" onClick={() => build(false)}>{tr("Use the built-in template instead")}</button>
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
      <p className={eyebrow}>{tr("Your 4-phase plan")}</p>
      {editing === "title" ? (
        <input autoFocus defaultValue={plan.title} aria-label={tr("Edit goal")}
          onBlur={(e) => { if (e.target.value.trim()) setPlan({ ...plan, title: e.target.value.trim() }); setEditing(null); }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className="mt-3 w-full rounded-xl border bg-card px-4 py-2 font-serif text-2xl tracking-tight outline-hidden focus:ring-2 focus:ring-ring sm:text-3xl" />
      ) : (
        <h1 className={pageTitle + " mt-3 flex items-start gap-4"}>
          <span className="min-w-0">{plan.title}</span>
          <button className="mt-2.5 inline-flex shrink-0 items-center gap-1.5 font-sans text-xs font-normal tracking-normal text-muted-foreground hover:text-foreground" onClick={() => setEditing("title")}><Pencil size={12} /> {tr("Edit")}</button>
        </h1>
      )}
      <p className="mt-3 text-sm text-muted-foreground">
        {[plan.budget, plan.deadline ? `${tr("Deadline")} ${fmtDate(plan.deadline)}` : tr("No fixed deadline")].filter(Boolean).join(" · ")}
      </p>
      <p className="mt-6 max-w-2xl text-sm leading-relaxed text-muted-foreground">{tr("The plan is a draft. Write straight into the steps, add or remove them, and drag a step by its handle to move it within a phase or to another one.")}</p>
      <div className="mt-8"><PhaseEditor phases={plan.phases} onChange={(phases) => setPlan({ ...plan, phases })} firstId={first?.id} /></div>
      {firstReady && (
        <div className="mt-6 rounded-2xl bg-champagne/60 p-6 sm:p-7">
          <p className="text-lg">{tr("Would you like to take a first micro-step?")}</p>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"><Clock size={14} className="shrink-0 text-sand-deep" /> <span className="min-w-0">{firstReady.title}</span> <span className="text-muted-foreground">{tr("· < 5 min")}</span></p>
        </div>
      )}
      <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
        <button className={btnGhost} onClick={() => setStep("q")}>{tr("Adjust choices")}</button>
        <div className="flex flex-wrap items-center gap-2"><Button variant="ghost" size="lg" className="h-11 px-5 text-sm" disabled={!firstReady} onClick={() => approve(false)}>{tr("Save and start later")}</Button><Button className="h-auto min-h-11 whitespace-normal px-6 py-2.5" disabled={!firstReady} onClick={() => approve(true)}>{tr("Take the first step now (5 min)")} <ArrowRight size={16} /></Button></div>
      </div>
    </section>
  );
}

function Choice({ label, options, value, onChange }: { label: string; options: string[]; value: number | null; onChange: (i: number) => void }) {
  return (
    <fieldset className="mt-10 first-of-type:mt-6">
      <legend className="text-lg font-medium">{label}</legend>
      <div className={`mt-4 grid gap-2 ${"sm:grid-cols-2"}`}>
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
            <span className="w-14 shrink-0 text-xs text-muted-foreground">{isToday ? tr("Today") : fmtDate(date)}</span>
            {done.length ? (
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                {isToday && <span className="text-xs font-medium text-sand-deep">{tr("Look what I've done today!")}</span>}
                {done.map((e, i) => <span key={i} className="flex items-center gap-2"><Check size={13} className="shrink-0 text-sand-deep" />{e.taskName}</span>)}
              </span>
            ) : rest ? (
              <span className="flex items-center gap-2 text-muted-foreground"><Leaf size={13} className="text-sand-deep" /> {tr("Planned recovery")}</span>
            ) : isToday ? (
              <span className="text-muted-foreground">{tr("The day is still open.")}</span>
            ) : (
              <span className="flex flex-col gap-0.5">
                <span className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground"><Coffee size={13} /> {tr("Other priorities")}</span>
                <span className="text-xs text-muted-foreground">{tr("You did well, even if nothing got done here. Perhaps you accomplished something else important?")}</span>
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
        <button key={r} onClick={() => setRange(r)} className={`rounded-full px-2.5 py-1 ${range === r ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary"}`}>{r} {tr("days")}</button>
      ))}
    </div>
  );
}

/* ---------------- Screen 4: Wrap-up ---------------- */
function Completion({ data, today, project, onNext, onReflect, onClose }: { data: AppData; today: string; project: Project | undefined; onNext: () => void; onReflect: (text: string) => void; onClose: () => void }) {
  const [reflection, setReflection] = useState("");
  const [saved, setSaved] = useState(false);
  const save = () => { if (reflection.trim()) { onReflect(reflection); setReflection(""); setSaved(true); } };
  const next = todaysChoices(project, today)[0];
  const [range, setRange] = useState<7 | 30>(7);

  return (
    <section className="animate-fade-up mx-auto max-w-2xl">
      <div className="text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-success-soft text-success-deep"><Check size={26} /></span>
        <h1 className={pageTitle + " mt-6"}>{tr("Well done, one step completed")}</h1>
        {project && <p className="mt-4 text-muted-foreground">{project.title}</p>}
      </div>
      <div className={`${card} mt-10 p-7`}>
        <label htmlFor="reflection" className="text-[19px] font-medium leading-[1.35]">{tr("Did you learn something or find new inspiration?")}</label>
        <textarea id="reflection" value={reflection} onChange={(e) => { setReflection(e.target.value); setSaved(false); }} rows={3} placeholder={tr("Optional…")} className="mt-4 w-full rounded-xl border bg-background p-4 text-sm leading-relaxed outline-hidden focus:ring-2 focus:ring-ring" />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="flex min-w-0 items-center gap-2 text-sm text-success-deep">{saved && <><Check size={15} className="shrink-0" /> {tr("Saved to the ambition's notes")}</>}</p>
          <Button variant="outline" size="sm" disabled={!reflection.trim()} onClick={save}><Save /> {tr("Save note")}</Button>
        </div>
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button size="lg" className="h-11 px-6 text-sm" disabled={!next} onClick={() => { save(); onNext(); }}>{tr("Take the next step")} <ArrowRight size={14} /></Button>
        <Button variant="outline" className="h-auto min-h-11 whitespace-normal px-6 py-2.5" onClick={() => { save(); onClose(); }}>{tr("Close the loop – well done today!")}</Button>
      </div>
      <div className={`${card} mt-14 min-w-0 p-7`}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className={eyebrow}>{tr("Recently done")}</p>
          <RangeToggle range={range} setRange={setRange} />
        </div>
        <HistoryList log={data.historyLog} today={today} range={range} />
      </div>
    </section>
  );
}

/* ---------------- Side menu ---------------- */
export type Tab = "areas" | "routines" | "archive" | "history" | "settings";
function SideMenu(props: {
  data: AppData; today: string; initialTab: Tab | null; onClose: () => void; onNew: () => void; onLab: () => void; onOpen: (id: string) => void;
  onOverview: () => void; greeting: string; onGreeting: (greeting: string) => void; onTools: (tools: ResourceLink[]) => void;
  onIdea: (t: string) => void; onRemoveIdea: (id: string) => void; onRemoveNote: (id: string) => void;
  onState: (s: AppState) => void; onPanic: () => void; onNudge: () => void; onReset: () => void;
  lang: Lang; onLang: (lang: Lang) => void;
  onSaveRoutine: (r: Routine) => void; onRemoveRoutine: (id: string) => void;
  onAddArea: (name: string) => string; onRenameArea: (id: string, name: string) => void; onRemoveArea: (id: string) => void;
  onMoveProject: (id: string, areaId: string | null) => void; onMoveRoutine: (id: string, areaId: string | null) => void;
}) {
  const { data, today } = props;
  const [tab, setTab] = useState<Tab | null>(props.initialTab);
  const [idea, setIdea] = useState("");
  const [range, setRange] = useState<7 | 30>(7);
  const archive = [
    ...data.ideas.map((i) => ({ id: i.id, date: i.date, text: i.text, kind: "Idea" as const, sub: "" })),
    ...data.scratchpadBank.map((n) => ({ id: n.id, date: n.date, text: n.text, kind: "Thought" as const, sub: n.project ?? "" })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));
  const tabs: [Tab, string, React.ReactNode, number?][] = [
    ["areas", tr("Areas"), <Layers size={16} />, data.areas.length],
    ["routines", tr("Routines & Presence"), <Repeat size={16} />, data.routines.length],
    ["archive", tr("Idea & Thought Archive"), <Lightbulb size={16} />, archive.length],
    ["history", tr("Recently done"), <History size={16} />],
    ["settings", tr("Settings"), <Settings2 size={16} />],
  ];
  const current = tabs.find((t) => t[0] === tab);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-foreground/15 animate-fade-up" onMouseDown={(e) => { if (e.target === e.currentTarget) props.onClose(); }}>
      <aside role="dialog" aria-label={tr("Menu")} className="flex h-full w-full max-w-md flex-col border-l bg-background">
        <div className="flex items-center justify-between border-b px-6 py-5">
          {tab ? (
            <button className="text-sm text-muted-foreground hover:text-foreground" onClick={() => setTab(null)}>{tr("← Menu")}</button>
          ) : <span className="text-lg font-medium">{tr("Menu")}</span>}
          <button aria-label={tr("Close menu")} onClick={props.onClose} className="text-muted-foreground hover:text-foreground"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-7">
          {!tab && (
            <>
              <button className={btnPrimary + " w-full"} onClick={props.onNew}><Plus size={15} /> {tr("New ambition")}</button>
              <ul className="mt-6 grid gap-1">
                <li>
                  <button onClick={props.onOverview} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm hover:bg-secondary">
                    <span className="text-sand-deep"><Target size={16} /></span><span className="flex-1">{tr("Ambition overview")}</span>
                    {data.projects.length ? <span className="text-xs text-muted-foreground">{data.projects.length}</span> : null}
                  </button>
                </li>
                {tabs.map(([id, label, icon, n]) => (
                  <li key={id}>
                    <button onClick={() => setTab(id)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm hover:bg-secondary">
                      <span className="text-sand-deep">{icon}</span><span className="flex-1">{label}</span>
                      {n ? <span className="text-xs text-muted-foreground">{n}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-6 border-t pt-6">
                <button onClick={props.onLab} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm hover:bg-secondary">
                  <span className="text-sand-deep"><FlaskConical size={16} /></span><span className="flex-1">{tr("Planning Lab")}</span><SandboxBadge />
                </button>
                <p className="mt-1 px-3 text-xs text-muted-foreground">{tr("Try research-based plans without touching your projects.")}</p>
              </div>
              <div role="group" aria-label={tr("Language")} className="mt-8 border-t pt-6">
                <p className={eyebrow}>{tr("Language")}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {LANGUAGES.map((l) => (
                    <button key={l.id} lang={l.id} aria-pressed={props.lang === l.id} onClick={() => props.onLang(l.id)}
                      className={`rounded-full border px-4 py-2 text-sm transition ${props.lang === l.id ? "border-primary bg-accent font-medium" : "bg-card hover:bg-secondary"}`}>{l.name}</button>
                  ))}
                </div>
              </div>
            </>
          )}
          {current && <h2 className="mb-5 text-xl">{current[1]}</h2>}

          {tab === "areas" && <AreasPanel data={data} onAdd={props.onAddArea} onRename={props.onRenameArea} onRemove={props.onRemoveArea} onMoveProject={props.onMoveProject} onMoveRoutine={props.onMoveRoutine} onOpen={props.onOpen} />}

          {tab === "routines" && <RoutinesPanel routines={data.routines} areas={data.areas} onAddArea={props.onAddArea} onSave={props.onSaveRoutine} onRemove={props.onRemoveRoutine} />}

          {tab === "archive" && (
            <>
              <p className="text-sm text-muted-foreground">{tr("Saved scratchpad notes, side thoughts and ideas – gathered in one place.")}</p>
              <div className="mt-4 flex gap-2">
                <input value={idea} onChange={(e) => setIdea(e.target.value)} placeholder={tr("New idea…")}
                  onKeyDown={(e) => { if (e.key === "Enter" && idea.trim()) { props.onIdea(idea.trim()); setIdea(""); } }}
                  className="min-w-0 flex-1 rounded-xl border bg-card px-4 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
                <button className={btnGhost + " px-5"} disabled={!idea.trim()} onClick={() => { props.onIdea(idea.trim()); setIdea(""); }}>{tr("Save")}</button>
              </div>
              <ul className="mt-5 grid gap-2">
                {archive.length ? archive.map((i) => (
                  <li key={i.id} className={`${card} flex items-start gap-3 p-4 text-sm`}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs text-muted-foreground">{tr(i.kind)} · {i.date === today ? tr("Today") : fmtDate(i.date)}{i.sub ? ` · ${i.sub}` : ""}</span>
                      <span className="mt-1 block whitespace-pre-wrap leading-relaxed">{i.text}</span>
                    </span>
                    <button aria-label={tr("Remove")} className="text-muted-foreground hover:text-foreground" onClick={() => (i.kind === "Idea" ? props.onRemoveIdea(i.id) : props.onRemoveNote(i.id))}><X size={14} /></button>
                  </li>
                )) : <Empty>{tr("The archive is empty.")}</Empty>}
              </ul>
            </>
          )}

          {tab === "history" && (
            <>
              <div className="mb-3 flex justify-end"><RangeToggle range={range} setRange={setRange} /></div>
              <HistoryList log={data.historyLog} today={today} range={range} />
              {data.sessions.length > 0 && (
                <div className="mt-8">
                  <p className={eyebrow}>{tr("Work session")}</p>
                  <ul className="mt-2 divide-y text-sm">
                    {data.sessions.slice(0, 10).map((s) => (
                      <li key={s.id} className="flex items-start gap-3 py-3">
                        <span className="w-14 shrink-0 text-xs text-muted-foreground">{s.date === today ? tr("Today") : fmtDate(s.date)}</span>
                        <span className="min-w-0 flex-1">{s.title}<span className="block text-xs text-muted-foreground">{s.items.length ? `${s.minutes} min · ${s.items.length} ${tr("steps")}` : tr("Showed up for {minutes} min", { minutes: s.minutes })}</span></span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {tab === "settings" && (
            <div className="grid gap-8">
              <Group title={tr("Greeting")}>
                <p className="text-sm text-muted-foreground">{tr("How do you want Ypper to greet you?")}</p>
                <GreetingPicker value={props.greeting} onChange={props.onGreeting} />
              </Group>
              <Group title={tr("My tools")}>
                <p className="text-sm text-muted-foreground">{tr("Apps and links you often use. They show up as one-click choices when you create a project.")}</p>
                <LinksEditor links={data.tools} onChange={props.onTools} />
              </Group>
              <Group title={tr("Show view")}>
                <div className="flex flex-wrap gap-2">
                  {([["INTAKE", "Intake"], ["GATEWAY", tr("Morning view")], ["ACTIVE_FOCUS", tr("Focus")], ["COMPLETION_REST", tr("Wrap-up")]] as [AppState, string][]).map(([s, l]) => (
                    <button key={s} onClick={() => props.onState(s)} className={`rounded-full border px-3 py-1.5 text-xs hover:bg-secondary ${data.appState === s ? "bg-secondary" : ""}`}>{l}</button>
                  ))}
                </div>
              </Group>
              <Group title={tr("Simulate")}>
                <div className="flex flex-wrap gap-2">
                  <button onClick={props.onPanic} className="rounded-full border px-3 py-1.5 text-xs hover:bg-secondary">{tr("Panic guard")}</button>
                  <button onClick={props.onNudge} className="rounded-full border px-3 py-1.5 text-xs hover:bg-secondary">{tr("Reminder")}</button>
                </div>
              </Group>
              <Group title={tr("Data")}>
                <p className="text-xs text-muted-foreground">{tr("Everything is saved only in this browser.")}</p>
                <button onClick={props.onReset} className={btnGhost + " mt-2"}><RotateCcw size={14} /> {tr("Reset everything")}</button>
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
const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

/* ---------------- Panic guard ---------------- */
function PanicModal({ projects, canContinue, onPause, onContinue, onCancel }: {
  projects: Project[]; canContinue: boolean; onPause: (id: string) => void; onContinue: () => void; onCancel: () => void;
}) {
  const [choosing, setChoosing] = useState(false);
  // After pausing, the dialog stays and says so; the user is never sent anywhere else.
  const [pausedTitle, setPausedTitle] = useState<string | null>(null);
  if (pausedTitle !== null) {
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/20 px-4 animate-fade-up" role="dialog" aria-modal="true" aria-labelledby="paused-title">
        <div className={`${card} w-full max-w-md p-8 sm:p-9`}>
          <span className="grid h-11 w-11 place-items-center rounded-full bg-success-soft text-success-deep"><Check size={20} /></span>
          <h2 id="paused-title" className="mt-5 text-2xl">{tr("The project is paused")}</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{tr("\"{title}\" rests safely with everything saved. Start it again whenever you like from the Ambition overview.", { title: pausedTitle })}</p>
          <div className="mt-8 grid gap-2">
            <button className={btnPrimary} onClick={onCancel}>{tr("OK, stay here")}</button>
            {canContinue && <button className={btnGhost} onClick={onContinue}>{tr("Continue to the new plan")}</button>}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/20 px-4 animate-fade-up" role="dialog" aria-modal="true" aria-labelledby="panic-title">
      <div className={`${card} relative w-full max-w-md p-8 sm:p-9`}>
        <button aria-label={tr("Close")} className="absolute right-4 top-4 text-muted-foreground hover:text-foreground" onClick={onCancel}><X size={16} /></button>
        <ShieldCheck className="text-sand-deep" size={22} />
        <h2 id="panic-title" className="mt-4 text-2xl">{tr("Does it feel like a lot right now?")}</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          {tr("Keeping too many active projects going at once creates worry and cognitive fatigue. Would you like to let one project REST for a while?")}
        </p>
        {choosing ? (
          <ul className="mt-6 grid gap-2">
            {projects.length ? projects.map((p) => (
              <li key={p.id}>
                <button onClick={() => { setPausedTitle(p.title); onPause(p.id); }} className="flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm hover:bg-secondary">
                  <span className="min-w-0 truncate">{p.title}</span><Pause size={14} className="shrink-0 text-sand-deep" />
                </button>
              </li>
            )) : <li className="text-sm text-muted-foreground">{tr("No active projects to rest.")}</li>}
            <button className="mt-2 text-xs text-muted-foreground underline underline-offset-4" onClick={() => setChoosing(false)}>{tr("Back")}</button>
          </ul>
        ) : (
          <div className="mt-8 grid gap-2">
            <button className={btnPrimary} onClick={() => setChoosing(true)}><Pause size={15} /> {tr("Pause a project")}</button>
            <button className={btnGhost} onClick={onContinue}>{tr("Continue anyway, deliberately")}</button>
          </div>
        )}
      </div>
    </div>
  );
}
