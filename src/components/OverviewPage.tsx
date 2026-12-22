import { tr } from "@/lib/i18n";
import { useState } from "react";
import { Archive, ArrowRight, Check, Moon, Pause, PencilLine, Play, Plus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { frequencyLabel } from "@/components/RoutinesPanel";
import { currentPhaseIndex, overviewGroups, routineDueOn, type AppData, type Project } from "@/lib/valuegap";

const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre";
const pageTitle = "text-4xl leading-[1.1] md:text-[42px] lg:text-5xl";
const card = "min-w-0 rounded-xl border bg-card p-7";
const row = "grid grid-cols-[minmax(0,1fr)] items-center gap-3 rounded-xl border bg-card px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto]";

export type FinishedHandlers = {
  onReflect: (id: string, text: string) => void; onArchive: (id: string, archived: boolean) => void; onDelete: (id: string) => void;
};

/** A short look back at a finished project. The button says clearly when the text is saved. */
export function ReflectionField({ project, onSave, autoFocus = false }: { project: Project; onSave: (text: string) => void; autoFocus?: boolean }) {
  const [text, setText] = useState(project.reflection ?? "");
  const saved = text.trim() === (project.reflection ?? "");
  const id = `reflection-${project.id}`;
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">{tr("A short reflection")}</label>
      <textarea id={id} autoFocus={autoFocus} value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder={tr("What are you taking with you from this project?")}
        className="mt-2 w-full rounded-xl border bg-background p-4 text-sm leading-relaxed outline-hidden focus:ring-2 focus:ring-ring" />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="flex items-center gap-1.5 text-xs text-success-deep">{saved && !!project.reflection && <><Check size={13} /> {tr("Reflection saved")}</>}</p>
        <Button variant="outline" size="sm" disabled={saved} onClick={() => onSave(text.trim())}>{tr("Save reflection")}</Button>
      </div>
    </div>
  );
}

/** Archive or delete a finished project. Deleting asks once more, calmly. */
export function FinishedActions({ project, onArchive, onDelete }: { project: Project; onArchive: (archived: boolean) => void; onDelete: () => void }) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <div role="group" aria-label={tr("Delete the project?")} className="flex flex-wrap items-center gap-2 text-sm">
        <span className="mr-1 text-muted-foreground">{tr("Delete the project for good? What you did stays in your history.")}</span>
        <Button variant="outline" size="sm" onClick={onDelete}>{tr("Yes, delete")}</Button>
        <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>{tr("Keep it")}</Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {project.archived
        ? <Button variant="outline" size="sm" onClick={() => onArchive(false)}><RotateCcw /> {tr("Move back from the archive")}</Button>
        : <Button variant="outline" size="sm" onClick={() => onArchive(true)}><Archive /> {tr("Archive")}</Button>}
      <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setAsking(true)}><Trash2 /> {tr("Delete")}</Button>
    </div>
  );
}

const stepsLeft = (p: Project) => p.phases.flatMap((ph) => ph.tasks).filter((t) => !t.done).length;
const pct = (p: Project) => { const all = p.phases.flatMap((ph) => ph.tasks); return all.length ? Math.round((all.filter((t) => t.done).length / all.length) * 100) : 0; };

/** One page for everything that is going on: every plan and routine, and what is finished. */
export default function OverviewPage(props: FinishedHandlers & {
  data: AppData; today: string;
  onOpen: (id: string) => void; onPause: (id: string) => void; onStart: (id: string) => void;
  onNew: () => void; onStartRoutine: (id: string) => void; onRoutines: () => void;
}) {
  const { data, today } = props;
  const { active, paused, finished, archived } = overviewGroups(data.projects);
  const area = (id: string | undefined) => data.areas.find((a) => a.id === id)?.name;
  const done = data.routineDone.date === today ? data.routineDone.ids : [];
  return (
    <section className="animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
        <div className="min-w-0"><p className={eyebrow}>{tr("Plans & routines")}</p><h1 className={pageTitle + " mt-3"}>{tr("Ambition overview")}</h1></div>
        <Button size="lg" className="h-11 px-6 text-sm" onClick={props.onNew}><Plus /> {tr("New ambition")}</Button>
      </div>

      <h2 className={eyebrow + " mt-12"}>{tr("Active plans")}</h2>
      {active.length ? (
        <ul className="mt-4 grid gap-5 sm:grid-cols-2">
          {active.map((p) => (
            <li key={p.id} className={card + " flex flex-col"}>
              <p className="truncate text-xs uppercase tracking-[0.12em] text-muted-foreground">{area(p.areaId) ?? tr("Project")}</p>
              <h3 className="mt-3 text-[19px] font-medium leading-[1.35]">{p.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{tr("Phase {n} of {total}", { n: Math.min(currentPhaseIndex(p) + 1, p.phases.length), total: p.phases.length })} · {stepsLeft(p)} {tr("steps left")}</p>
              <div className="mt-4 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: `${pct(p)}%` }} /></div>
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-6">
                <Button size="sm" onClick={() => props.onOpen(p.id)}>{tr("Open")} <ArrowRight /></Button>
                <Button variant="ghost" size="sm" className="text-muted-foreground" aria-label={`${tr("Pause project")}: ${p.title}`} onClick={() => props.onPause(p.id)}><Pause /> {tr("Pause project")}</Button>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="mt-4 text-sm text-muted-foreground">{tr("No active plans right now.")}</p>}

      {paused.length > 0 && (
        <>
          <h2 className={eyebrow + " mt-12"}>{tr("Paused projects")}</h2>
          <ul className="mt-4 grid gap-2">
            {paused.map((p) => (
              <li key={p.id} className={row}>
                <button className="min-w-0 text-left hover:underline" onClick={() => props.onOpen(p.id)}><span className="block truncate font-medium">{p.title}</span><span className="text-xs text-muted-foreground">{tr("Paused – it rests safely until you start it again.")}</span></button>
                <Button variant="outline" size="sm" aria-label={`${tr("Start project")}: ${p.title}`} onClick={() => props.onStart(p.id)}><Play /> {tr("Start project")}</Button>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-12 flex flex-wrap items-end justify-between gap-3">
        <h2 className={eyebrow}>{tr("Routines")}</h2>
        <Button variant="ghost" size="sm" className="-mr-3 text-muted-foreground" onClick={props.onRoutines}><PencilLine /> {data.routines.length ? tr("Manage routines") : tr("Create a routine")}</Button>
      </div>
      {data.routines.length ? (
        <ul className="mt-4 grid gap-2">
          {data.routines.map((r) => {
            const due = r.steps.length > 0 && routineDueOn(r, today);
            const allDone = due && r.steps.every((s) => done.includes(s.id));
            return (
              <li key={r.id} className={row}>
                <span className="min-w-0"><span className="block truncate font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{area(r.areaId) ? `${area(r.areaId)} · ` : ""}{frequencyLabel(r)}</span></span>
                {allDone ? <span className="flex items-center gap-1.5 text-sm text-success-deep"><Check size={15} /> {tr("Done for today")}</span>
                  : due ? <Button variant="outline" size="sm" aria-label={`${tr("Start")}: ${r.name}`} onClick={() => props.onStartRoutine(r.id)}><Play /> {tr("Start")}</Button>
                  : <span className="text-xs text-muted-foreground">{tr("Not today")}</span>}
              </li>
            );
          })}
        </ul>
      ) : <p className="mt-4 text-sm text-muted-foreground">{tr("No routines yet.")}</p>}

      {finished.length > 0 && (
        <>
          <h2 className={eyebrow + " mt-12"}>{tr("Completed projects")}</h2>
          <ul className="mt-4 grid gap-5">
            {finished.map((p) => (
              <li key={p.id} className={card}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="flex min-w-0 items-start gap-2.5 text-[19px] font-medium leading-[1.35]"><Check size={18} className="mt-1 shrink-0 text-success-deep" /><span className="min-w-0">{p.title}</span></h3>
                  <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => props.onOpen(p.id)}>{tr("Open")} <ArrowRight /></Button>
                </div>
                <div className="mt-5"><ReflectionField project={p} onSave={(text) => props.onReflect(p.id, text)} /></div>
                <div className="mt-5 border-t pt-5"><FinishedActions project={p} onArchive={(a) => props.onArchive(p.id, a)} onDelete={() => props.onDelete(p.id)} /></div>
              </li>
            ))}
          </ul>
        </>
      )}

      {archived.length > 0 && (
        <details className="mt-12">
          <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">{tr("Archive ({n})", { n: archived.length })}</summary>
          <ul className="mt-4 grid gap-2">
            {archived.map((p) => (
              <li key={p.id} className="rounded-xl border bg-card px-5 py-4">
                <button className="min-w-0 text-left font-medium hover:underline" onClick={() => props.onOpen(p.id)}>{p.title}</button>
                {p.reflection && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{p.reflection}</p>}
                <div className="mt-3"><FinishedActions project={p} onArchive={(a) => props.onArchive(p.id, a)} onDelete={() => props.onDelete(p.id)} /></div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/** The warm moment when the last step of a whole project is checked off. */
export function ProjectCelebration({ project, onReflect, onArchive, onRest, onToday }: {
  project: Project; onReflect: (text: string) => void; onArchive: () => void; onRest: () => void; onToday: () => void;
}) {
  const [reflecting, setReflecting] = useState(false);
  const option = "flex w-full items-start gap-4 rounded-xl border bg-card p-6 text-left transition hover:border-foreground/30 active:scale-[0.99]";
  return (
    <section className="animate-fade-up mx-auto max-w-2xl text-center">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-success-soft text-success-deep"><Sparkles size={30} /></span>
      <p className={eyebrow + " mt-8"}>{project.title}</p>
      <h1 className={pageTitle + " mt-4"}>{tr("Congratulations! You've completed your project!")}</h1>
      <p className="mt-5 text-lg text-muted-foreground">{tr("Every step is done. What would you like to do now?")}</p>
      <div className="mt-10 grid gap-3 text-left">
        {reflecting ? (
          <div className="rounded-xl border bg-card p-6"><ReflectionField project={project} onSave={onReflect} autoFocus /></div>
        ) : (
          <button className={option} onClick={() => setReflecting(true)}><PencilLine size={18} className="mt-1 shrink-0 text-ochre" /><span><span className="block text-[19px] font-medium leading-[1.35]">{tr("Reflect")}</span><span className="mt-1 block text-sm text-muted-foreground">{tr("Write a few lines about what you are taking with you.")}</span></span></button>
        )}
        <button className={option} onClick={onArchive}><Archive size={18} className="mt-1 shrink-0 text-ochre" /><span><span className="block text-[19px] font-medium leading-[1.35]">{tr("Archive the project")}</span><span className="mt-1 block text-sm text-muted-foreground">{tr("Put it away in the archive. You can always look at it again.")}</span></span></button>
        <button className={option} onClick={onRest}><Moon size={18} className="mt-1 shrink-0 text-ochre" /><span><span className="block text-[19px] font-medium leading-[1.35]">{tr("Rest")}</span><span className="mt-1 block text-sm text-muted-foreground">{tr("Close the screen for today. You have earned it.")}</span></span></button>
      </div>
      <button className="mt-8 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={onToday}>{tr("Back to today's view")}</button>
    </section>
  );
}
