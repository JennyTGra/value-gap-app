import { useState } from "react";
import { Check, Loader2, Pencil, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getOpenAIKey, suggestRoutineStepsWithAI } from "@/lib/openaiPlan";
import { suggestRoutineSteps, uid, WEEKDAYS, type Routine } from "@/lib/valuegap";

const pill = (on: boolean) =>
  `rounded-full border px-3.5 py-2 text-[13px] transition ${on ? "border-primary bg-accent font-medium" : "bg-card hover:bg-secondary"}`;
const field = "w-full rounded-xl border bg-card px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring";
export const frequencyLabel = (r: Routine) => (r.days.length ? [...r.days].sort().map((d) => WEEKDAYS[d]).join(", ") : "Varje dag");

/** Today's routine steps, shown calmly next to the project's micro-steps. */
export function TodayRoutines({ routines, done, onToggle }: { routines: Routine[]; done: string[]; onToggle: (stepId: string, title: string) => void }) {
  if (!routines.length) return null;
  return (
    <div className="mt-10">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Dagens rutiner</p>
      <div className={`mt-4 grid gap-4 ${routines.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {routines.map((r) => (
          <div key={r.id} className="min-w-0 rounded-2xl border bg-card p-6 shadow-soft sm:p-7">
            <p className="font-serif text-lg tracking-tight">{r.name}</p>
            <ul className={`mt-3 grid gap-x-6 gap-y-0.5 ${routines.length > 1 ? "" : "sm:grid-cols-2"}`}>
              {r.steps.map((s) => {
                const on = done.includes(s.id);
                return (
                  <li key={s.id}>
                    <button role="checkbox" aria-checked={on} onClick={() => onToggle(s.id, s.title)} className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-xl px-2 py-2.5 text-left text-sm leading-snug hover:bg-secondary">
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${on ? "border-success bg-success text-success-foreground" : "bg-card"}`}>{on && <Check size={13} />}</span>
                      <span className={`min-w-0 ${on ? "text-muted-foreground line-through" : ""}`}>{s.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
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
  const ready = name.trim().length > 0 && (!some || days.length > 0);

  return (
    <div className="min-w-0 rounded-2xl border bg-card p-5 shadow-soft sm:p-6">
      <label htmlFor="routine-name" className="text-sm font-medium">Vad vill du göra regelbundet?</label>
      <input id="routine-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="t.ex. Visa upp mig på sociala medier" className={field + " mt-2 bg-background"} />

      <p className="mt-7 text-sm font-medium">Hur ofta?</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button aria-pressed={!some} className={pill(!some)} onClick={() => setSome(false)}>Upprepa varje dag</button>
        <button aria-pressed={some} className={pill(some)} onClick={() => setSome(true)}>Vissa dagar</button>
      </div>
      {some && (
        <div className="mt-3 flex flex-wrap gap-2">
          {WEEKDAYS.map((d, i) => {
            const on = days.includes(i);
            return <button key={d} aria-pressed={on} className={pill(on)} onClick={() => setDays(on ? days.filter((x) => x !== i) : [...days, i])}>{d}</button>;
          })}
        </div>
      )}

      <p className="mt-7 text-sm font-medium">Steg i rutinen</p>
      <p className="mt-1 text-xs text-muted-foreground">Stegen får ta den tid de behöver.</p>
      <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
        {steps.map((s, i) => (
          <li key={s.id} className="flex items-center gap-2">
            <span className="w-4 shrink-0 text-xs tabular-nums text-muted-foreground">{i + 1}</span>
            <input value={s.title} aria-label={`Steg ${i + 1}`} onChange={(e) => setSteps(steps.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))}
              className="min-w-0 flex-1 rounded-xl border bg-background px-3.5 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
            <button aria-label="Ta bort steg" className="shrink-0 text-muted-foreground hover:text-foreground" onClick={() => setSteps(steps.filter((x) => x.id !== s.id))}><X size={14} /></button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center gap-2">
        <Plus size={14} className="w-4 shrink-0 text-muted-foreground" />
        <input value={own} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addOwn()} placeholder="Lägg till eget steg" aria-label="Lägg till eget steg"
          className="min-w-0 flex-1 border-b bg-transparent py-2 text-sm outline-none focus:border-primary" />
        <Button variant="ghost" size="sm" disabled={!own.trim()} onClick={addOwn}>Lägg till</Button>
      </div>
      <Button variant="outline" size="sm" className="mt-4" disabled={!name.trim() || loading} onClick={suggest}>
        {loading ? <Loader2 className="animate-spin" /> : <Sparkles />} Få förslag med AI
      </Button>
      {note && <p role="status" className="mt-2 text-xs text-muted-foreground">{note}</p>}

      <div className="mt-8 flex items-center justify-end gap-4 border-t pt-5">
        <button className="text-sm text-muted-foreground" onClick={onCancel}>Avbryt</button>
        <Button disabled={!ready} onClick={() => onSave({
          id: initial?.id ?? uid(), name: name.trim(), days: some ? days : [], createdAt: initial?.createdAt ?? new Date().toISOString(),
          steps: steps.map((s) => ({ ...s, title: s.title.trim() })).filter((s) => s.title),
        })}>Spara rutin</Button>
      </div>
    </div>
  );
}

export default function RoutinesPanel({ routines, onSave, onRemove }: { routines: Routine[]; onSave: (r: Routine) => void; onRemove: (id: string) => void }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p className="text-sm leading-relaxed text-muted-foreground">Återkommande vanor, till exempel att synas regelbundet. En dag utan rutin är bara en dag – inget räknas emot dig.</p>
      {routines.map((r) => editing === r.id ? (
        <Editor key={r.id} initial={r} onCancel={() => setEditing(null)} onSave={(x) => { onSave(x); setEditing(null); }} />
      ) : (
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
      {editing === "new"
        ? <Editor initial={null} onCancel={() => setEditing(null)} onSave={(x) => { onSave(x); setEditing(null); }} />
        : <Button variant="outline" className="justify-self-start" onClick={() => setEditing("new")}><Plus /> Ny rutin</Button>}
    </div>
  );
}
