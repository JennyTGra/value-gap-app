import { tr } from "@/lib/i18n";
import { GREETINGS } from "@/lib/valuegap";

const pill = (on: boolean) =>
  `rounded-full border px-4 py-2 text-left text-sm transition ${on ? "border-primary bg-accent font-medium" : "bg-card hover:bg-secondary"}`;

/** Choose how today's view greets you: one of a few suggestions, or your own words. */
export default function GreetingPicker({ value, onChange }: { value: string; onChange: (greeting: string) => void }) {
  const own = value !== "" && !GREETINGS.includes(value);
  return (
    <div role="group" aria-label={tr("How do you want Ypper to greet you?")}>
      <div className="flex flex-wrap gap-2">
        {GREETINGS.map((g) => <button key={g} type="button" aria-pressed={value === g} className={pill(value === g)} onClick={() => onChange(g)}>{tr(g)}</button>)}
      </div>
      <input value={own ? value : ""} onChange={(e) => onChange(e.target.value)} maxLength={80}
        placeholder={tr("Or write your own greeting")} aria-label={tr("Your own greeting")}
        className={`mt-3 w-full rounded-xl border bg-background px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring ${own ? "border-primary" : ""}`} />
    </div>
  );
}
