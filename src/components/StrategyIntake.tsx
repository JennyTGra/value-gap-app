import { useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Check, Loader2, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import AreaPicker from "@/components/AreaPicker";
import LinksEditor from "@/components/LinksEditor";
import { draftGuardrailsWithAI, getOpenAIKey, proposeStrategyStepsWithAI } from "@/lib/openaiPlan";
import { cleanLinks, draftGuardrails, draftTrigger, suggestRoutineSteps, uid, WEEKDAYS, type Area, type Routine } from "@/lib/valuegap";

const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre";
const field = "w-full rounded-xl border bg-background px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring";
const pill = (on: boolean) =>
  `rounded-full border px-4 py-2 text-sm transition ${on ? "border-primary bg-accent font-medium" : "bg-card hover:bg-secondary"}`;
const STEPS = ["Syfte & strategisk kontext", "Rytm & åtagande", "Principer & No-Gos", "Finslipning & eget godkännande"];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

type Line = { id: string; text: string; ok: boolean };
const toLines = (texts: string[] | undefined, min: number): Line[] => {
  const out = (texts ?? []).map((text) => ({ id: uid(), text, ok: false }));
  while (out.length < min) out.push({ id: uid(), text: "", ok: false });
  return out;
};
const filled = (l: Line[]) => l.filter((x) => x.text.trim());

/** The four-step intake for a long-term bet. Nothing is saved until the user has approved every line. */
export default function StrategyIntake({ initial, areas, onAddArea, onSave, onCancel }: {
  initial: Routine | null; areas: Area[]; onAddArea: (name: string) => string; onSave: (r: Routine) => void; onCancel: () => void;
}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initial?.name ?? "");
  const [areaId, setAreaId] = useState<string | null>(initial?.areaId ?? null);
  const [purpose, setPurpose] = useState(initial?.purpose ?? "");
  const [links, setLinks] = useState(initial?.links ?? []);
  const [autoOpen, setAutoOpen] = useState(initial?.autoOpenLinks !== false);
  const [milestone, setMilestone] = useState(initial?.milestone ?? "");
  const [days, setDays] = useState<number[]>(initial ? (initial.days.length ? initial.days : ALL_DAYS) : []);
  const [principles, setPrinciples] = useState(() => toLines(initial?.principles, 2));
  const [noGos, setNoGos] = useState(() => toLines(initial?.noGos, 2));
  const [steps, setSteps] = useState<Line[]>(() => (initial?.steps ?? []).map((s) => ({ id: s.id, text: s.title, ok: false })));
  const [trigger, setTrigger] = useState<Line>({ id: "trigger", text: initial?.trigger ?? "", ok: false });
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState("");

  const context = () => `Satsning: ${name.trim()}\nSyfte och strategi: ${purpose.trim()}${milestone ? `\nMilstolpe: ${milestone}` : ""}\nDagar: ${[...days].sort().map((d) => WEEKDAYS[d]).join(", ")}`;
  const guardText = () => `\nRiktlinjer: ${filled(principles).map((l) => l.text.trim()).join("; ")}\nNo-Gos: ${filled(noGos).map((l) => l.text.trim()).join("; ")}`;

  const draft = async () => {
    setNote(""); setLoading(true);
    let d = draftGuardrails(), from = "den inbyggda mallen";
    if (getOpenAIKey()) { try { d = await draftGuardrailsWithAI(context()); from = "AI"; } catch { from = "den inbyggda mallen, eftersom AI:n inte svarade"; } }
    const merge = (own: Line[], texts: string[]) => toLines([...filled(own).map((l) => l.text), ...texts].slice(0, 3), 2);
    setPrinciples(merge(principles, d.principles)); setNoGos(merge(noGos, d.noGos));
    setNote(`Utkast från ${from}. Skriv om dem tills de är dina egna.`);
    setLoading(false);
  };
  const propose = async () => {
    setNote(""); setLoading(true);
    let titles = suggestRoutineSteps(name), trig = "", from = "den inbyggda mallen";
    if (getOpenAIKey()) { try { const r = await proposeStrategyStepsWithAI(context() + guardText()); titles = r.steps; trig = r.trigger; from = "AI"; } catch { from = "den inbyggda mallen, eftersom AI:n inte svarade"; } }
    setSteps(titles.map((text) => ({ id: uid(), text, ok: false })));
    setTrigger({ id: "trigger", text: trig || draftTrigger(titles[0] ?? ""), ok: false });
    setNote(`Förslag från ${from}.`);
    setLoading(false);
  };
  const toFinal = () => {
    setPrinciples(filled(principles)); setNoGos(filled(noGos)); setNote(""); setStep(3);
    if (!steps.length) void propose(); else if (!trigger.text.trim()) setTrigger({ ...trigger, text: draftTrigger(steps[0]?.text ?? "") });
  };

  const all = [...filled(principles), ...filled(noGos), ...filled(steps), ...(trigger.text.trim() ? [trigger] : [])];
  const approved = all.filter((l) => l.ok).length;
  const ready = [
    name.trim().length > 0 && purpose.trim().length >= 3,
    days.length > 0,
    filled(principles).length >= 2 && filled(noGos).length >= 2,
    !loading && filled(steps).length > 0 && trigger.text.trim().length > 0 && approved === all.length,
  ][step];

  const save = () => onSave({
    ...(initial ?? {}), id: initial?.id ?? uid(), name: name.trim(), createdAt: initial?.createdAt ?? new Date().toISOString(),
    days: days.length === 7 ? [] : [...days].sort(),
    steps: filled(steps).map((l) => { const old = initial?.steps.find((s) => s.id === l.id); return { ...(old?.note ? { note: old.note } : {}), id: l.id, title: l.text.trim() }; }),
    areaId: areaId ?? undefined, links: cleanLinks(links), autoOpenLinks: autoOpen, purpose: purpose.trim(), milestone: milestone || undefined,
    principles: filled(principles).map((l) => l.text.trim()), noGos: filled(noGos).map((l) => l.text.trim()), trigger: trigger.text.trim(),
  });

  /** Editable lines; with `approve` each line also carries the user's own check mark. */
  const Lines = (title: string, hint: string, list: Line[], set: (l: Line[]) => void, opts: { approve: boolean; max: number; placeholder: string }) => (
    <fieldset className="mt-9">
      <legend className="text-lg font-medium">{title}</legend>
      <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
      <ul className="mt-4 grid gap-2.5">
        {list.map((l, i) => (
          <li key={l.id} className={`grid items-center gap-2.5 ${opts.approve ? "grid-cols-[auto_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto]"}`}>
            {opts.approve && <Approve line={l} onToggle={() => set(list.map((x) => (x.id === l.id ? { ...x, ok: !x.ok } : x)))} />}
            <input value={l.text} aria-label={`${title} ${i + 1}`} placeholder={opts.placeholder} className={field}
              onChange={(e) => set(list.map((x) => (x.id === l.id ? { ...x, text: e.target.value, ok: false } : x)))} />
            <button type="button" aria-label={`Ta bort ${title} ${i + 1}`} className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground" onClick={() => set(list.filter((x) => x.id !== l.id))}><X size={15} /></button>
          </li>
        ))}
      </ul>
      {list.length < opts.max && <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => set([...list, { id: uid(), text: "", ok: false }])}><Plus /> Lägg till rad</Button>}
    </fieldset>
  );

  return createPortal(
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-background/95 px-4 py-6 sm:py-12">
      <div role="dialog" aria-modal="true" aria-labelledby="strategy-title" className="animate-fade-up mx-auto w-full max-w-2xl rounded-2xl border bg-card p-6 sm:p-10">
        <p className={eyebrow}>Strategisk rutin · Steg {step + 1} av 4</p>
        <h2 id="strategy-title" className="mt-3 text-2xl sm:text-3xl">{STEPS[step]}</h2>

        {step === 0 && (
          <>
            <label htmlFor="strategy-purpose" className="mt-8 block text-lg font-medium">Vad bygger du på sikt, och vad är kärnan i din strategi just nu?</label>
            <p className="mt-1 text-sm text-muted-foreground">Skriv fritt och gärna mycket. Ju mer du berättar, desto vassare och mer realistiska blir förslagen.</p>
            <textarea id="strategy-purpose" autoFocus rows={6} value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="t.ex. Jag bygger Ypper till en app som små team vill betala för. Just nu handlar allt om att få de första tio testarna…" className={field + " mt-3 resize-y text-base leading-relaxed"} />
            <label htmlFor="strategy-name" className="mt-9 block text-lg font-medium">Vad ska rutinen heta?</label>
            <input id="strategy-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="t.ex. Dyka upp för Ypper" className={field + " mt-3 text-base"} />
            <p className="mt-9 text-lg font-medium">Vilket område hör den till?</p>
            <div className="mt-3"><AreaPicker areas={areas} value={areaId} onChange={setAreaId} onCreate={onAddArea} /></div>
            <label htmlFor="strategy-milestone" className="mt-9 block text-lg font-medium">Eventuellt slutdatum eller milstolpe (valfritt)</label>
            <input id="strategy-milestone" type="date" value={milestone} onChange={(e) => setMilestone(e.target.value)} className="mt-3 rounded-xl border bg-background px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
            <p className="mt-9 text-lg font-medium">Arbetsverktyg &amp; länkar (valfritt)</p>
            <p className="mt-1 text-sm text-muted-foreground">Appar och sidor du använder i rutinen, t.ex. en anteckning i Obsidian.</p>
            <div className="mt-3"><LinksEditor links={links} onChange={setLinks} auto={autoOpen} onAuto={setAutoOpen} /></div>
          </>
        )}

        {step === 1 && (
          <>
            <p className="mt-8 text-lg font-medium">Vilka dagar hör den här rutinen hemma?</p>
            <p className="mt-1 text-sm text-muted-foreground">Välj de dagar du själv vill stå för. En dag som inte blir av räknas som vila – ingenting räknas emot dig.</p>
            <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Veckodagar">
              {WEEKDAYS.map((d, i) => {
                const on = days.includes(i);
                return <button key={d} type="button" aria-pressed={on} className={pill(on)} onClick={() => setDays(on ? days.filter((x) => x !== i) : [...days, i])}>{d}</button>;
              })}
            </div>
            <p role="status" className="mt-5 text-sm text-muted-foreground">{days.length === 0 ? "Välj minst en dag." : days.length === 7 ? "Varje dag." : `${days.length} ${days.length === 1 ? "dag" : "dagar"} i veckan.`}</p>
          </>
        )}

        {step === 2 && (
          <>
            {Lines("Riktlinjer", "2–3 principer att luta dig mot, t.ex. \"Fokusera på distribution före nya funktioner\".", principles, setPrinciples, { approve: false, max: 3, placeholder: "En princip i taget" })}
            {Lines("No-Gos", "2–3 saker du medvetet avstår från, t.ex. \"Inget pill med typsnitt förrän texterna är publicerade\".", noGos, setNoGos, { approve: false, max: 3, placeholder: "Något du väljer bort" })}
            <Button type="button" variant="outline" size="sm" className="mt-7" disabled={loading} onClick={draft}>{loading ? <Loader2 className="animate-spin" /> : <Sparkles />} Få utkast med AI</Button>
            <p className="mt-2 text-xs text-muted-foreground">Utkasten är bara en start. Du läser igenom och godkänner varje rad i nästa steg.</p>
          </>
        )}

        {step === 3 && (
          <>
            <p className="mt-6 rounded-xl bg-champagne/50 px-4 py-3 text-sm leading-relaxed">AI har hjälpt till att strukturera – justera orden så att strategin känns 100 % genomförbar och din egen.</p>
            {loading ? (
              <p role="status" className="mt-9 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" /> Tar fram förslag på steg…</p>
            ) : (
              <>
                {Lines("Steg i rutinen", "Konkreta steg för varje pass. De får ta den tid de behöver.", steps, setSteps, { approve: true, max: 6, placeholder: "Ett steg" })}
                <fieldset className="mt-9">
                  <legend className="text-lg font-medium">Om–Så-trigger</legend>
                  <p className="mt-1 text-sm text-muted-foreground">En mening som kopplar rutinen till något som redan händer i din dag.</p>
                  <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5">
                    <span className="mt-2.5"><Approve line={trigger} onToggle={() => setTrigger({ ...trigger, ok: !trigger.ok })} /></span>
                    <textarea rows={2} value={trigger.text} aria-label="Om–Så-trigger" onChange={(e) => setTrigger({ ...trigger, text: e.target.value, ok: false })} className={field + " resize-none leading-relaxed"} />
                  </div>
                </fieldset>
                {Lines("Riktlinjer", "Stämmer de fortfarande?", principles, setPrinciples, { approve: true, max: 3, placeholder: "En princip i taget" })}
                {Lines("No-Gos", "Det du väljer bort.", noGos, setNoGos, { approve: true, max: 3, placeholder: "Något du väljer bort" })}
                <Button type="button" variant="ghost" size="sm" className="mt-6" onClick={propose}><Sparkles /> Föreslå nya steg</Button>
              </>
            )}
          </>
        )}

        {note && <p role="status" className="mt-4 text-xs text-muted-foreground">{note}</p>}
        {step === 3 && !loading && <p role="status" className="mt-8 text-sm text-muted-foreground">{approved} av {all.length} rader godkända. Bocka i varje rad när den känns som din egen.</p>}
        <div className={`${step === 3 && !loading ? "mt-4" : "mt-10"} flex flex-wrap items-center justify-between gap-3 border-t pt-6`}>
          <Button type="button" variant="ghost" onClick={step === 0 ? onCancel : () => { setNote(""); setStep(step - 1); }}>{step === 0 ? "Avbryt" : "Tillbaka"}</Button>
          {step < 3
            ? <Button type="button" disabled={!ready} onClick={step === 2 ? toFinal : () => { setNote(""); setStep(step + 1); }}>Vidare <ArrowRight /></Button>
            : <Button type="button" className="h-auto min-h-10 whitespace-normal py-2" disabled={!ready} onClick={save}><Check /> Godkänn strategi &amp; aktivera rutin</Button>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Approve({ line, onToggle }: { line: Line; onToggle: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={line.ok} aria-label={`Godkänn: ${line.text.trim() || "tom rad"}`} disabled={!line.text.trim()} onClick={onToggle}
      className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border transition disabled:opacity-40 ${line.ok ? "border-success bg-success text-success-foreground" : "bg-card hover:bg-secondary"}`}>
      {line.ok && <Check size={14} />}
    </button>
  );
}
