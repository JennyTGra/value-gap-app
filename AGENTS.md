<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep focus timer UI in FocusSession and persistent task transitions in valuegap helpers; this isolates timer state from navigation.
- Store task return notes and completion ownership in IndexedDB, using ambition IDs for notes/history with title fallback only for legacy rows; this preserves ownership through renames and reloads.
- Keep the work-session timer and stages in WorkSession; it only reports check-offs and the final summary upward, so session state never leaks into navigation.
- Put routine and session rules (due days, check-off, closing a session) in valuegap helpers and persist routines, sessions and today's routine check-offs as meta rows; this keeps them testable and avoids a schema migration.
- Keep header and main in one shared `max-w-4xl` shell and use the shared pill `Button` sizes for actions; one width and one button shape keep every screen in proportion.
- Decide the opening view with `openingView` in valuegap helpers and keep test feedback notes in localStorage through `src/lib/feedback.ts`; feedback must survive an app reset and stay out of the app-data sync.
- Keep countdown rules (end timestamp, pause, resume) in `src/lib/timer.ts` and store running focus and work-session timers in localStorage there; a timer must survive navigation and reload without entering the app-data sync.
- Edit phases and steps through the shared `PhaseEditor` in both the plan creator and the ambition overview; one editor keeps delete, add and growing text fields identical.
- Rank and cap today's cards with `todayOptions` and keep area rules in valuegap helpers, with areas stored as a meta row and `areaId` on projects and routines; the daily view stays a pure render of tested rules.
- Keep link rules (what counts as a link, its default name, which links open at start) in valuegap helpers and the browser opening in `src/lib/links.ts`, shown and edited through `LinksEditor`/`LinkBar`, remembering what was opened in sessionStorage there; opening must run inside the click handler or browsers hold it back, and an already opened tool must not open twice.
- Write every user-facing text in English through `tr()` from `src/lib/i18n.ts` and add its Swedish line to `src/lib/sv.ts`; call `tr()` at render or call time, never at module scope, because the language can change while the app runs, and `i18n.test.ts` fails on a text without Swedish.
- Keep the Planning Lab sandbox in `src/lib/lab/` (prompts, plan rules, storage) and `PlanningLab.tsx`, persisted only under its own localStorage key and never importing `db`/`dbSync` or receiving app data; experiments must not be able to touch real projects, and `lab.test.ts` fails on such an import.
- Keep the all-plans page, finished-project actions and the project celebration in `OverviewPage.tsx`, and their rules (`overviewGroups`, `removeProject`, `moveStep`, `greetingOf`) in valuegap helpers; views stay thin and the rules stay tested.
- Build the time summary sent to the AI in `src/lib/timeHistory.ts` from a numbers-only `TimeStats` and keep the sharing choice in localStorage there; a type that cannot hold text keeps names and notes out of the request, and `timeHistory.test.ts` fails if any leak in.
- Add measured focus seconds to a step only through `addSpent` (via `parkTask`/`finishTask`/`completeTask`), with the running total carried in the stored focus timer; time must survive length changes and reloads and is never counted while paused.
- Log unfinished work through `logEffort` and mark an opened step with `beginTask` in valuegap helpers, and keep the tool library as the `tools` meta row edited through `LinksEditor`; effort and started state must be written in one tested place, and saved tools need no schema migration.
