import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ROUTINE_TRACK, SESSION_LENGTHS, showedUpLine, todaysChoices, type Project, type Routine } from "@/lib/valuegap";

type Item = { key: string; title: string; kind: "task" | "routine" | "extra" };
export type SessionResult = { title: string; minutes: number; items: string[]; ambitionId?: string | undefined };

const pill = (on: boolean) =>
  `rounded-full border px-4 py-2 text-sm transition ${on ? "border-primary bg-accent font-medium" : "bg-card hover:bg-secondary"}`;
const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export default function WorkSession(props: {
  tracks: { id: string; title: string }[]; initialTrack: string | null;
  projects: Project[]; routines: Routine[]; routineDone: string[]; today: string;
  onToggleTask: (taskId: string, done: boolean) => void;
  onToggleRoutine: (stepId: string, title: string) => void;
  onExtra: (title: string, ambitionId: string | null) => void;
  onFinish: (s: SessionResult) => void; onCancel: () => void;
}) {
  const { tracks, projects, routines, routineDone, today } = props;
  const [stage, setStage] = useState<"setup" | "active" | "summary">("setup");
  const [trackId, setTrackId] = useState<string | null>(
    tracks.length === 1 ? tracks[0]?.id ?? null : tracks.find((t) => t.id === props.initialTrack)?.id ?? null,
  );
  const [minutes, setMinutes] = useState(25);
  const [custom, setCustom] = useState("");
  const [left, setLeft] = useState(0);
  const [flow, setFlow] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [extra, setExtra] = useState("");
  const [extending, setExtending] = useState(false);
  const end = useRef(0);
  const startedAt = useRef(0);

  const track = tracks.find((t) => t.id === trackId);
  const project = projects.find((p) => p.id === trackId);
  const ambitionId = trackId && trackId !== ROUTINE_TRACK ? trackId : null;
  const customMinutes = Math.round(Number(custom));
  const chosen = custom.trim() ? customMinutes : minutes;
  const valid = Number.isFinite(chosen) && chosen >= 1 && chosen <= 240;

  const run = (m: number) => { end.current = Date.now() + m * 60000; setLeft(m * 60); setFlow(false); setExtending(false); setStage("active"); };
  const start = () => { startedAt.current = Date.now(); run(chosen); };

  useEffect(() => {
    if (stage !== "active" || flow) return;
    const i = setInterval(() => {
      const s = Math.max(0, Math.ceil((end.current - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) setStage("summary");
    }, 250);
    return () => clearInterval(i);
  }, [stage, flow]);

  const toggleTask = (id: string, title: string) => {
    const was = items.some((i) => i.key === id);
    setItems(was ? items.filter((i) => i.key !== id) : [...items, { key: id, title, kind: "task" }]);
    props.onToggleTask(id, !was);
  };
  const toggleRoutine = (id: string, title: string) => {
    const was = routineDone.includes(id);
    setItems(was ? items.filter((i) => i.key !== id) : [...items, { key: id, title, kind: "routine" }]);
    props.onToggleRoutine(id, title);
  };
  const addExtra = () => {
    const title = extra.trim();
    if (!title) return;
    setItems([...items, { key: `extra-${items.length}-${Date.now()}`, title, kind: "extra" }]);
    props.onExtra(title, ambitionId);
    setExtra("");
  };

  /* ---------- Step 1: choose project and length ---------- */
  if (stage === "setup") {
    return (
      <section className="animate-fade-up mx-auto max-w-2xl rounded-2xl border bg-card p-6 shadow-soft sm:p-10">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Arbetspass</p>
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
                    <span className="min-w-0">{t.title}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
        {tracks.length === 1 && <h1 className="mt-4 text-2xl sm:text-3xl">{track?.title}</h1>}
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
        <div className="mt-12 flex items-center justify-between gap-4">
          <button className="text-sm text-muted-foreground hover:text-foreground" onClick={props.onCancel}>Avbryt</button>
          <Button size="lg" disabled={!track || !valid} onClick={start}>Starta passet <ArrowRight /></Button>
        </div>
      </section>
    );
  }

  /* ---------- Shared checklist ---------- */
  const open = todaysChoices(project, today).filter((t) => !items.some((i) => i.key === t.id));
  const Box = ({ on }: { on: boolean }) => (
    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${on ? "border-success bg-success text-success-foreground" : "bg-card"}`}>{on && <Check size={13} />}</span>
  );
  const row = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-secondary";
  const checklist = (
    <div className="grid gap-6 text-left">
      {project && (
        <div>
          <p className="px-3 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Dina mikrosteg</p>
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
      {routines.map((r) => (
        <div key={r.id}>
          <p className="px-3 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Rutin · {r.name}</p>
          <ul className="mt-2 grid gap-0.5">
            {r.steps.map((s) => {
              const on = routineDone.includes(s.id);
              return <li key={s.id}><button role="checkbox" aria-checked={on} className={row} onClick={() => toggleRoutine(s.id, s.title)}><Box on={on} /><span className={`min-w-0 ${on ? "text-muted-foreground line-through" : ""}`}>{s.title}</span></button></li>;
            })}
          </ul>
        </div>
      ))}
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
        <p className="text-center text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">{track?.title}</p>
        <p role="timer" aria-label="Återstående tid" className="mt-6 text-center font-serif text-6xl font-light tabular-nums tracking-tight sm:text-7xl">{flow ? "Flow" : fmt(left)}</p>
        <p className="mt-3 text-center text-sm text-muted-foreground">{flow ? "Ingen timer – jobba så länge det känns bra." : "Vi stämmer av när tiden är ute."}</p>
        <div className="mt-10 rounded-2xl border bg-card p-4 shadow-soft sm:p-7">{checklist}</div>
        <div className="mt-8 text-center">
          <Button variant="outline" size="lg" className="h-11 px-6 text-sm" onClick={() => setStage("summary")}>Stäm av nu</Button>
        </div>
      </section>
    );
  }

  /* ---------- Step 3: summary ---------- */
  const elapsed = Math.max(1, Math.round((Date.now() - startedAt.current) / 60000));
  return (
    <section className="animate-fade-up mx-auto max-w-2xl">
      <div role="status" className="rounded-2xl border border-success/40 bg-success-soft p-8 shadow-soft sm:p-10">
        <div className="grid h-12 w-12 place-items-center rounded-full bg-success text-success-foreground animate-ring"><Check size={22} /></div>
        <h1 className="mt-6 text-2xl sm:text-3xl">Bra jobbat, du har åstadkommit det här:</h1>
        {items.length ? (
          <ul className="mt-5 list-disc space-y-2 pl-5 marker:text-success-deep">
            {items.map((i) => <li key={i.key}>{i.title}</li>)}
          </ul>
        ) : (
          <p className="mt-5 text-lg">{showedUpLine(track?.title ?? "")}</p>
        )}
        <p className="mt-6 text-sm text-muted-foreground">{track?.title} · {elapsed} min</p>
      </div>

      <details className="mt-4 rounded-2xl border bg-card p-5 sm:p-6" open={!items.length}>
        <summary className="cursor-pointer text-sm text-muted-foreground">Bocka av eller lägg till något du hann med</summary>
        <div className="mt-4">{checklist}</div>
      </details>

      {extending ? (
        <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
          <button className={pill(false)} onClick={() => run(15)}>+15 min</button>
          <button className={pill(false)} onClick={() => run(25)}>+25 min</button>
          <button className={pill(false)} onClick={() => { setFlow(true); setExtending(false); setStage("active"); }}>Fortsätt i flow utan timer</button>
          <button className="px-3 text-sm text-muted-foreground" onClick={() => setExtending(false)}>Tillbaka</button>
        </div>
      ) : (
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button variant="outline" size="lg" onClick={() => setExtending(true)}>Fortsätt jobba</Button>
          <Button size="lg" className="bg-success text-success-foreground hover:bg-success-deep"
            onClick={() => props.onFinish({ title: track?.title ?? "", minutes: elapsed, items: items.map((i) => i.title), ambitionId: ambitionId ?? undefined })}>
            Avsluta &amp; stäng passet
          </Button>
        </div>
      )}
    </section>
  );
}
