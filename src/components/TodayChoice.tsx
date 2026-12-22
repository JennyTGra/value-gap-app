import { locale, tr } from "@/lib/i18n";
import { useState } from "react";
import { ArrowRight, ArrowUpDown, CalendarArrowUp, Check, Leaf, Pause, Pencil, Play, Plus, Sun, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StepNote, StrategyNote } from "@/components/RoutinesPanel";
import { LinkBar } from "@/components/LinksEditor";
import { doneRoutineIds, routineChoices, routinesDue, routineTrackId, todaysChoices, type AppData, type TodayOption } from "@/lib/valuegap";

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
};

/** Today's 2-second choice: a few quiet cards first, then only the chosen one with at most two steps. */
export default function TodayChoice(props: Props) {
  const { data, today, now, shown, more } = props;
  const [picked, setPicked] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [stepId, setStepId] = useState<string | null>(null);
  const [later, setLater] = useState(false);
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
  const pick = (o: TodayOption) => { setPicked(o.id); setLater(false); setStepId(null); setEditing(null); if (o.kind === "project") props.onPick(o.id); };
  // Switching is one click: no questions about tomorrow or next week.
  const back = !single && <Button variant="outline" size="lg" onClick={() => { setPicked(null); setLater(false); }}>{tr("Choose something else")}</Button>;
  const quiet = "text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground";

  const pending = props.pendingSession && (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sand-deep/30 bg-champagne/40 p-5 text-left sm:p-6">
      <div className="min-w-0"><p className={eyebrow}>{tr("Work session in progress")}</p><p className="mt-1.5 text-sm">{props.pendingSession} {tr("– the session is waiting where you left it.")}</p></div>
      <div className="flex flex-wrap items-center gap-1"><Button onClick={props.onResumeSession}><Play /> {tr("Return to the session")}</Button><Button variant="ghost" size="sm" onClick={props.onDropSession}>{tr("Let the session go")}</Button></div>
    </div>
  );
  const footer = (
    <section aria-labelledby="today-routines" className="mt-14 border-t pt-8 text-left">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 id="today-routines" className={eyebrow}>{tr("Routines & Presence")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{tr("Recurring things you want to show up for, such as a morning start or a weekly review.")}</p>
        </div>
        <Button variant="outline" size="sm" onClick={props.onRoutines}>{data.routines.length ? tr("Manage routines") : <><Plus /> {tr("Create a routine")}</>}</Button>
      </div>
      {dueRoutines.length > 0 ? (
        <ul className="mt-5 grid gap-2">
          {dueRoutines.map((r) => {
            const n = r.steps.filter((s) => done.includes(s.id)).length;
            return (
              <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-card px-5 py-4">
                <span className="min-w-0"><span className="block truncate font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{n} {tr("of")} {r.steps.length} {tr("steps")}</span></span>
                {n === r.steps.length
                  ? <span className="flex items-center gap-1.5 text-sm text-success-deep"><Check size={15} /> {tr("Done for today")}</span>
                  : <Button size="sm" aria-label={`${tr("Start")}: ${r.name}`} onClick={() => props.onStartRoutine(r.id)}><Play /> {tr("Start")}</Button>}
              </li>
            );
          })}
        </ul>
      ) : data.routines.length > 0 && <p className="mt-5 text-sm text-muted-foreground">{tr("No routine is planned for today.")}</p>}
    </section>
  );

  if (!everything.length) {
    return (
      <section className="animate-fade-up text-center">
        <h1 className={pageTitle}>{data.projects.length ? tr("Everything is resting right now.") : tr("Nothing is waiting for you today.")}</h1>
        <p className="mt-3 text-muted-foreground">{tr("That's perfectly fine. You'll find your projects and routines in the menu whenever you like.")}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button variant="outline" size="lg" className="h-11 px-6 text-sm" onClick={props.onNew}><Plus /> {tr("New ambition")}</Button>
        </div>
        {pending}
        {footer}
      </section>
    );
  }

  const choices = todaysChoices(project, today);
  const resume = project?.phases.flatMap((ph) => ph.tasks).find((t) => t.started && !t.done);
  const target = choices.find((t) => t.id === stepId) ?? resume ?? choices[0];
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
              {choices.length ? (
                <ul className="mt-6 grid gap-2.5" role="radiogroup" aria-label={tr("Your next steps")}>
                  {choices.map((t) => {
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
                          <span className="min-w-0 leading-snug">{t.title}</span>
                        </button>
                        <button aria-label={`${tr("Edit")} ${t.title}`} className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground" onClick={() => setEditing(t.id)}><Pencil size={13} /></button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-6 rounded-xl bg-secondary/60 px-4 py-4 text-sm text-muted-foreground">{tr("Nothing is waiting for you here today. The steps rest calmly until their day.")}</p>
              )}
              {choices.length > 1 && !snoozed && (
                <button className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground" onClick={() => { const [x, y] = choices; if (x && y) props.onSwap(x.id, y.id); }}><ArrowUpDown size={12} /> {tr("Swap order")}</button>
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
                    <Button size="lg" disabled={!target} onClick={() => target && props.onStart(target.id, project.id)}>{resume && target?.id === resume.id ? tr("Continue the step") : tr("Start now")} <ArrowRight /></Button>
                    {back}
                  </div>
                  <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
                    <button className={quiet} onClick={() => props.onLongSession(project.id)}>{tr("Work on several steps with a timer instead")}</button>
                    {choices.length > 0 && <button className={quiet} aria-expanded={later} onClick={() => setLater(!later)}>{tr("Not today")}</button>}
                  </div>
                </>
              )}
              {later && !snoozed && (
                <div className={`${card} animate-fade-up mt-3 grid max-w-sm gap-1 p-2`}>
                  <MenuItem icon={<Pause size={15} />} label={tr("+30 minutes of calm rest")} onClick={() => { setLater(false); props.onSnooze(); }} />
                  <MenuItem icon={<CalendarArrowUp size={15} />} label={tr("Gently move to tomorrow")} onClick={() => { setLater(false); props.onDefer(choices.map((c) => c.id), 1); }} />
                  <MenuItem icon={<CalendarArrowUp size={15} />} label={tr("Move to next week")} onClick={() => { setLater(false); props.onDefer(choices.map((c) => c.id), 7); }} />
                  <MenuItem icon={<Leaf size={15} />} label={tr("Mark as planned recovery")} onClick={() => { setLater(false); props.onRecovery(); }} />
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
