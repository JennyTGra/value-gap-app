import { getLang, tr } from "@/lib/i18n";
import { type Phase, uid } from "@/lib/valuegap";

export const OPENAI_KEY_STORAGE = "user_openai_api_key";

export const getOpenAIKey = () => (typeof window === "undefined" ? "" : localStorage.getItem(OPENAI_KEY_STORAGE) ?? "");
export const setOpenAIKey = (k: string) => localStorage.setItem(OPENAI_KEY_STORAGE, k.trim());
export const clearOpenAIKey = () => localStorage.removeItem(OPENAI_KEY_STORAGE);

export const SYSTEM_PROMPT = `You are a cognitively unloading operating system. Your task is to take the user's raw brain dump and structure it into a realistic, shame-free 4-phase plan. Rules: 1. Create exactly 4 chronological phases. 2. Each phase MUST contain more than 2 and fewer than 8 steps (that is, 3–7 steps per phase). 3. The very first step in phase 1 MUST be a super easy micro-step under 5 minutes that lowers the threshold when opening the computer (e.g. 'Create an empty document and name it', 'Write down a single heading'). Other steps may take longer but must be concrete and delimited. 4. Write direct, concrete and clear actions. 5. The tone is calm, factual and neutral – no cheerleading and no demands for perfection. 6. Adapt the steps to the user's area of life when it is given: 'work' = professional boundaries, low cognitive risk, quick drafts; 'own business' = high leverage, deliver value, avoid administrative fiddling; 'side project' = micro-progress, preserving energy, momentum before perfection; 'studies' = overcoming writing panic, avoiding research rabbit holes, starting with one-sentence drafts; 'community' = coordination and low-stress execution; 'other' = adapt terminology and steps to the user's own description. 7. Where it fits, phrase the first micro-step as an implementation intention ('If you open [tool], then [do a tiny action]'). 8. When the user's message contains a time history line, it is the user's own measured pace from earlier projects: set the minutes of every step after the first micro-step to match that pace instead of an optimistic guess. It never means more steps, and the first micro-step stays under 5 minutes. 9. Reply ONLY with valid JSON.
Format: {"title": string, "phases": [{"title": string, "steps": [{"title": string, "minutes": number}]}]}`;

export class PlanError extends Error {
  constructor(public kind: "missing_key" | "invalid_key" | "network" | "bad_response", msg: string) { super(msg); }
}

/** Parses the model's JSON into exactly 4 phases. Throws PlanError on bad shape. */
export function parsePlanJson(raw: string): { title?: string | undefined; phases: Phase[] } {
  let j: unknown;
  try { j = JSON.parse(raw); } catch { throw new PlanError("bad_response", tr("The response was not valid JSON.")); }
  const o = j as { title?: unknown; phases?: unknown };
  if (!Array.isArray(o.phases) || o.phases.length < 4) throw new PlanError("bad_response", tr("The response was missing four phases."));
  const phases: Phase[] = o.phases.slice(0, 4).map((p: any, i: number) => {
    const steps = Array.isArray(p?.steps) ? p.steps : Array.isArray(p?.tasks) ? p.tasks : [];
    const tasks = steps
      .map((s: any) => (typeof s === "string" ? { title: s, minutes: 5 } : s))
      .filter((s: any) => s && typeof s.title === "string" && s.title.trim())
      .slice(0, 7)
      .map((s: any) => ({ id: uid(), title: String(s.title).trim(), minutes: Number(s.minutes) > 0 ? Math.round(Number(s.minutes)) : 5 }));
    return { id: uid(), title: `Phase ${i + 1} · ${String(p?.title ?? "").replace(/^(?:Fas|Phase)\s*\d+\s*[:·-]?\s*/i, "") || tr("Phase")}`, tasks };
  });
  if (phases.some((p) => p.tasks.length === 0)) throw new PlanError("bad_response", tr("A phase was missing steps."));
  const first = phases[0]!.tasks[0]!;
  first.minutes = Math.min(first.minutes, 5);
  return { title: typeof o.title === "string" ? o.title : undefined, phases };
}

export async function chat(system: string, userText: string): Promise<string> {
  const key = getOpenAIKey();
  if (!key) throw new PlanError("missing_key", tr("No API key is saved."));
  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "gpt-4o-mini", temperature: 0.4, response_format: { type: "json_object" },
        messages: [{ role: "system", content: `${system}\n${getLang() === "sv" ? "Write every text value in calm, plain Swedish." : "Write every text value in calm, plain English."}` }, { role: "user", content: userText }],
      }),
    });
  } catch { throw new PlanError("network", tr("Couldn't reach OpenAI. Check your internet connection.")); }
  if (res.status === 401) throw new PlanError("invalid_key", tr("The API key is invalid."));
  if (!res.ok) throw new PlanError("network", tr("OpenAI responded with an error ({status}).", { status: res.status }));
  const body = await res.json();
  return body?.choices?.[0]?.message?.content ?? "";
}

export async function generatePlanWithOpenAI(userText: string): Promise<{ title?: string | undefined; phases: Phase[] }> {
  return parsePlanJson(await chat(SYSTEM_PROMPT, userText));
}

export const ROUTINE_PROMPT = `You help a person show up regularly without becoming overwhelmed. The user gives the name of a recurring routine. Suggest 3–4 realistic steps that together make up the routine. The steps may take the time they need; give a reasonable estimate in minutes for each step. Each step is a direct, concrete action, written calmly and factually without cheerleading. Reply ONLY with valid JSON in the format {"steps": [{"title": string, "minutes": number}]}`;

/** Parses routine suggestions into at most 4 editable step titles. Throws PlanError on bad shape. */
export function parseRoutineSteps(raw: string): string[] {
  let j: unknown;
  try { j = JSON.parse(raw); } catch { throw new PlanError("bad_response", tr("The response was not valid JSON.")); }
  const steps = (j as { steps?: unknown }).steps;
  if (!Array.isArray(steps)) throw new PlanError("bad_response", tr("The response was missing steps."));
  const out = steps
    .map((s: any) => (typeof s === "string" ? { title: s } : s))
    .filter((s: any) => s && typeof s.title === "string" && s.title.trim())
    .slice(0, 4)
    .map((s: any) => {
      const title = String(s.title).trim().replace(/^\d+[.)]\s*/, "");
      const min = Math.max(1, Math.round(Number(s.minutes) || 0));
      return /\(\s*\d+\s*min\s*\)\s*$/i.test(title) || !Number(s.minutes) ? title : `${title} (${min} min)`;
    });
  if (!out.length) throw new PlanError("bad_response", tr("The response was missing steps."));
  return out;
}

export async function suggestRoutineStepsWithAI(name: string): Promise<string[]> {
  return parseRoutineSteps(await chat(ROUTINE_PROMPT, `Routine: ${name}`));
}

/* ---------------- Strategic routine intake ---------------- */
export const GUARDRAILS_PROMPT = `You help a person formulate a sustainable strategy for a long-term effort or recurring routine. Based on the person's own description, suggest 2–3 principles (to lean on) and 2–3 clear No-Gos (things the person deliberately refrains from). Each line is a short, concrete sentence, written calmly and factually without cheerleading. The suggestions are drafts that the person will rewrite. Reply ONLY with valid JSON in the format {"principles": string[], "noGos": string[]}`;

export const STRATEGY_STEPS_PROMPT = `You help a person show up regularly for a long-term effort. Based on the person's description, principles and No-Gos, suggest 3–4 concrete steps that together make up a recurring work session, and one recurring "If–Then" trigger (one sentence in the form "If [situation], then [small first action]"). The steps may take the time they need and must never break the person's No-Gos. Write calmly and factually without cheerleading. Reply ONLY with valid JSON in the format {"steps": [{"title": string}], "trigger": string}`;

const lines = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim()).slice(0, 3) : []);

/** Parses drafted principles and No-Gos, at most three of each. Throws PlanError on bad shape. */
export function parseGuardrails(raw: string): { principles: string[]; noGos: string[] } {
  let j: unknown;
  try { j = JSON.parse(raw); } catch { throw new PlanError("bad_response", tr("The response was not valid JSON.")); }
  const o = j as { principles?: unknown; noGos?: unknown };
  const out = { principles: lines(o.principles), noGos: lines(o.noGos) };
  if (!out.principles.length && !out.noGos.length) throw new PlanError("bad_response", tr("The response was missing principles."));
  return out;
}

/** Parses proposed routine steps (without minute suffixes) and the If–Then trigger. */
export function parseStrategySteps(raw: string): { steps: string[]; trigger: string } {
  let j: unknown;
  try { j = JSON.parse(raw); } catch { throw new PlanError("bad_response", tr("The response was not valid JSON.")); }
  const o = j as { steps?: unknown; trigger?: unknown };
  const steps = (Array.isArray(o.steps) ? o.steps : [])
    .map((s: unknown) => (typeof s === "string" ? s : (s as { title?: unknown } | null)?.title))
    .filter((t): t is string => typeof t === "string" && !!t.trim())
    .slice(0, 4).map((t) => t.trim().replace(/^\d+[.)]\s*/, ""));
  if (!steps.length) throw new PlanError("bad_response", tr("The response was missing steps."));
  return { steps, trigger: typeof o.trigger === "string" ? o.trigger.trim() : "" };
}

export async function draftGuardrailsWithAI(context: string) {
  return parseGuardrails(await chat(GUARDRAILS_PROMPT, context));
}
export async function proposeStrategyStepsWithAI(context: string) {
  return parseStrategySteps(await chat(STRATEGY_STEPS_PROMPT, context));
}
