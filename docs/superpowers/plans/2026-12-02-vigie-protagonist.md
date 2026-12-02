# Vigie Protagonist Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Vigie a dock on every Map lens and both case readings, with guided moves that fly Vigie to what they show. Rename the AI to Vigie on these screens.

**Architecture:**
- **Shared pieces:** one module in `viewer/src/components/vigie/` provides the flight hook, the chips and the dock. A tiny tour store tells the dock when a tour is open.
- **Each screen:** defines its own moves (label, action, target, line, mood) with the handlers it already has, and renders one dock. In Cases, the timeline rider is the dock.

**Tech Stack:** React 18, TypeScript, GSAP 3 (already installed), plain CSS.

**Spec:** `docs/superpowers/specs/2026-12-02-vigie-protagonist-design.md`

## Global Constraints

- One Vigie per screen. The dock hides while a tour is open, and while Vigie is away a dashed footprint stays in the dock.
- Vigie flies only when the user picks a move. One flight at a time.
- **Back** only sends Vigie home. The confirmed-link move restores the volunteer-simulation setting when Vigie goes home.
- Flight: one arc of about 0.7s with an exponential ease-out (`power3.out` / `cubic-bezier(0.16,1,0.3,1)`). Reduced motion: a 150ms crossfade, no travel.
- Text 11px or larger. Barlow and Barlow Condensed only. No glows, gradients or bounce easing.
- Dock Vigie is 72px. Under 960px wide it is 44px, with a single "Ask Vigie" button.
- Naming table: copied verbatim from the spec section "Naming".
- No commits until the user asks; the user said "Not yet" to committing. The commit steps below become "leave the change in the working tree".
- Verification: the viewer has no unit-test runner. Each task is verified with `npx tsc --noEmit -p .`, `npm run build`, the design detector, and browser checks at 1440×900 in the preview.

## Review Focus

1. **A move's target never appears** (a sheet fails to open, an empty story): Vigie stays home and says "I couldn't open that one." Owner: Task 1 (`resolveTarget` gives up after 1s).
2. **The user acts while Vigie is away** (closes the sheet, clears the finding, switches lens or story): Vigie flies home, and nothing stays hidden. Owner: Tasks 3–5, through `home()` calls on those events.
3. **Pressing a move while another is perched:** Vigie returns first, then flies to the new target. Owner: Task 1.
4. **The window resizes or the camera moves while Vigie is perched:** the perch follows the target. Owner: Task 1 (rAF re-measure while away).
5. **A tour opens while Vigie is away** (for example via "How to read this"): Vigie returns home and the dock hides. Owner: Tasks 1 and 2.

---

### Task 1: The Vigie module (flight, chips, dock, perch maths)

**Files:**
- Create: `viewer/src/components/vigie/perch.ts`
- Create: `viewer/src/components/vigie/useVigieFlight.tsx`
- Create: `viewer/src/components/vigie/VigieDock.tsx`
- Create: `viewer/src/components/vigie/vigie.css`

**Interfaces:**
- Produces:
  - `perchFor(target: DOMRect, size: { w: number; h: number }, vp: { w: number; h: number }): { x: number; y: number }`. Returns the top-left of the perched Vigie and bubble block: to the right of the target's top-right corner with an 8px gap, or to its left when that overflows; clamped 12px inside the viewport.
  - `type VigieTarget = Element | string | null`. A string is a CSS selector, resolved after the action.
  - `interface VigieMove { id: string; label: string; line: string; mood: VigieMood; run: () => VigieTarget; onHome?: () => void; stay?: boolean }`. With `stay: true`, the chip only runs its action and Vigie does not fly (for example Replay).
  - `useVigieFlight(opts: { homeEl: () => Element | null; disabled?: boolean })` returns `{ fly(move: VigieMove): void; home(): void; away: VigieMove | null; layer: ReactNode }`.
    - `fly` returns home first if Vigie is away.
    - Then it calls `move.run()` and resolves the target: polls with rAF for up to 1000ms when given a selector.
    - If no target is found, it sets a home line override, "I couldn't open that one.", for 3s.
    - Otherwise it animates the portalled Vigie and bubble from `homeEl()` to `perchFor(...)`.
    - It re-measures every frame while away and listens for Esc.
  - `home()` animates back, then calls `away.onHome?.()`.
  - `layer` is the portal (to `document.body`). It holds the flying Vigie at 72px plus a bubble with `move.line` and a "Back" text button.
  - `function VigieChips({ moves, onPick }: { moves: VigieMove[]; onPick: (m: VigieMove) => void })` renders up to 3 buttons, each `label` + ` ›`.
  - `function VigieDock(props: { id: string; line: string; mood: VigieMood; watch?: Element | null; moves: VigieMove[]; compact?: boolean; className?: string; onReady?: (api: { home(): void }) => void })`.
    - It renders the home Vigie (72px, or 44px when `compact` or under 960px), its bubble with `line`, and the chips.
    - Clicking Vigie toggles the chips. The open state is kept in `localStorage['vigie-chips:' + id]`; it defaults to open on first visit.
    - While away, it shows a dashed footprint where Vigie and its bubble were.
    - It hides entirely when `useAnyTourOpen()` is true (Task 2).
    - It exposes `home()` through `onReady` so screens can send Vigie home on their own events.

- [ ] **Step 1: Write `perch.ts`.** One pure function, as specified above.
- [ ] **Step 2: Write `useVigieFlight.tsx`.** Use a `gsap.timeline` on a fixed wrapper: `x`/`y` along a two-segment arc (up 40px, then onto the perch), `duration: 0.7`, `ease: 'power3.out'`. Under reduced motion, use opacity 0 → set → 1 over 0.15s.
- [ ] **Step 3: Write `VigieDock.tsx` and `vigie.css`.**
  - Bubble: white, 1.5px `#1C1C1C` border, 10px radius, tail toward Vigie, line in 15px Barlow 500.
  - Chips: 14px Barlow 600, ink text, 1px `#DEDED9` border, 8px radius, 32px tall, hover border ink.
  - Footprint: 1.5px dashed `#9C9C97`.
- [ ] **Step 4: Typecheck.** Run `cd viewer && npx tsc --noEmit -p .`. Expected: no output.
- [ ] **Step 5: Commit.** `git add viewer/src/components/vigie && git commit -m "feat(vigie): dock, chips and fly-to moves"`

### Task 2: Tours report when they are open

**Files:**
- Create: `viewer/src/components/vigie/tourState.ts`
- Modify: `viewer/src/components/tour/Tour.tsx` (in `useTour`: mark open while `step != null`)

**Interfaces:**
- Produces:
  - `markTourOpen(open: boolean): void`, a counter.
  - `useAnyTourOpen(): boolean`, via `useSyncExternalStore`.
- Consumes: `VigieDock` (Task 1) reads `useAnyTourOpen()`. `useVigieFlight` calls `home()` when it turns true.

- [ ] **Step 1: Write `tourState.ts`.** A module-level counter and a listener set.
- [ ] **Step 2: Wire `useTour`.** An effect on `step != null` calls `markTourOpen(true)`, with a cleanup that calls `markTourOpen(false)`.
- [ ] **Step 3: Typecheck.** Expected: no output.
- [ ] **Step 4: Commit.**

### Task 3: Map: Network and Correction Race lenses

**Files:**
- Modify: `viewer/src/components/UniverseView.tsx`:
  - Replace the `.eco-guide` block (`<div className="eco-guide …">` with `<Vigie …>` and `.eco-caption`) with `<VigieDock id={'map-' + lens} …/>`.
  - Add the move lists.
- Modify: `viewer/src/components/universe.css` (dock position on the map, bottom-left 16px, z-index 3, under cards and sheets).

**Interfaces:**
- Consumes: `VigieDock`, `VigieMove` (Task 1).
- Moves, using handlers already in the file:
  - **Network:**
    - `cut`: label "Show me the cut". `run`: `showFinding(model.findings.find(f => f.id === 'cut')!)`. Target: `` `[data-pin="${cutCaseId}"]` ``. Line: "Here the story lost its context, crossing from Telegram to X." Mood: `twisted`.
    - `hero`: label "Follow story 006". `run`: `select({ kind: 'case', id: HERO_CASE_ID })`. Target: `'.gv-card'`. Line: "Start with this one. Open it to follow every stop." Mood: `inviting`.
    - `recurring`: label "Who spreads the most?". `run`: `showFinding(recurring)`. Target: `'.eco-f.on'`. Line: "These accounts turn up in more than one story." Mood: `following`.
  - **Race:**
    - `play`: label "Play the race". `run`: `setRaceHours(0); setRacePlaying(true)`. Target: the play button (`'.uv-toolbar .rm-tb.primary'`). Line: "Watch each story run until its Note appears." Mood: `following`.
    - `slowest`: label "Which story ran longest?". `run`: `setHover({ kind: 'case', id: slowestId })`, plus scroll its row into view. Target: `` `[data-race-row="${slowestId}"]` `` (add this attribute to race rows). Line: "This one ran the longest before a Note caught up." Mood: `curious`.
- Home events: `fit()`, Esc, a click on the empty map, a lens change, and closing the card all call the dock's `home()`.

- [ ] **Step 1: Swap the guide for the dock.** Keep `vigieLine`, `vigieMood` and `vigieWatch` as the dock's `line`, `mood` and `watch`.
- [ ] **Step 2: Add the moves and the `data-race-row` attribute.**
- [ ] **Step 3: Call `home()` on the home events listed above.**
- [ ] **Step 4: Check in the browser.** At 1440×900, for each move: Vigie flies, perches beside the target, Back returns it, and Esc returns it. Run the tour with "How to read this": the dock hides.
- [ ] **Step 5: Commit.**

### Task 4: Map: Vigie AI lens

**Files:**
- Modify: `viewer/src/components/aifield/AiFieldView.tsx`:
  - Replace the `.af-guide` block with `<VigieDock id="map-ai" compact={dossierFocus != null} …/>`.
  - Add the moves.
  - Hide the dock's chips while a sheet is open (`compact`).
- Modify: `viewer/src/components/aifield/aifield.css` (remove the `.af-guide*` rules this makes unused).

**Interfaces:**
- Moves:
  - `twist`: label "Show me a changed wording". `run`: `setFocus({ kind: 'signal', id: strongestTwistId })`, where `strongestTwistId` is the `TWISTED_IT` signal with the highest `impactScore`, then `confidence`. Target: `'#cs-title'`. Line: "This post repeats its source but changes the words." Mood: `twisted`.
  - `needs`: label "Which links need a person?". `run`: `setFocus({ kind: 'finding', id: 'grayzone' })`. Target: `'.af-f-item.on'`. Line: "I'm not sure about these. People check them in Switchboard." Mood: `curious`.
  - `busiest`: label "Open the busiest story". `run`: `setFocus({ kind: 'case', id: busiestCaseId })`, where `busiestCaseId` has the most signals. Target: `'.af-bloom-layer > .af-bloom-ring:nth-of-type(2)'`. Line: "Here is everything I linked to this story." Mood: `following`.
- Home events: closing the Compare sheet, `handleReset`, a focus change made by the user, and a mode switch.

- [ ] **Step 1: Swap the guide for the dock.**
- [ ] **Step 2: Add the moves and the home events.**
- [ ] **Step 3: Check in the browser.** Each move works. Opening a link by hand leaves Vigie docked and compact.
- [ ] **Step 4: Commit.**

### Task 5: Cases: the timeline rider becomes the dock

**Files:**
- Modify: `viewer/src/components/routemap/RouteMapView.tsx` (the `.rm-vigie` rider: 52 → 64px, chips under its bubble while no replay is playing; flight through `useVigieFlight`).
- Modify: `viewer/src/components/aifield/AiCaseView.tsx` (the `.aic-vigie` rider: 50 → 64px, same treatment).
- Modify: `routemap.css` and `aiCase.css` (chip placement above the axis; the rider hides while away).

**Interfaces:**
- Consumes: `useVigieFlight`, `VigieChips`, `VigieMove` (Task 1).
- Moves:
  - **Verified route:**
    - `cut`: label "Show me the cut". Only shown when the story has a cut. `run`: `openSheet('cut')`. Target: `'.rm-sheet'`. Line: "Here the context was cut on the way." Mood: `twisted`.
    - `note`: label "Where did the Note come from?". `run`: `openSheet('note')`. Target: `'.rm-sheet'`. Line: "The Community Note put the context back." Mood: `noted`.
    - `replay`: label "Replay the journey". `stay: true`, `run`: `replay()`.
  - **What Vigie found:**
    - `twist`: label "Show me a changed wording". `run`: `openBridgeSheet(strongestTwistBridgeId)`. Target: `'.aic-sheet'`. Mood: `twisted`.
    - `confirmed`: label "Show me a confirmed link (simulated)". `run`: remember `vigieOn`, `setVigieOn(true)`, `openBridgeSheet(firstPromotedBridgeId)`. Target: `'.aic-sheet'`. Mood: `noted`. `onHome`: restore the remembered `vigieOn`. Hidden when the story has no `vigieStatus === 'promoted'` bridge.
    - `replay`: label "Replay".
- Chips render only while the replay timeline is not active (paused, or progress 1). Closing a sheet calls `home()`.

- [ ] **Step 1: Verified route: bigger rider, chips at rest, moves, home on sheet close.**
- [ ] **Step 2: What Vigie found: the same, plus the simulation restore.**
- [ ] **Step 3: Check in the browser.**
  - Each move works.
  - Chips hide during replay.
  - The confirmed move turns the simulation on, and Back turns it off again.
- [ ] **Step 4: Commit.**

### Task 6: Rename the AI to Vigie

**Files:**
- Modify:
  - `viewer/src/components/CaseLayerSwitch.tsx`
  - `UniverseView.tsx` (lens tab label, AI heading and subheading)
  - `AiFieldView.tsx` (findings head, `AI_TOUR` copy, a "Vigie reads with Albert AI." foot line)
  - `AiCompareSheet.tsx` ("How sure is the AI?", `KIND` sentences unchanged)
  - `AiCaseView.tsx` ("How sure is the AI?", "What the two AIs said" → "What Vigie's two readings said", "AI 1/AI 2" → "Reading 1/Reading 2", "The two AIs disagree…", "All AI links on the map", "Links the AI found", tour copy)
  - `aifield/buildAiRoute.ts` ("The two AIs disagree")
  - `AiFieldView.tsx` filter "The two AIs disagree"
- Rule: apply the spec's Naming table verbatim. Leave "volunteers" and "people" lines alone.

- [ ] **Step 1: Apply the table.**
- [ ] **Step 2: Grep for leftovers.** Run `grep -rn "the AI\|The AI\|two AIs\|AI found\|AI Draft\|AI 1\|AI 2" viewer/src/components viewer/src/aifield`. Expected: only code identifiers and comments remain, and no user-facing strings.
- [ ] **Step 3: Typecheck, build, run the detector.**
- [ ] **Step 4: Commit.**

### Task 7: Whole-feature verification

- [ ] **Step 1: Walk all five screens at 1440×900 with the tours reset.** Tour first, then the dock with chips open; then every move; Back; Esc; resize while perched.
- [ ] **Step 2: Under 960px wide:** the dock is compact, and "Ask Vigie" opens the chips.
- [ ] **Step 3: Reduced motion:** use the browser emulation, and check that moves crossfade.
- [ ] **Step 4: Final checks.** Run `npm run build`, then `impeccable detect --json` on the changed files. Expected: built, and `[]`.
