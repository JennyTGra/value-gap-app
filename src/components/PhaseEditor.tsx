import { tr } from "@/lib/i18n";
import { useEffect, useRef } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { uid, type Phase } from "@/lib/valuegap";

export const phaseLabel = (ph: Phase) => ph.title.split(" · ")[1] ?? ph.title;

/** Trim what was typed and drop empty steps before a plan is saved. */
export const cleanPhases = (phases: Phase[]): Phase[] =>
  phases.map((ph, i) => ({
    ...ph,
    title: `Phase ${i + 1} · ${phaseLabel(ph).trim() || tr("Unnamed")}`,
    tasks: ph.tasks.map((t) => ({ ...t, title: t.title.trim() })).filter((t) => t.title),
  }));

/** A text field that grows with its text, so a long step is always fully visible while editing. */
export function Grow(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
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
    <ol className="grid gap-5 md:grid-cols-2">
      {phases.map((ph, pi) => (
        <li key={ph.id} className="min-w-0 rounded-xl border bg-card p-7">
          <div className="flex items-center gap-3">
            <span className="shrink-0 text-[11px] font-semibold tabular-nums tracking-[0.18em] text-ochre">{String(pi + 1).padStart(2, "0")}</span>
            <input value={phaseLabel(ph)} aria-label={`${tr("Name of phase")} ${pi + 1}`} placeholder={tr("Phase name")}
              onChange={(e) => patch(ph.id, (x) => ({ ...x, title: `Phase ${pi + 1} · ${e.target.value}` }))}
              className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-[19px] font-medium leading-[1.35] outline-hidden hover:border-border focus:border-border focus:ring-2 focus:ring-ring" />
          </div>
          <ul className="mt-5 grid gap-2.5">
            {ph.tasks.map((t, ti) => (
              <li key={t.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2.5">
                <span className={`mt-3 grid h-4 w-4 place-items-center rounded-full border ${t.done ? "border-success bg-success text-success-foreground" : ""}`}>{t.done && <Check size={10} />}</span>
                <div className="min-w-0">
                  <Grow value={t.title} aria-label={tr("Phase {p}, step {s}", { p: pi + 1, s: ti + 1 })} placeholder={tr("Describe the step")}
                    autoFocus={!t.title}
                    onChange={(e) => patch(ph.id, (x) => ({ ...x, tasks: x.tasks.map((y) => (y.id === t.id ? { ...y, title: e.target.value.replace(/\n/g, " ") } : y)) }))}
                    className="block w-full resize-none overflow-hidden rounded-xl border bg-background px-3.5 py-2.5 text-sm leading-relaxed outline-hidden focus:ring-2 focus:ring-ring" />
                  {t.id === firstId && <p className="mt-1.5 px-1 text-xs text-muted-foreground">{tr("Your first micro-step · < 5 min")}</p>}
                </div>
                <button aria-label={tr("Remove step {s} in phase {p}", { p: pi + 1, s: ti + 1 })} disabled={ph.tasks.length < 2}
                  onClick={() => patch(ph.id, (x) => ({ ...x, tasks: x.tasks.filter((y) => y.id !== t.id) }))}
                  className="mt-1.5 grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent">
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
          <button onClick={() => patch(ph.id, (x) => ({ ...x, tasks: [...x.tasks, { id: uid(), title: "", minutes: 5 }] }))}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] text-muted-foreground transition hover:bg-secondary hover:text-foreground">
            <Plus size={14} /> {tr("Add step")}
          </button>
        </li>
      ))}
    </ol>
  );
}
