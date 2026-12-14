import { useEffect, useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addFeedback, feedbackMarkdown, feedbackWhen, loadFeedback, removeFeedback, saveFeedback, type FeedbackNote } from "@/lib/feedback";

export default function FeedbackNotes({ view }: { view: string }) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<FeedbackNote[]>([]);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { if (open) { setNotes(loadFeedback()); setMsg(""); } }, [open]);

  const update = (next: FeedbackNote[]) => { setNotes(next); saveFeedback(next); };
  const save = () => {
    if (!text.trim()) return;
    update(addFeedback(notes, text, view, new Date().toISOString(), crypto.randomUUID()));
    setText(""); setMsg("Tanken är sparad.");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(feedbackMarkdown(notes)); setMsg("Kopierat till urklipp!"); }
    catch { setMsg("Det gick inte att kopiera automatiskt i den här webbläsaren."); }
  };

  return (
    <>
      <button aria-label="Lämna feedback" title="Lämna feedback / anteckning" onClick={() => setOpen(true)}
        className="fixed bottom-4 left-14 z-40 rounded-full p-2 text-muted-foreground/50 transition hover:bg-secondary hover:text-foreground">
        <MessageCircle size={16} />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/15 p-4 backdrop-blur-[2px]" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label="Tankar & feedback under testning" className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border bg-card p-6 shadow-soft" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg">Tankar &amp; feedback under testning</h2>
              <button aria-label="Stäng" onClick={() => setOpen(false)} className="text-muted-foreground"><X size={18} /></button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Du är i: {view}. Tankarna sparas bara i den här webbläsaren.</p>
            <textarea aria-label="Din tanke" value={text} onChange={(e) => setText(e.target.value)} rows={4} autoFocus
              placeholder="Vad fungerar bra? Vad skaver eller känns ovant just nu?"
              className="mt-4 w-full resize-none rounded-xl border bg-background px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-xs text-muted-foreground">{msg}</p>
              <Button size="sm" disabled={!text.trim()} onClick={save}>Spara tanke</Button>
            </div>
            {notes.length > 0 && (
              <>
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                  <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Sparade tankar ({notes.length})</p>
                  <Button variant="outline" size="sm" onClick={copy}>Kopiera alla tankar för chatten</Button>
                </div>
                <ul className="mt-3 min-h-0 space-y-2 overflow-y-auto pr-1">
                  {notes.map((n) => (
                    <li key={n.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-xl border bg-background px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">{feedbackWhen(n.at)} · {n.view}</p>
                        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{n.text}</p>
                      </div>
                      <button aria-label="Ta bort tanken" onClick={() => update(removeFeedback(notes, n.id))} className="shrink-0 self-start text-muted-foreground hover:text-foreground"><X size={15} /></button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
