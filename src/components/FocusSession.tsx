import { useEffect, useRef, useState } from "react";
import { Check, Pause, PencilLine, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Task } from "@/lib/valuegap";

export default function FocusSession({ task, projectTitle, scratch, setScratch, onSave, onComplete, onBack, onPark }: {
  task: Task; projectTitle: string; scratch: string; setScratch: (s: string) => void;
  onSave: () => void; onComplete: () => void; onBack: () => void; onPark: (note: string) => void;
}) {
  const [length, setLength] = useState(5);
  const [left, setLeft] = useState(300);
  const end = useRef(Date.now() + 300000);
  const [parking, setParking] = useState(false);
  const [note, setNote] = useState(task.resumeNote ?? "");
  const [saved, setSaved] = useState(false);
  const restart = (minutes: number) => { setLength(minutes); end.current = Date.now() + minutes * 60000; setLeft(minutes * 60); };
  useEffect(() => {
    const i = setInterval(() => setLeft(Math.max(0, Math.ceil((end.current - Date.now()) / 1000))), 250);
    return () => clearInterval(i);
  }, []);
  useEffect(() => {
    if (left !== 0) return;
    // A small audible cue; browsers may suppress audio until user interaction.
    try {
      const audio = new AudioContext();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.connect(gain); gain.connect(audio.destination); gain.gain.value = 0.08;
      oscillator.frequency.value = 660; oscillator.start(); oscillator.stop(audio.currentTime + 0.3);
      oscillator.onended = () => { void audio.close(); };
    } catch { /* The visible timer choices remain available without sound. */ }
  }, [left === 0]);
  useEffect(() => { if (!saved) return; const t = setTimeout(() => setSaved(false), 2200); return () => clearTimeout(t); }, [saved]);
  return (
    <section className="animate-fade-up mx-auto max-w-2xl">
      <p className="text-center text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">{projectTitle}</p>
      <h1 className="mt-5 text-center text-3xl sm:text-4xl">{task.title}</h1>
      <div className="mt-10 flex flex-col items-center gap-5">
        <div className="flex flex-col items-center gap-5">
          <span role="timer" aria-label="Återstående tid" className="text-center font-serif text-6xl font-light tabular-nums tracking-tight">{String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}</span>
          </div>
        <div className="flex flex-wrap items-center justify-center gap-1" aria-label="Passlängd">
          {[5, 15, 25, 45].map((m) => <Button key={m} variant={length === m ? "secondary" : "ghost"} size="sm" aria-pressed={length === m} onClick={() => restart(m)}>{m} min</Button>)}
          <span className="mx-2 hidden h-5 w-px bg-border sm:block" />
          <Button variant="outline" size="sm" onClick={() => setParking(true)}><Pause /> Parkera</Button>
        </div>
      </div>
      {left === 0 && <div role="status" className="mt-10 rounded-2xl border bg-success-soft px-6 py-7 text-center">
        <p className="mb-4 font-medium">Fokuspasset är slut. Vad känns rätt nu?</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button onClick={() => restart(length)}>Jag är i flow – fortsätt fokuspass</Button>
          <Button variant="outline" onClick={onComplete}>Klar med steget</Button>
        </div>
      </div>}
      <div className="mt-12 overflow-hidden rounded-2xl border bg-card shadow-soft">
        <div className="flex items-center justify-between gap-2 border-b py-2 pl-6 pr-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-2"><PencilLine size={13} /> Tankeskiss</span>
          <div className="flex items-center gap-2">{saved && <span role="status">Sparad i arkivet</span>}<Button variant="ghost" size="sm" disabled={!scratch.trim()} onClick={() => { onSave(); setSaved(true); }}><Save /> Spara</Button></div>
        </div>
        <textarea aria-label="Tankeskiss" value={scratch} onChange={(e) => setScratch(e.target.value)} rows={6} placeholder="Fånga en tanke…" className="block w-full resize-none bg-transparent px-6 py-5 text-sm leading-relaxed outline-hidden" />
      </div>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Button variant="outline" size="lg" className="h-11 px-6 text-sm" onClick={onBack}>Tillbaka</Button>
        {left > 0 && <Button size="lg" className="h-11 px-6 text-sm" onClick={onComplete}><Check /> Slutför steget</Button>}
      </div>
      {parking && <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/20 p-5 backdrop-blur-sm">
        <div role="dialog" aria-modal="true" aria-labelledby="park-title" className="w-full max-w-md rounded-2xl border bg-card p-7 shadow-soft sm:p-8">
          <h2 id="park-title" className="text-2xl">Var var du?</h2>
          <label htmlFor="park-note" className="mt-3 block text-sm text-muted-foreground">En snabb anteckning till nästa gång</label>
          <textarea id="park-note" autoFocus value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="mt-3 w-full rounded-xl border bg-background p-4 text-sm leading-relaxed outline-hidden focus:ring-2 focus:ring-ring" />
          <div className="mt-6 flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={() => setParking(false)}>Avbryt</Button><Button onClick={() => onPark(note)}>Spara som påbörjat</Button></div>
        </div>
      </div>}
    </section>
  );
}