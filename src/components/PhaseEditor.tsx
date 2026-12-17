import { useEffect, useRef } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { uid, type Phase } from "@/lib/valuegap";

export const phaseLabel = (ph: Phase) => ph.title.split(" · ")[1] ?? ph.title;

/** Trim what was typed and drop empty steps before a plan is saved. */
export const cleanPhases = (phases: Phase[]): Phase[] =>
  phases.map((ph, i) => ({
    ...ph,
    title: `Fas ${i + 1} · ${phaseLabel(ph).trim() || "Utan namn"}`,
    tasks: ph.tasks.map((t) => ({ ...t, title: t.title.trim() })).filter((t) => t.title),
  }));

/** A text field that grows with its text, so a long step is always fully visible while editing. */
function Grow(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    if (el.scrollHeight) el.style.height = `${el.scrollHeight + 2}px`;
  }, [props.value]);
  return <textarea ref={ref} rows={1} {...props} />;
}

export default function PhaseEditor({ phases, onChange, firstId }: { phases: Phase[]; onChange: (p: Phase[]) => void; firstId?: string | undefined }) {
  const patch = (id: string, fn: (ph: Phase) => Phase) => onChange(phases.map((ph) => (ph.id === id ? fn(ph) : ph)));
  return (
    <ol className="grid gap-4 md:grid-cols-2">
      {phases.map((ph, pi) => (
        <li key={ph.id} className="min-w-0 rounded-2xl border bg-card p-6 shadow-soft sm:p-7">
          <div className="flex items-center gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-champagne text-xs font-medium text-accent-foreground">{pi + 1}</span>
            <input value={phaseLabel(ph)} aria-label={`Namn på fas ${pi + 1}`} placeholder="Namn på fasen"
              onChange={(e) => patch(ph.id, (x) => ({ ...x, title: `Fas ${pi + 1} · ${e.target.value}` }))}
              className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 font-serif text-xl tracking-tight outline-hidden hover:border-border focus:border-border focus:ring-2 focus:ring-ring" />
          </div>
          <ul className="mt-5 grid gap-2.5">
            {ph.tasks.map((t, ti) => (
              <li key={t.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2.5">
                <span className={`mt-3 grid h-4 w-4 place-items-center rounded-full border ${t.done ? "border-success bg-success text-success-foreground" : ""}`}>{t.done && <Check size={10} />}</span>
                <div className="min-w-0">
                  <Grow value={t.title} aria-label={`Fas ${pi + 1}, steg ${ti + 1}`} placeholder="Beskriv steget"
                    autoFocus={!t.title}
                    onChange={(e) => patch(ph.id, (x) => ({ ...x, tasks: x.tasks.map((y) => (y.id === t.id ? { ...y, title: e.target.value.replace(/\n/g, " ") } : y)) }))}
                    className="block w-full resize-none overflow-hidden rounded-xl border bg-background px-3.5 py-2.5 text-sm leading-relaxed outline-hidden focus:ring-2 focus:ring-ring" />
                  {t.id === firstId && <p className="mt-1.5 px-1 text-xs text-muted-foreground">Ditt första mikrosteg · &lt; 5 min</p>}
                </div>
                <button aria-label={`Ta bort steg ${ti + 1} i fas ${pi + 1}`} disabled={ph.tasks.length < 2}
                  onClick={() => patch(ph.id, (x) => ({ ...x, tasks: x.tasks.filter((y) => y.id !== t.id) }))}
                  className="mt-1.5 grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent">
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
          <button onClick={() => patch(ph.id, (x) => ({ ...x, tasks: [...x.tasks, { id: uid(), title: "", minutes: 5 }] }))}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] text-muted-foreground transition hover:bg-secondary hover:text-foreground">
            <Plus size={14} /> Lägg till steg
          </button>
        </li>
      ))}
    </ol>
  );
}
