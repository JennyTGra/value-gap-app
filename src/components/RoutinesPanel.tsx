import { useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, Pencil, Play, Plus, Sparkles, StickyNote, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getOpenAIKey, suggestRoutineStepsWithAI } from "@/lib/openaiPlan";
import { suggestRoutineSteps, uid, WEEKDAYS, type Routine } from "@/lib/valuegap";

const pill = (on: boolean) =>
  `rounded-full border px-4 py-2 text-sm transition ${on ? "border-primary bg-accent font-medium" : "bg-card hover:bg-secondary"}`;
const field = "w-full rounded-xl border bg-background px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring";
const eyebrow = "text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground";
export const frequencyLabel = (r: Routine) => (r.days.length ? [...r.days].sort().map((d) => WEEKDAYS[d]).join(", ") : "Varje dag");

/** A small fold-out note on one routine step, for picking up where you left off. */
export function StepNote({ note, label, onSave }: { note: string; label: string; onSave: (note: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(note);
  if (open) {
    return (
      <div className="mt-2">
        <textarea autoFocus rows={2} value={text} onChange={(e) => setText(e.target.value)} aria-label={`Anteckning för ${label}`}
          placeholder="Var är du i steget? Vad gör du först nästa gång?"
          className="block w-full resize-none rounded-xl border bg-background px-3.5 py-2.5 text-sm leading-relaxed outline-hidden focus:ring-2 focus:ring-ring" />
        <div className="mt-2 flex gap-1">
          <Button size="sm" onClick={() => { onSave(text); setOpen(false); }}>Spara anteckning</Button>
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Avbryt</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="mt-1">
      {note && <p className="mb-1 whitespace-pre-wrap rounded-lg bg-champagne/40 px-3 py-2 text-[13px] leading-relaxed">{note}</p>}
      <button aria-label={`${note ? "Ändra anteckning" : "Lägg till anteckning"} för ${label}`} onClick={() => { setText(note); setOpen(true); }}
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
        <StickyNote size={12} /> {note ? "Ändra anteckning" : "Lägg till anteckning"}
      </button>
    </div>
  );
}

/** Today's routines as small ambitions: progress, numbered steps, notes and one clear way to begin. */
export function TodayRoutines({ routines, done, onToggle, onStart, onNote }: {
  routines: Routine[]; done: string[]; onToggle: (stepId: string, title: string) => void;
  onStart?: ((routineId: string) => void) | undefined; onNote: (routineId: string, stepId: string, note: string) => void;
}) {
  if (!routines.length) return null;
  return (
    <div className="mt-14">
      <p className={eyebrow}>Dagens rutiner</p>
      <div className={`mt-4 grid items-start gap-4 ${routines.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {routines.map((r) => {
          const count = r.steps.filter((s) => done.includes(s.id)).length;
          const next = r.steps.find((s) => !done.includes(s.id));
          return (
            <article key={r.id} aria-label={r.name} className="min-w-0 rounded-2xl border bg-card p-6 shadow-soft sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Rutin · {frequencyLabel(r)}</p>
                  <h2 className="mt-1.5 font-serif text-xl leading-snug tracking-tight">{r.name}</h2>
                </div>
                <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs tabular-nums text-muted-foreground">{count} av {r.steps.length} steg</span>
              </div>
              <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-success transition-[width] duration-500" style={{ width: `${(count / r.steps.length) * 100}%` }} />
              </div>
              <ol className="mt-5 grid gap-3">
                {r.steps.map((s, i) => {
                  const on = done.includes(s.id);
                  return (
                    <li key={s.id} className={`rounded-xl border px-4 py-3 ${s.id === next?.id ? "border-sand-deep/30 bg-champagne/30" : "bg-background"}`}>
                      <button role="checkbox" aria-checked={on} onClick={() => onToggle(s.id, s.title)} className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-start gap-3 text-left text-sm leading-snug">
                        <span className={`grid h-5 w-5 place-items-center rounded-md border ${on ? "border-success bg-success text-success-foreground" : "bg-card"}`}>{on && <Check size={13} />}</span>
                        <span className={on ? "text-muted-foreground line-through" : ""}><span className="mr-1.5 text-xs tabular-nums text-muted-foreground">{i + 1}.</span>{s.title}</span>
                      </button>
                      <div className="pl-8"><StepNote note={s.note ?? ""} label={s.title} onSave={(n) => onNote(r.id, s.id, n)} /></div>
                    </li>
                  );
                })}
              </ol>
              {!next
                ? <p className="mt-5 text-sm text-muted-foreground">Klar för idag. Fint gjort.</p>
                : onStart && <Button className="mt-6 w-full" onClick={() => onStart(r.id)}><Play /> {count ? "Fortsätt rutin" : "Påbörja rutin"}</Button>}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function Editor({ initial, onSave, onCancel }: { initial: Routine | null; onSave: (r: Routine) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [some, setSome] = useState((initial?.days.length ?? 0) > 0);
  const [days, setDays] = useState<number[]>(initial?.days ?? []);
  const [steps, setSteps] = useState(initial?.steps ?? []);
  const [own, setOwn] = useState("");
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState("");
  const [hint, setHint] = useState("");
  const add = (titles: string[]) => setSteps((s) => [...s, ...titles.map((title) => ({ id: uid(), title }))]);
  const addOwn = () => { if (own.trim()) { add([own.trim()]); setOwn(""); } };
  const suggest = async () => {
    setNote("");
    if (!getOpenAIKey()) { add(suggestRoutineSteps(name)); setNote("Förslag från den inbyggda mallen. Ändra dem fritt."); return; }
    setLoading(true);
    try { add(await suggestRoutineStepsWithAI(name)); setNote("Förslag från AI. Ändra dem fritt."); }
    catch { add(suggestRoutineSteps(name)); setNote("AI:n svarade inte, så förslagen kommer från den inbyggda mallen."); }
    setLoading(false);
  };
  // Nothing is checked while typing: an empty name is fine until the routine is saved.
  const save = () => {
    if (!name.trim()) { setHint("Ge rutinen ett namn, så sparar vi den."); return; }
    if (some && !days.length) { setHint("Välj minst en dag, eller välj Upprepa varje dag."); return; }
    onSave({
      id: initial?.id ?? uid(), name: name.trim(), days: some ? days : [], createdAt: initial?.createdAt ?? new Date().toISOString(),
      steps: [...steps, ...(own.trim() ? [{ id: uid(), title: own }] : [])].map((s) => ({ ...s, title: s.title.trim() })).filter((s) => s.title),
    });
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-background/95 px-4 py-6 sm:py-12">
      <div role="dialog" aria-modal="true" aria-labelledby="routine-title" className="animate-fade-up mx-auto w-full max-w-2xl rounded-2xl border bg-card p-6 shadow-soft sm:p-10">
        <p className={eyebrow}>Rutiner &amp; Närvaro</p>
        <h2 id="routine-title" className="mt-3 text-2xl sm:text-3xl">{initial ? "Redigera rutin" : "Ny rutin"}</h2>

        <label htmlFor="routine-name" className="mt-8 block text-lg font-medium">Vad vill du göra regelbundet?</label>
        <input id="routine-name" autoFocus value={name} onChange={(e) => { setName(e.target.value); setHint(""); }} placeholder="t.ex. Visa upp mig på sociala medier" className={field + " mt-3 text-base"} />

        <p className="mt-9 text-lg font-medium">Hur ofta?</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button aria-pressed={!some} className={pill(!some)} onClick={() => { setSome(false); setHint(""); }}>Upprepa varje dag</button>
          <button aria-pressed={some} className={pill(some)} onClick={() => setSome(true)}>Vissa dagar</button>
        </div>
        {some && (
          <div className="mt-3 flex flex-wrap gap-2">
            {WEEKDAYS.map((d, i) => {
              const on = days.includes(i);
              return <button key={d} aria-pressed={on} className={pill(on)} onClick={() => { setDays(on ? days.filter((x) => x !== i) : [...days, i]); setHint(""); }}>{d}</button>;
            })}
          </div>
        )}

        <p className="mt-9 text-lg font-medium">Steg i rutinen</p>
        <p className="mt-1 text-sm text-muted-foreground">Stegen får ta den tid de behöver.</p>
        <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-2.5">
          {steps.map((s, i) => (
            <li key={s.id} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-2.5">
              <span className="text-xs tabular-nums text-muted-foreground">{i + 1}</span>
              <input value={s.title} aria-label={`Steg ${i + 1}`} onChange={(e) => setSteps(steps.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))} className={field} />
              <button aria-label={`Ta bort steg ${i + 1}`} className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground" onClick={() => setSteps(steps.filter((x) => x.id !== s.id))}><X size={15} /></button>
            </li>
          ))}
        </ul>
        <div className="mt-3 grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-2.5">
          <Plus size={14} className="text-muted-foreground" />
          <input value={own} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addOwn()} placeholder="Lägg till eget steg" aria-label="Lägg till eget steg" className={field} />
          <Button variant="ghost" size="sm" disabled={!own.trim()} onClick={addOwn}>Lägg till</Button>
        </div>
        <Button variant="outline" size="sm" className="mt-5" disabled={!name.trim() || loading} onClick={suggest}>
          {loading ? <Loader2 className="animate-spin" /> : <Sparkles />} Få förslag med AI
        </Button>
        {note && <p role="status" className="mt-2 text-xs text-muted-foreground">{note}</p>}

        {hint && <p role="status" className="mt-8 rounded-xl bg-champagne/50 px-4 py-3 text-sm">{hint}</p>}
        <div className={`${hint ? "mt-4" : "mt-10"} flex items-center justify-end gap-2 border-t pt-6`}>
          <Button variant="ghost" onClick={onCancel}>Avbryt</Button>
          <Button onClick={save}>Spara rutin</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function RoutinesPanel({ routines, onSave, onRemove }: { routines: Routine[]; onSave: (r: Routine) => void; onRemove: (id: string) => void }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const initial = routines.find((r) => r.id === editing) ?? null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p className="text-sm leading-relaxed text-muted-foreground">Återkommande vanor, till exempel att synas regelbundet. En dag utan rutin är bara en dag – inget räknas emot dig.</p>
      {routines.map((r) => (
        <div key={r.id} className="min-w-0 rounded-2xl border bg-card p-5 text-sm sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <span className="min-w-0 font-serif text-base font-medium tracking-tight">{r.name}</span>
            <span className="flex shrink-0 items-center gap-3 text-muted-foreground">
              <button aria-label={`Redigera ${r.name}`} className="hover:text-foreground" onClick={() => setEditing(r.id)}><Pencil size={13} /></button>
              <button aria-label={`Ta bort ${r.name}`} className="hover:text-foreground" onClick={() => onRemove(r.id)}><X size={14} /></button>
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{frequencyLabel(r)} · {r.steps.length} steg</p>
          {r.steps.length > 0 && <ol className="mt-4 list-decimal space-y-1.5 pl-5 leading-relaxed text-muted-foreground">{r.steps.map((s) => <li key={s.id}>{s.title}</li>)}</ol>}
        </div>
      ))}
      <Button variant="outline" className="justify-self-start" onClick={() => setEditing("new")}><Plus /> Ny rutin</Button>
      {editing && <Editor key={editing} initial={initial} onCancel={() => setEditing(null)} onSave={(x) => { onSave(x); setEditing(null); }} />}
    </div>
  );
}
