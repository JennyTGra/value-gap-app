import { tr } from "@/lib/i18n";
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
    setText(""); setMsg(tr("The thought is saved."));
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(feedbackMarkdown(notes)); setMsg(tr("Copied to clipboard!")); }
    catch { setMsg(tr("Couldn't copy automatically in this browser.")); }
  };

  return (
    <>
      <button aria-label={tr("Leave feedback")} title={tr("Leave feedback / a note")} onClick={() => setOpen(true)}
        className="fixed bottom-4 left-14 z-40 rounded-full p-2 text-muted-foreground/50 transition hover:bg-secondary hover:text-foreground">
        <MessageCircle size={16} />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/15 p-4" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label={tr("Thoughts & feedback while testing")} className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border bg-card p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg">{tr("Thoughts & feedback while testing")}</h2>
              <button aria-label={tr("Close")} onClick={() => setOpen(false)} className="text-muted-foreground"><X size={18} /></button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{tr("You are in:")} {view}{tr(". Your thoughts are saved only in this browser.")}</p>
            <textarea aria-label={tr("Your thought")} value={text} onChange={(e) => setText(e.target.value)} rows={4} autoFocus
              placeholder={tr("What works well? What chafes or feels unfamiliar right now?")}
              className="mt-4 w-full resize-none rounded-xl border bg-background px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-xs text-muted-foreground">{msg}</p>
              <Button size="sm" disabled={!text.trim()} onClick={save}>{tr("Save thought")}</Button>
            </div>
            {notes.length > 0 && (
              <>
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre">{tr("Saved thoughts (")}{notes.length})</p>
                  <Button variant="outline" size="sm" onClick={copy}>{tr("Copy all thoughts for the chat")}</Button>
                </div>
                <ul className="mt-3 min-h-0 space-y-2 overflow-y-auto pr-1">
                  {notes.map((n) => (
                    <li key={n.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-xl border bg-background px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">{feedbackWhen(n.at)} · {n.view}</p>
                        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{n.text}</p>
                      </div>
                      <button aria-label={tr("Remove the thought")} onClick={() => update(removeFeedback(notes, n.id))} className="shrink-0 self-start text-muted-foreground hover:text-foreground"><X size={15} /></button>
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
