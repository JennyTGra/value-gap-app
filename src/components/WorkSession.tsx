import { useEffect, useState } from "react";
import { ArrowRight, Check, Pause, Play, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StepNote, StrategyNote } from "@/components/RoutinesPanel";
import { LinkBar } from "@/components/LinksEditor";
import { openLinks } from "@/lib/links";
import { isRoutineTrack, linksToOpen, routineTrackId, SESSION_LENGTHS, showedUpLine, todaysChoices, type Project, type Routine } from "@/lib/valuegap";
import {
  askToNotify, CHIME_KEY, clearStored, clock, isPaused, loadStored, notify, pauseCountdown, playChime, resumeCountdown, saveStored,
  secondsLeft, startCountdown, WORK_SESSION_KEY, type Countdown,
} from "@/lib/timer";

type Item = { key: string; title: string; kind: "task" | "routine" | "extra" };
export type SessionResult = { title: string; minutes: number; items: string[]; ambitionId?: string | undefined };
/** What is kept in this browser so a session survives leaving the view or reloading the page. */
export type SavedSession = {
  date: string; stage: "active" | "summary"; trackId: string; countdown: Countdown; flow: boolean; items: Item[];
  startedAt: number; pausedTotal: number; pausedAt: number | null;
};

const pill = (on: boolean) =>
  `rounded-full border px-4 py-2 text-sm transition ${on ? "border-primary bg-accent font-medium" : "bg-card hover:bg-secondary"}`;

export default function WorkSession(props: {
  tracks: { id: string; title: string }[]; initialTrack: string | null; resume: boolean;
  projects: Project[]; routines: Routine[]; routineDone: string[]; today: string;
  onToggleTask: (taskId: string, done: boolean) => void;
  onToggleRoutine: (stepId: string, title: string) => void;
  onRoutineNote: (routineId: string, stepId: string, note: string) => void;
  onExtra: (title: string, ambitionId: string | null) => void;
  onFinish: (s: SessionResult) => void; onCancel: () => void;
}) {
  const { tracks, projects, routines, routineDone, today } = props;
  const [init] = useState(() => {
    const s = props.resume ? loadStored<SavedSession>(WORK_SESSION_KEY) : null;
    return s && s.date === today && tracks.some((t) => t.id === s.trackId) ? s : null;
  });
  const [stage, setStage] = useState<"setup" | "active" | "summary">(init?.stage ?? "setup");
  const [trackId, setTrackId] = useState<string | null>(
    init?.trackId ?? (tracks.length === 1 ? tracks[0]?.id ?? null : tracks.find((t) => t.id === props.initialTrack)?.id ?? null),
  );
  const [minutes, setMinutes] = useState(25);
  const [custom, setCustom] = useState("");
  const [countdown, setCountdown] = useState<Countdown>(init?.countdown ?? { end: null, pausedLeft: null });
  const [flow, setFlow] = useState(init?.flow ?? false);
  const [items, setItems] = useState<Item[]>(init?.items ?? []);
  const [startedAt, setStartedAt] = useState(init?.startedAt ?? 0);
  // Time on hold (paused, or resting on the summary) never counts as worked time.
  const [pausedTotal, setPausedTotal] = useState(init?.pausedTotal ?? 0);
  const [pausedAt, setPausedAt] = useState<number | null>(init?.pausedAt ?? null);
  const [chime, setChime] = useState(() => loadStored<boolean>(CHIME_KEY) === true);
  const [extra, setExtra] = useState("");
  const [extending, setExtending] = useState(false);
  const [heldLinks, setHeldLinks] = useState(0);
  const [, tick] = useState(0);

  const track = tracks.find((t) => t.id === trackId);
  const project = projects.find((p) => p.id === trackId);
  const routine = routines.find((r) => routineTrackId(r.id) === trackId);
  const ambitionId = project?.id ?? null;
  const customMinutes = Math.round(Number(custom));
  const chosen = custom.trim() ? customMinutes : minutes;
  const valid = Number.isFinite(chosen) && chosen >= 1 && chosen <= 240;
  const paused = stage === "active" && !flow && isPaused(countdown);
  const left = secondsLeft(countdown, Date.now());
  const title = track?.title ?? "";

  const unhold = (now: number) => { if (pausedAt !== null) { setPausedTotal((t) => t + now - pausedAt); setPausedAt(null); } };
  const run = (m: number) => { const now = Date.now(); unhold(now); setCountdown(startCountdown(m, now)); setFlow(false); setExtending(false); setStage("active"); };
  const start = () => { const now = Date.now(); setHeldLinks(openLinks(linksToOpen(project ?? routine))); setStartedAt(now); setPausedTotal(0); setPausedAt(null); setCountdown(startCountdown(chosen, now)); setFlow(false); setStage("active"); };
  const togglePause = () => {
    const now = Date.now();
    if (paused) { unhold(now); setCountdown(resumeCountdown(countdown, now)); }
    else { setPausedAt(now); setCountdown(pauseCountdown(countdown, now)); }
  };
  const toggleChime = () => { const on = !chime; setChime(on); saveStored(CHIME_KEY, on); if (on) { askToNotify(); playChime(); } };

  useEffect(() => {
    if (stage === "setup" || !trackId) return;
    saveStored(WORK_SESSION_KEY, { date: today, stage, trackId, countdown, flow, items, startedAt, pausedTotal, pausedAt } satisfies SavedSession);
  }, [today, stage, trackId, countdown, flow, items, startedAt, pausedTotal, pausedAt]);

  useEffect(() => {
    if (stage !== "active" || flow || isPaused(countdown)) return;
    const check = () => {
      if (secondsLeft(countdown, Date.now()) > 0) { tick((n) => n + 1); return; }
      setPausedAt(countdown.end ?? Date.now());
      setStage("summary");
      if (chime) { playChime(); notify("Tiden är ute", `Dags att stämma av: ${title}`); }
    };
    const i = setInterval(check, 250);
    return () => clearInterval(i);
  }, [stage, flow, countdown, chime, title]);

  const toggleTask = (id: string, taskTitle: string) => {
    const was = items.some((i) => i.key === id);
    setItems(was ? items.filter((i) => i.key !== id) : [...items, { key: id, title: taskTitle, kind: "task" }]);
    props.onToggleTask(id, !was);
  };
  const toggleRoutine = (id: string, stepTitle: string) => {
    const was = routineDone.includes(id);
    setItems(was ? items.filter((i) => i.key !== id) : [...items, { key: id, title: stepTitle, kind: "routine" }]);
    props.onToggleRoutine(id, stepTitle);
  };
  const addExtra = () => {
    const t = extra.trim();
    if (!t) return;
    setItems([...items, { key: `extra-${items.length}-${Date.now()}`, title: t, kind: "extra" }]);
    props.onExtra(t, ambitionId);
    setExtra("");
  };

  /* ---------- Step 1: choose project and length ---------- */
  if (stage === "setup") {
    return (
      <section className="animate-fade-up mx-auto max-w-2xl rounded-2xl border bg-card p-6 sm:p-10">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre">Arbetspass</p>
        {tracks.length > 1 && (
          <fieldset className="mt-6">
            <legend className="text-lg font-medium">Vilket projekt vill du fokusera på nu?</legend>
            <div className="mt-4 grid gap-2 sm:grid-cols-2" role="radiogroup">
              {tracks.map((t) => {
                const on = trackId === t.id;
                return (
                  <button key={t.id} role="radio" aria-checked={on} onClick={() => setTrackId(t.id)}
                    className={`flex items-center gap-3 rounded-xl border px-4 py-3.5 text-left text-sm font-medium transition ${on ? "border-sand-deep bg-champagne/60" : "bg-background hover:bg-secondary"}`}>
                    <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${on ? "border-primary bg-primary text-primary-foreground" : ""}`}>{on && <Check size={10} />}</span>
                    <span className="min-w-0">{t.title}{isRoutineTrack(t.id) && <span className="block text-xs font-normal text-muted-foreground">Rutin</span>}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
        {tracks.length === 1 && <h1 className="mt-4 text-2xl sm:text-3xl">{title}</h1>}
        <fieldset className="mt-10">
          <legend className="text-lg font-medium">Hur länge vill du jobba innan vi stämmer av?</legend>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {SESSION_LENGTHS.map((m) => (
              <button key={m} aria-pressed={!custom.trim() && minutes === m} className={pill(!custom.trim() && minutes === m)} onClick={() => { setMinutes(m); setCustom(""); }}>{m} min</button>
            ))}
            <label className={`flex items-center gap-2 rounded-full border bg-card py-1 pl-4 pr-4 text-sm ${custom.trim() ? "border-primary" : ""}`}>
              <input type="number" inputMode="numeric" min={1} max={240} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Egen"
                aria-label="Egen längd i minuter" className="w-14 bg-transparent py-1 outline-none" />
              <span className="text-muted-foreground">min</span>
            </label>
          </div>
        </fieldset>
        <button role="switch" aria-checked={chime} onClick={toggleChime} className="mt-10 flex w-full items-center justify-between gap-4 rounded-xl border bg-background px-4 py-3.5 text-left text-sm transition hover:bg-secondary">
          <span className="min-w-0"><span className="font-medium">Mjuk signal när tiden är ute</span><span className="block text-xs text-muted-foreground">Valfritt. En stilla ton och en notis om fliken ligger i bakgrunden.</span></span>
          <span className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${chime ? "bg-primary" : "bg-border"}`}><span className={`h-5 w-5 rounded-full bg-card transition-transform ${chime ? "translate-x-5" : ""}`} /></span>
        </button>
        <div className="mt-10 flex items-center justify-between gap-4">
          <button className="text-sm text-muted-foreground hover:text-foreground" onClick={props.onCancel}>Avbryt</button>
          <Button size="lg" disabled={!track || !valid} onClick={start}>Starta passet <ArrowRight /></Button>
        </div>
      </section>
    );
  }

  /* ---------- Checklist: only what the chosen project or routine holds ---------- */
  const open = todaysChoices(project, today).filter((t) => !items.some((i) => i.key === t.id));
  const Box = ({ on }: { on: boolean }) => (
    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${on ? "border-success bg-success text-success-foreground" : "bg-card"}`}>{on && <Check size={13} />}</span>
  );
  const row = "flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left text-sm leading-snug hover:bg-secondary";
  const eyebrow = "px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre";
  const checklist = (
    <div className="grid gap-6 text-left">
      {project && (
        <div>
          <p className={eyebrow}>Dina mikrosteg</p>
          <ul className="mt-2 grid gap-0.5">
            {items.filter((i) => i.kind === "task").map((i) => (
              <li key={i.key}><button role="checkbox" aria-checked className={row} onClick={() => toggleTask(i.key, i.title)}><Box on /><span className="min-w-0 text-muted-foreground line-through">{i.title}</span></button></li>
            ))}
            {open.map((t) => (
              <li key={t.id}><button role="checkbox" aria-checked={false} className={row} onClick={() => toggleTask(t.id, t.title)}><Box on={false} /><span className="min-w-0">{t.title}</span></button></li>
            ))}
            {!open.length && !items.some((i) => i.kind === "task") && <li className="px-3 py-2 text-sm text-muted-foreground">Inga öppna steg just nu.</li>}
          </ul>
        </div>
      )}
      {routine && (
        <div>
          <p className={eyebrow}>Steg i rutinen</p>
          <ol className="mt-2 grid gap-1">
            {routine.steps.map((s, n) => {
              const on = routineDone.includes(s.id);
              return (
                <li key={s.id}>
                  <button role="checkbox" aria-checked={on} className={row} onClick={() => toggleRoutine(s.id, s.title)}><Box on={on} /><span className={`min-w-0 ${on ? "text-muted-foreground line-through" : ""}`}><span className="mr-1.5 text-xs tabular-nums text-muted-foreground">{n + 1}.</span>{s.title}</span></button>
                  <div className="pb-1 pl-11 pr-3"><StepNote note={s.note ?? ""} label={s.title} onSave={(text) => props.onRoutineNote(routine.id, s.id, text)} /></div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      <div>
        {items.some((i) => i.kind === "extra") && (
          <ul className="mb-2 grid gap-0.5">
            {items.filter((i) => i.kind === "extra").map((i) => <li key={i.key} className="flex items-center gap-3 px-3 py-2 text-sm"><Box on /><span className="min-w-0">{i.title}</span></li>)}
          </ul>
        )}
        <div className="flex items-center gap-2 px-3">
          <Plus size={15} className="shrink-0 text-muted-foreground" />
          <input value={extra} onChange={(e) => setExtra(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addExtra()}
            placeholder="Lägg till gjort steg" aria-label="Lägg till gjort steg"
            className="min-w-0 flex-1 border-b bg-transparent py-2 text-sm outline-none focus:border-primary" />
          <Button variant="ghost" size="sm" disabled={!extra.trim()} onClick={addExtra}>Lägg till</Button>
        </div>
      </div>
    </div>
  );

  /* ---------- Step 2: the quiet session ---------- */
  if (stage === "active") {
    return (
      <section className="animate-fade-up mx-auto max-w-2xl">
        <p className="text-center text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre">{title}</p>
        <p role="timer" aria-label="Återstående tid" className="mt-6 text-center font-serif text-6xl font-light tabular-nums tracking-tight sm:text-7xl">{flow ? "Flow" : clock(left)}</p>
        <p role="status" className="mt-3 text-center text-sm text-muted-foreground">{flow ? "Ingen timer – jobba så länge det känns bra." : paused ? "Passet är pausat. Tiden står still tills du återupptar." : "Vi stämmer av när tiden är ute."}</p>
        <LinkBar links={(project ?? routine)?.links} held={heldLinks} center className="mt-6" />
        <div className="mt-10 rounded-2xl border bg-card p-4 sm:p-7">{checklist}</div>
        {routine && <div className="mt-4"><StrategyNote routine={routine} /></div>}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {!flow && <Button variant="outline" size="lg" className="h-11 px-6 text-sm" onClick={togglePause}>{paused ? <><Play /> Återuppta</> : <><Pause /> Pausa passet</>}</Button>}
          <Button variant="outline" size="lg" className="h-11 px-6 text-sm" onClick={() => { setPausedAt(pausedAt ?? Date.now()); setStage("summary"); }}>Stäm av nu</Button>
        </div>
      </section>
    );
  }

  /* ---------- Step 3: summary ---------- */
  const elapsed = Math.max(1, Math.round(((pausedAt ?? Date.now()) - startedAt - pausedTotal) / 60000));
  return (
    <section className="animate-fade-up mx-auto max-w-2xl">
      <div role="status" className="rounded-2xl border border-success/40 bg-success-soft p-8 sm:p-10">
        <div className="grid h-12 w-12 place-items-center rounded-full bg-success text-success-foreground"><Check size={22} /></div>
        <h1 className="mt-6 text-2xl sm:text-3xl">Bra jobbat, du har åstadkommit det här:</h1>
        {items.length ? (
          <ul className="mt-5 list-disc space-y-2 pl-5 marker:text-success-deep">
            {items.map((i) => <li key={i.key}>{i.title}</li>)}
          </ul>
        ) : (
          <p className="mt-5 text-lg">{showedUpLine(title)}</p>
        )}
        <p className="mt-6 text-sm text-muted-foreground">{title} · {elapsed} min</p>
      </div>

      <details className="mt-4 rounded-2xl border bg-card p-5 sm:p-6" open={!items.length}>
        <summary className="cursor-pointer text-sm text-muted-foreground">Bocka av eller lägg till något du hann med</summary>
        <div className="mt-4">{checklist}</div>
      </details>

      {extending ? (
        <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
          <button className={pill(false)} onClick={() => run(15)}>+15 min</button>
          <button className={pill(false)} onClick={() => run(25)}>+25 min</button>
          <button className={pill(false)} onClick={() => { unhold(Date.now()); setFlow(true); setExtending(false); setStage("active"); }}>Fortsätt i flow utan timer</button>
          <button className="px-3 text-sm text-muted-foreground" onClick={() => setExtending(false)}>Tillbaka</button>
        </div>
      ) : (
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button variant="outline" size="lg" onClick={() => setExtending(true)}>Fortsätt jobba</Button>
          <Button size="lg" className="bg-success text-success-foreground hover:bg-success-deep"
            onClick={() => { clearStored(WORK_SESSION_KEY); props.onFinish({ title, minutes: elapsed, items: items.map((i) => i.title), ambitionId: ambitionId ?? undefined }); }}>
            Avsluta &amp; stäng passet
          </Button>
        </div>
      )}
    </section>
  );
}
