import { locale, tr } from "@/lib/i18n";
import { useState } from "react";
import { ArrowRight, ArrowUpDown, CalendarArrowUp, Check, Leaf, Pause, Pencil, Play, Plus, Sun, Target, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StepNote, StrategyNote } from "@/components/RoutinesPanel";
import { LinkBar } from "@/components/LinksEditor";
import { doneRoutineIds, isFinished, routineChoices, routinesDue, routineTrackId, todaysChoices, type AppData, type TodayOption } from "@/lib/valuegap";

const card = "rounded-xl border bg-card";
const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre";
const pageTitle = "text-4xl leading-[1.1] md:text-[42px] lg:text-5xl";
const tag = "inline-flex max-w-full items-center text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre";

type Props = {
  data: AppData; today: string; now: number; shown: TodayOption[]; more: TodayOption[]; greeting: string;
  onPick: (projectId: string) => void;
  onStart: (taskId: string, projectId: string) => void; onStartRoutine: (routineId: string) => void;
  onSnooze: () => void; onWake: () => void; onDefer: (ids: string[], days: number) => void; onRecovery: () => void;
  onNew: () => void; onRename: (id: string, title: string) => void; onOverview: (projectId: string) => void;
  onToggleRoutine: (stepId: string, title: string) => void; onRoutineNote: (routineId: string, stepId: string, note: string) => void;
  onSwap: (a: string, b: string) => void; onLongSession: (projectId: string) => void; onRoutines: () => void;
  pendingSession: string | null; onResumeSession: () => void; onDropSession: () => void;
  onToggleStep: (taskId: string, done: boolean) => void; onPause: (projectId: string) => void; onStartProject: (projectId: string) => void;
};

/** Today's 2-second choice: a few quiet cards first, then only the chosen one with at most two steps. */
export default function TodayChoice(props: Props) {
  const { data, today, now, shown, more } = props;
  const [picked, setPicked] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [stepId, setStepId] = useState<string | null>(null);
  const [later, setLater] = useState(false);
  const [checking, setChecking] = useState(false);
  const [justDone, setJustDone] = useState<string[]>([]);
  const [pausedNote, setPausedNote] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const everything = [...shown, ...more];
  const single = everything.length === 1;
  const chosen = everything.find((o) => o.id === picked) ?? (single ? everything[0] : undefined);
  const project = chosen?.kind === "project" ? data.projects.find((p) => p.id === chosen.id) : undefined;
  const routine = chosen?.kind === "routine" ? data.routines.find((r) => routineTrackId(r.id) === chosen.id) : undefined;
  const done = doneRoutineIds(data, today);
  const dueRoutines = routinesDue(data.routines, today);
  const restedToday = data.historyLog.some((e) => e.date === today && e.status === "RECOVERY");
  const snoozed = data.snoozeUntil !== null && now < data.snoozeUntil;
  const pick = (o: TodayOption) => { setPicked(o.id); setLater(false); setStepId(null); setEditing(null); setChecking(false); setJustDone([]); setPausedNote(null); if (o.kind === "project") props.onPick(o.id); };
  // Switching is one click: no questions about tomorrow or next week.
  const back = !single && <Button variant="outline" size="lg" onClick={() => { setPicked(null); setLater(false); }}>{tr("Choose something else")}</Button>;
  const quiet = "text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground";

  const pending = props.pendingSession && (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sand-deep/30 bg-champagne/40 p-5 text-left sm:p-6">
      <div className="min-w-0"><p className={eyebrow}>{tr("Work session in progress")}</p><p className="mt-1.5 text-sm">{props.pendingSession} {tr("– the session is waiting where you left it.")}</p></div>
      <div className="flex flex-wrap items-center gap-1"><Button onClick={props.onResumeSession}><Play /> {tr("Return to the session")}</Button><Button variant="ghost" size="sm" onClick={props.onDropSession}>{tr("Let the session go")}</Button></div>
    </div>
  );
  const pausedProjects = data.projects.filter((p) => p.paused && !isFinished(p));
  const routinesLeft = dueRoutines.filter((r) => r.steps.some((x) => !done.includes(x.id))).length;
  // One quiet place below the choice: what is paused, and the way to the routines. Nothing here competes with the cards.
  const footer = (
    <div className="mt-14 border-t pt-8 text-left">
      {pausedProjects.length > 0 && (
        <section aria-labelledby="today-paused" className="mb-8">
          <h2 id="today-paused" className={eyebrow}>{tr("Paused")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{tr("Paused projects rest here and never show up among today's choices until you start them again.")}</p>
          <ul className="mt-4 grid gap-2">
            {pausedProjects.map((p) => (
              <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-card px-5 py-4">
                <span className="min-w-0"><span className="block truncate font-medium">{p.title}</span><span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Pause size={11} /> {tr("Paused")}</span></span>
                <Button variant="outline" size="sm" aria-label={`${tr("Start project")}: ${p.title}`} onClick={() => { setPausedNote(null); props.onStartProject(p.id); }}><Play /> {tr("Start project")}</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="today-routines" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 id="today-routines" className={eyebrow}>{tr("Routines & Presence")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {dueRoutines.length === 0 ? (data.routines.length ? tr("No routine is planned for today.") : tr("Recurring things you want to show up for, such as a morning start or a weekly review."))
              : routinesLeft === 0 ? tr("Today's routines are done.") : tr("Today's routines are among your choices above.")}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={props.onRoutines}>{data.routines.length ? tr("Manage routines") : <><Plus /> {tr("Create a routine")}</>}</Button>
      </section>
    </div>
  );

  const pausedLine = pausedNote && <p role="status" className="mt-8 flex items-start gap-2.5 rounded-xl border bg-card px-5 py-4 text-sm"><Pause size={15} className="mt-0.5 shrink-0 text-muted-foreground" /><span className="min-w-0">{tr('"{title}" is paused. It rests under Paused further down until you start it again.', { title: pausedNote })}</span></p>;

  if (!everything.length) {
    return (
      <section className="animate-fade-up text-center">
        <h1 className={pageTitle}>{data.projects.length ? tr("Everything is resting right now.") : tr("Nothing is waiting for you today.")}</h1>
        <p className="mt-3 text-muted-foreground">{tr("That's perfectly fine. You'll find your projects and routines in the menu whenever you like.")}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button variant="outline" size="lg" className="h-11 px-6 text-sm" onClick={props.onNew}><Plus /> {tr("New ambition")}</Button>
        </div>
        {pending}
        <div className="text-left">{pausedLine}</div>
        {footer}
      </section>
    );
  }

  const choices = todaysChoices(project, today);
  const resume = project?.phases.flatMap((ph) => ph.tasks).find((t) => t.started && !t.done);
  // A started step is always in view, also when it is not next in line.
  const steps = resume && !choices.some((c) => c.id === resume.id) ? [resume, ...choices.slice(0, 1)] : choices;
  const target = steps.find((t) => t.id === stepId) ?? resume ?? steps[0];
  const nextSteps = routine ? routineChoices(routine, done) : [];

  return (
    <section className="animate-fade-up">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <span aria-hidden="true" className="grid h-16 w-16 shrink-0 place-items-center rounded-full border bg-card text-ochre"><Sun size={32} strokeWidth={1.6} /></span>
        <div className="min-w-0 flex-1">
          <p className={eyebrow}>{tr("Today")}</p>
          <h1 className={pageTitle + " mt-2"}>{tr(props.greeting)}</h1>
        </div>
      </div>

      {pending}
      {pausedLine}

      {restedToday ? (
        <div className={`${card} mt-8 px-6 py-12 text-center`}>
          <Leaf className="mx-auto text-sand-deep" size={20} />
          <p className="mt-4 text-2xl">{tr("You've done well today!")}</p>
          <p className="mt-2 text-sm text-muted-foreground">{tr("Planned recovery. A rest day preserves your cognitive energy.")}</p>
        </div>
      ) : !chosen ? (
        <>
          <ul className={`mt-8 grid gap-5 sm:grid-cols-2 transition-opacity duration-700 ${snoozed ? "opacity-50" : ""}`}>
            {(showMore ? everything : shown).map((o, i) => (
              <li key={o.id} className="min-w-0">
                <button onClick={() => pick(o)} className={`${card} flex h-full min-h-44 w-full flex-col items-start gap-4 p-7 text-left transition hover:border-foreground/30 active:scale-[0.99]`}>
                  <span aria-hidden="true" className="text-[11px] font-semibold tabular-nums tracking-[0.18em] text-ochre">{String(i + 1).padStart(2, "0")}</span>
                  <span className="text-[19px] font-medium leading-[1.35]">{o.title}</span>
                  <span className="mt-auto min-w-0 max-w-full text-xs uppercase tracking-[0.12em] text-muted-foreground"><span className="block truncate">{o.area ?? (o.kind === "routine" ? tr("Routine") : tr("Project"))}</span><span className="mt-1 block">{o.meta}</span></span>
                </button>
              </li>
            ))}
          </ul>
          {more.length > 0 && <button className="mt-4 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => setShowMore(!showMore)}>{showMore ? tr("Show fewer") : tr("Show {n} more", { n: more.length })}</button>}
        </>
      ) : (
        <article aria-label={chosen.title} className={`${card} animate-fade-up mt-8 rounded-2xl p-7 sm:p-10 ${snoozed ? "opacity-60" : ""}`}>
          <span className={tag}><span className="truncate">{chosen.area ?? (chosen.kind === "routine" ? tr("Routine") : tr("Project"))}</span></span>
          <h2 className="mt-4 text-3xl leading-[1.15] sm:text-4xl">{chosen.title}</h2>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span>{chosen.meta}{routine ? ` · ${routine.steps.length - routine.steps.filter((s) => !done.includes(s.id)).length} ${tr("of")} ${routine.steps.length} ${tr("steps")}` : ""}</span>
            {project && <button className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-foreground" onClick={() => props.onOverview(project.id)}><Target size={12} /> {tr("Ambition overview")}</button>}
          </p>
          <LinkBar links={(project ?? routine)?.links} className="mt-5" />

          {project && (
            <>
              {resume && <p className="mt-6 rounded-xl bg-champagne/40 px-4 py-3 text-sm"><span className="font-medium">{tr("Started ·")} {resume.title}.</span> {tr("Here is where you were:")} {resume.resumeNote || tr("You started this step.")}</p>}
              {steps.length ? (
                <ul className="mt-6 grid gap-2.5" role="radiogroup" aria-label={tr("Your next steps")}>
                  {steps.map((t) => {
                    const on = target?.id === t.id;
                    if (editing === t.id) {
                      return (
                        <li key={t.id}><input autoFocus defaultValue={t.title} aria-label={tr("Edit step")}
                          onBlur={(e) => { if (e.target.value.trim()) props.onRename(t.id, e.target.value.trim()); setEditing(null); }}
                          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                          className="w-full rounded-xl border bg-background px-4 py-3.5 text-base outline-hidden focus:ring-2 focus:ring-ring" /></li>
                      );
                    }
                    return (
                      <li key={t.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border px-4 py-3.5 transition ${on ? "border-sand-deep/40 bg-champagne/30" : "bg-background"}`}>
                        <button role="radio" aria-checked={on} onClick={() => setStepId(t.id)} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 text-left">
                          <span className={`mt-1 grid h-4 w-4 place-items-center rounded-full border ${on ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}>{on && <Check size={10} />}</span>
                          <span className="min-w-0 leading-snug">{t.title}{t.started && <span className="mt-1 block text-[11px] font-semibold uppercase tracking-[0.14em] text-ochre">{tr("Started")}</span>}</span>
                        </button>
                        <button aria-label={`${tr("Edit")} ${t.title}`} className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground" onClick={() => setEditing(t.id)}><Pencil size={13} /></button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-6 rounded-xl bg-secondary/60 px-4 py-4 text-sm text-muted-foreground">{tr("Nothing is waiting for you here today. The steps rest calmly until their day.")}</p>
              )}
              {!snoozed && (
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                  {steps.length > 1 && <button className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground" onClick={() => { const [x, y] = steps; if (x && y) props.onSwap(x.id, y.id); }}><ArrowUpDown size={12} /> {tr("Swap order")}</button>}
                  <button className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground" aria-expanded={checking} onClick={() => setChecking(!checking)}><Check size={12} /> {tr("Check off a step you have already done")}</button>
                </div>
              )}
              {checking && !snoozed && (
                <ul aria-label={tr("All steps in the project")} className="animate-fade-up mt-3 grid gap-0.5 rounded-xl border bg-background p-3">
                  {project.phases.flatMap((ph) => ph.tasks).filter((t) => !t.done || justDone.includes(t.id)).map((t) => (
                    <li key={t.id}>
                      <button type="button" role="checkbox" aria-checked={!!t.done} className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-lg px-2 py-2 text-left text-sm leading-snug hover:bg-secondary"
                        onClick={() => { setJustDone((j) => (t.done ? j.filter((x) => x !== t.id) : [...j, t.id])); props.onToggleStep(t.id, !t.done); }}>
                        <span className={`mt-0.5 grid h-[18px] w-[18px] place-items-center rounded-md border ${t.done ? "border-success bg-success-soft text-success-deep" : "bg-card"}`}>{t.done && <Check size={12} />}</span>
                        <span className={`min-w-0 ${t.done ? "text-muted-foreground" : ""}`}>{t.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {snoozed ? (
                <div className="mt-8 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-sand-deep" />
                  {tr("Resting in the background until")} {new Date(data.snoozeUntil ?? now).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })}.
                  <button className="underline underline-offset-4" onClick={props.onWake}>{tr("I'm ready now")}</button>
                </div>
              ) : (
                <>
                  <div className="mt-8 flex flex-wrap items-center gap-3">
                    <Button size="lg" disabled={!target} onClick={() => target && props.onStart(target.id, project.id)}>{target?.started ? tr("Continue the step") : tr("Start now")} <ArrowRight /></Button>
                    {back}
                  </div>
                  <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
                    <button className={quiet + " inline-flex items-center gap-1.5"} onClick={() => { setPausedNote(project.title); setPicked(null); props.onPause(project.id); }}><Pause size={13} /> {tr("Pause project")}</button>
                    <button className={quiet} aria-expanded={later} onClick={() => setLater(!later)}>{tr("More options")}</button>
                  </div>
                </>
              )}
              {later && !snoozed && (
                <div className={`${card} animate-fade-up mt-3 grid max-w-sm gap-1 p-2`}>
                  <MenuItem icon={<Timer size={15} />} label={tr("Work on several steps with a timer")} onClick={() => { setLater(false); props.onLongSession(project.id); }} />
                  {choices.length > 0 && <>
                    <MenuItem icon={<Pause size={15} />} label={tr("+30 minutes of calm rest")} onClick={() => { setLater(false); props.onSnooze(); }} />
                    <MenuItem icon={<CalendarArrowUp size={15} />} label={tr("Gently move to tomorrow")} onClick={() => { setLater(false); props.onDefer(choices.map((c) => c.id), 1); }} />
                    <MenuItem icon={<CalendarArrowUp size={15} />} label={tr("Move to next week")} onClick={() => { setLater(false); props.onDefer(choices.map((c) => c.id), 7); }} />
                    <MenuItem icon={<Leaf size={15} />} label={tr("Mark as planned recovery")} onClick={() => { setLater(false); props.onRecovery(); }} />
                  </>}
                </div>
              )}
            </>
          )}

          {routine && (
            <>
              <ol className="mt-6 grid gap-2.5">
                {nextSteps.map((s) => (
                  <li key={s.id} className="rounded-xl border bg-background px-4 py-3.5">
                    <button role="checkbox" aria-checked={false} onClick={() => props.onToggleRoutine(s.id, s.title)} className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-start gap-3 text-left leading-snug">
                      <span className="mt-0.5 grid h-5 w-5 place-items-center rounded-md border bg-card" />
                      <span className="min-w-0">{s.title}</span>
                    </button>
                    <div className="pl-8"><StepNote note={s.note ?? ""} label={s.title} onSave={(n) => props.onRoutineNote(routine.id, s.id, n)} /></div>
                  </li>
                ))}
              </ol>
              <div className="mt-4"><StrategyNote routine={routine} /></div>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button size="lg" onClick={() => props.onStartRoutine(routine.id)}>{tr("Start now")} <ArrowRight /></Button>
                {back}
              </div>
            </>
          )}
        </article>
      )}
      {footer}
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
