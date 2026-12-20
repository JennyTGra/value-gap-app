import { tr } from "@/lib/i18n";
import { chat, PlanError } from "@/lib/openaiPlan";
import { uid } from "@/lib/valuegap";
import { labSystemPrompt, type LabArea } from "./prompts";

/**
 * Planning Lab: a sandbox for trying research-based plans.
 * Everything lives in one localStorage key. Nothing here reads or writes the app's own data.
 */
export const LAB_STORAGE = "ypper_lab_state";

export type { LabArea };
export type LabStep = { id: string; text: string; minutes: number; tag: string; owned: boolean };
export type LabPhase = { id: string; name: string; guideline: string; steps: LabStep[] };
export type LabPlan = {
  area: LabArea; title: string; summary: string; calibration: string;
  phases: LabPhase[]; trigger: string; guardrail: string; source: "ai" | "template";
};
/** bandwidth and pitfall are indexes into LAB_BANDWIDTH and LAB_PITFALLS[area]. */
export type LabIntake = {
  area: LabArea | null; goal: string; state: string; bandwidth: number | null;
  deadline: string; pitfall: number | null; priority: number | null; micro: string;
};
/** step 0–2 are the intake, 3 is the test plan. */
export type LabState = { step: number; intake: LabIntake; plan: LabPlan | null };

// English keys; translate with tr() when shown.
export const LAB_AREAS: { id: LabArea; label: string; sub: string }[] = [
  { id: "exam", label: "Exam", sub: "Exams, tests and course reading" },
  { id: "essay", label: "Essay / Paper", sub: "Essays, papers and academic writing" },
  { id: "venture", label: "Venture Building", sub: "Building, testing and launching a project or company" },
];
export const LAB_BANDWIDTH = [
  "A short while|< 15 minutes a day goes a long way",
  "Half an hour|About 30 minutes of focus per day",
  "An hour or more|I have plenty of room right now",
];
const BANDWIDTH_PROMPT = ["under 15 minutes a day", "about 30 minutes a day", "60 minutes or more a day"];
const LACK_OF_TIME = "Lack of time|Hard to keep up the pace alongside everything else";
export const LAB_PITFALLS: Record<LabArea, string[]> = {
  exam: [
    "Passive rereading|Reading and highlighting without testing what stays",
    "Starting too late|The reading piles up until the last days",
    LACK_OF_TIME,
    "Uncertainty / low confidence|Doubt about whether it is good enough",
  ],
  essay: [
    "Perfectionism|Editing every sentence before the draft exists",
    "The blank page|Hard to get the first words down",
    "Research rabbit holes|Reading more instead of starting to write",
    LACK_OF_TIME,
  ],
  venture: [
    "Over-planning|Planning in theory without contact with real people",
    "Scope creep|The project swells and becomes hard to grasp",
    "Fiddling with details|Getting stuck on small things instead of finishing the core",
    LACK_OF_TIME,
  ],
};

export const emptyLab = (): LabState => ({
  step: 0,
  intake: { area: null, goal: "", state: "", bandwidth: null, deadline: "", pitfall: null, priority: null, micro: "" },
  plan: null,
});

/** Browser-only: call from an effect or a handler. */
export function loadLab(): LabState {
  try {
    const raw = JSON.parse(localStorage.getItem(LAB_STORAGE) ?? "null") as Partial<LabState> | null;
    if (!raw || typeof raw !== "object" || !raw.intake) return emptyLab();
    const plan = raw.plan && Array.isArray(raw.plan.phases) && raw.plan.phases.length === 4 ? raw.plan : null;
    const step = typeof raw.step === "number" ? Math.max(0, Math.min(plan ? 3 : 2, Math.round(raw.step))) : 0;
    return { step, intake: { ...emptyLab().intake, ...raw.intake }, plan };
  } catch {
    return emptyLab();
  }
}
export function saveLab(state: LabState): void {
  try { localStorage.setItem(LAB_STORAGE, JSON.stringify(state)); } catch {}
}
export function clearLab(): void {
  try { localStorage.removeItem(LAB_STORAGE); } catch {}
}

/** The intake can be sent once it has an area, a goal, a bandwidth, a pitfall and a priority. */
export const intakeReady = (i: LabIntake): boolean =>
  i.area !== null && i.goal.trim().length >= 3 && i.bandwidth !== null && i.pitfall !== null && i.priority !== null;

/** What the model is told about the user: today's date, the target date and every answer. */
export function labUserPrompt(intake: LabIntake, today: string): string {
  const pit = intake.area && intake.pitfall !== null ? LAB_PITFALLS[intake.area][intake.pitfall] : undefined;
  const days = intake.deadline ? Math.round((Date.parse(intake.deadline) - Date.parse(today)) / 86400000) : null;
  return [
    `Today's date: ${today}`,
    intake.deadline ? `Target date: ${intake.deadline} (${days} days from today)` : "Target date: none set",
    `Goal and context: ${intake.goal.trim()}`,
    `Current state and resources: ${intake.state.trim() || "not given"}`,
    `Daily focus bandwidth: ${BANDWIDTH_PROMPT[intake.bandwidth ?? 1] ?? "not given"}`,
    `Typical pitfall: ${pit ? pit.replace("|", " – ") : "not given"}`,
    `Priority: ${intake.priority !== null ? `${intake.priority}/10` : "not given"}`,
    ...(intake.micro.trim() ? [`First micro-step the user already has in mind: ${intake.micro.trim()}`] : []),
  ].join("\n");
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

/**
 * Parses the model's JSON into exactly 4 phases. Phase 1 keeps at most 3 steps of at most
 * 5 minutes; phases 2–4 keep at most 2 steps. Nothing is owned until the user ticks it.
 */
export function parseLabPlan(raw: string, area: LabArea): LabPlan {
  let j: unknown;
  try { j = JSON.parse(raw); } catch { throw new PlanError("bad_response", tr("The response was not valid JSON.")); }
  const o = obj(j);
  const list = o["phases"];
  if (!Array.isArray(list) || list.length < 4) throw new PlanError("bad_response", tr("The response was missing four phases."));
  const phases = (list as unknown[]).slice(0, 4).map((p, i): LabPhase => {
    const ph = obj(p);
    const rawSteps = Array.isArray(ph["micro_steps"]) ? ph["micro_steps"] : Array.isArray(ph["steps"]) ? ph["steps"] : [];
    const steps = (rawSteps as unknown[])
      .map((s) => (typeof s === "string" ? { text: s } : obj(s)))
      .map((s): LabStep => {
        const min = Number(s["estimated_minutes"] ?? s["minutes"]);
        const minutes = min > 0 ? Math.round(min) : 5;
        return { id: uid(), text: str(s["text"]) || str(s["title"]), minutes: i === 0 ? Math.min(minutes, 5) : minutes, tag: str(s["technique_tag"]), owned: false };
      })
      .filter((s) => s.text)
      .slice(0, i === 0 ? 3 : 2);
    const name = (str(ph["phase_name"]) || str(ph["title"])).replace(/^(?:Fas|Phase)\s*\d+\s*[:·-]?\s*/i, "");
    return { id: uid(), name: name || tr("Phase"), guideline: str(ph["guideline"]), steps };
  });
  if (phases.some((p) => p.steps.length === 0)) throw new PlanError("bad_response", tr("A phase was missing steps."));
  return {
    area, title: str(o["title"]), summary: str(o["planning_logic_summary"]), calibration: str(o["bandwidth_calibration"]),
    phases, trigger: str(o["if_then_trigger"]), guardrail: str(o["guardrail_or_recalibration"]), source: "ai",
  };
}

type Draft = { summary: string; trigger: string; guardrail: string; phases: { name: string; guideline: string; steps: [string, number, string][] }[] };

/** Built-in plans, read at call time so they follow the chosen language. */
function drafts(area: LabArea): Draft {
  if (area === "exam") return {
    summary: tr("Planned backwards from your exam date, using only active recall and spaced practice."),
    trigger: tr("If I sit down with my morning coffee, then I write down everything I remember about one theme for five minutes."),
    guardrail: tr("On a low-energy day, one five-minute recall on a blank sheet is enough. Rereading and highlighting do not count as study here."),
    phases: [
      { name: tr("Scope & material"), guideline: tr("Find out what the exam actually asks for before you study anything."), steps: [
        [tr("Open the syllabus and circle the three core themes"), 5, tr("Scoping")],
        [tr("Write down everything you already remember about one theme on a blank sheet"), 5, tr("Active Recall")],
        [tr("Write three test questions on the first lecture without looking at your notes"), 5, tr("Practice Testing")],
      ] },
      { name: tr("Active processing"), guideline: tr("Work through each theme by retrieving it, never by rereading."), steps: [
        [tr("Explain one theme out loud as if to a friend, then check what you missed"), 15, tr("Self-Explanation")],
      ] },
      { name: tr("Spaced repetition & practice tests"), guideline: tr("Return to each theme on spread-out days and test yourself with the books closed."), steps: [
        [tr("Take one old exam, or your own questions, with the books closed"), 30, tr("Practice Testing")],
      ] },
      { name: tr("Final calibration"), guideline: tr("Use the last days for the gaps your tests revealed, and rest before the exam."), steps: [
        [tr("List the three gaps your last test showed and retrieve each one once more"), 15, tr("Spaced Practice")],
      ] },
    ],
  };
  if (area === "essay") return {
    summary: tr("Built on an explicit writing strategy: scope, outline, rough draft, then revision."),
    trigger: tr("If I open my document, then I write one rough sentence under the next heading."),
    guardrail: tr("No editing during phase 3. In phases 3–4, ask: does my draft actually answer the question I was given?"),
    phases: [
      { name: tr("Prewriting & scoping"), guideline: tr("Decide what the text should answer before you write any of it."), steps: [
        [tr("Write your research question as one rough sentence"), 5, tr("Prewriting")],
        [tr("List three sources you already have, with one line on what each gives you"), 5, tr("Source Mapping")],
        [tr("Write three messy bullet points about your core angle"), 5, tr("Prewriting")],
      ] },
      { name: tr("Outline & structure"), guideline: tr("Give every section a heading and a job, so drafting starts from a map."), steps: [
        [tr("Write your section headings and one sentence on what each must show"), 15, tr("Outlining")],
      ] },
      { name: tr("Rough draft in small blocks"), guideline: tr("Draft one small block at a time without editing anything."), steps: [
        [tr("Write three messy bullet points under one heading, without fixing spelling"), 10, tr("Rough Drafting")],
      ] },
      { name: tr("Check & revision"), guideline: tr("Compare the draft with the assignment before you polish any sentences."), steps: [
        [tr("Read the assignment prompt, then mark where the draft answers it"), 15, tr("Metacognitive Check")],
      ] },
    ],
  };
  return {
    summary: tr("Milestones toward launch, reached through small experiments with what you already have."),
    trigger: tr("If I open my computer after lunch, then I send one message to a possible user."),
    guardrail: tr("Affordable loss: decide the most time and money you are willing to risk before you evaluate. Recalibrate the plan against reality every 14 days."),
    phases: [
      { name: tr("Means & first assumption"), guideline: tr("Start from what you already have and name the one assumption that matters most."), steps: [
        [tr("List what you already have: time, people you know and tools"), 5, tr("Effectuation")],
        [tr("Write the riskiest assumption about your idea in one sentence"), 5, tr("Hypothesis")],
        [tr("Send a three-line message to two possible users asking whether the problem feels urgent"), 5, tr("Customer Test")],
      ] },
      { name: tr("Smallest test"), guideline: tr("Test the assumption with the smallest thing a real person can react to."), steps: [
        [tr("Sketch the simplest version someone could try, and show it to one person"), 30, tr("Prototype")],
      ] },
      { name: tr("Early commitments"), guideline: tr("Look for real commitments from people, not compliments."), steps: [
        [tr("Ask one interested person for a small commitment, such as a pilot or a pre-order"), 15, tr("Stakeholder Commitment")],
      ] },
      { name: tr("Launch & recalibrate"), guideline: tr("Release to a small group and adjust the plan to what actually happened."), steps: [
        [tr("Release to five people and write down what surprised you"), 30, tr("Launch Experiment")],
      ] },
    ],
  };
}

/**
 * The built-in plan, used without an AI key or when the AI can't be reached.
 * A short daily bandwidth gives phase 1 two steps instead of three; the user's own first step leads.
 */
export function templateLabPlan(intake: LabIntake): LabPlan {
  const area = intake.area ?? "exam";
  const d = drafts(area);
  const short = intake.bandwidth === 0;
  const phases = d.phases.map((ph, i): LabPhase => {
    let steps = ph.steps.map(([text, minutes, tag]): LabStep => ({ id: uid(), text, minutes, tag, owned: false }));
    if (i === 0) {
      if (intake.micro.trim()) steps = [{ id: uid(), text: intake.micro.trim(), minutes: 5, tag: tr("Your own step"), owned: false }, ...steps];
      steps = steps.slice(0, short ? 2 : 3);
    }
    return { id: uid(), name: ph.name, guideline: ph.guideline, steps };
  });
  const calibration = intake.bandwidth === 0
    ? tr("Calibrated for under 15 minutes a day: phase 1 has two very small steps.")
    : intake.bandwidth === 2
      ? tr("Calibrated for an hour or more a day: room for one longer block, and phase 1 still starts small.")
      : tr("Calibrated for about 30 minutes a day: one focused block at a time.");
  const first = intake.goal.trim().split("\n")[0] ?? "";
  return {
    area, title: first.length > 70 ? `${first.slice(0, 67).trimEnd()}…` : first, summary: d.summary, calibration,
    phases, trigger: d.trigger, guardrail: d.guardrail, source: "template",
  };
}

export async function generateLabPlan(intake: LabIntake, today: string): Promise<LabPlan> {
  const area = intake.area ?? "exam";
  return parseLabPlan(await chat(labSystemPrompt(area), labUserPrompt(intake, today)), area);
}

/** Rewrite a step or take ownership of it. */
export function editLabStep(plan: LabPlan, stepId: string, patch: Partial<Pick<LabStep, "text" | "owned">>): LabPlan {
  return { ...plan, phases: plan.phases.map((ph) => ({ ...ph, steps: ph.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)) })) };
}

export function ownership(plan: LabPlan): { owned: number; total: number } {
  const steps = plan.phases.flatMap((ph) => ph.steps);
  return { owned: steps.filter((s) => s.owned).length, total: steps.length };
}
