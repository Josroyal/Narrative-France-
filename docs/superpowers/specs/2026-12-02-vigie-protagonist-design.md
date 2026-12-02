# Vigie as the protagonist of Map and Cases

Date: 2026-12-02 · Status: reviewed, awaiting approval

## Intent

Vigie (the Bleu France speech-bubble mascot, `viewer/src/components/mascot/Vigie.tsx`) is today a small decoration on the Map and Cases screens: it sits in a corner, says one caption, and does nothing. The user wants Vigie to read as **the one in control**: the guard, the AI and the user's assistant in one character. Whatever the AI does on these screens is presented as Vigie's work. The work will be shown to a demanding head of front-end, so the bar is polish and zero regressions.

## Goals

1. Every Map lens (Network, Correction Race, AI Draft) and both Cases readings (Verified route, What Vigie found) give Vigie a **home**: a dock, bigger than today, that always says what you are looking at and what to try next.
2. From the dock, Vigie offers **2–3 guided moves** per screen. Picking one makes Vigie **fly to the target** while the screen does the thing: the camera frames it, a sheet opens, a finding lights up. Vigie perches beside the target, says one line, then flies home when you move on.
3. The AI is named as Vigie everywhere on these screens: "What Vigie found", "Vigie AI" for the lens, "How sure is Vigie?". One honest line credits the model: "Vigie reads with Albert AI".

## Non-goals

- No change to the landing page, the Vigie guard film, Switchboard, or the tours (tours already speak with Vigie's face).
- No chat box and no free-text questions. Guided moves only.
- No new data. Every move uses what the screen already knows: findings, the hero case, twisted links, the cut, the Note.

## Anti-goals (a failure even if it works)

- Vigie covers content the user is reading, or two Vigies are visible at once.
- A move that leaves the screen in a state the user cannot get out of (no close, camera stuck).
- Motion that feels like a toy: bouncy easing, constant looping, fly-bys nobody asked for. Vigie flies only when the user picks a move.
- Red or green on Vigie outside their meanings (red = context cut, green = Community Note or confirmed).

## Constraints

- Layouts built so far stay: toolbars, sheets, legends, the Compare sheet, the story view, both case headers.
- `prefers-reduced-motion`: no flight; Vigie appears at the target with a short crossfade, then returns the same way.
- DESIGN.md rules: 11px text floor, no glows or gradients, Barlow / Barlow Condensed.
- Performance: one flying element at a time, transform and opacity only, GSAP (already in the project).

## Approaches considered

1. **Presenter dock only.** Clear and safe, but Vigie still only talks.
2. **Actor only.** Vigie roams the canvas. Very alive, but it competes with content, and there is no stable place to find it.
3. **Dock plus fly-to moves (chosen by the user).** The dock is Vigie's home and voice; a guided move sends Vigie to the target and the screen follows. It reads as Vigie doing the work without changing any layout.

## Design

### The dock (`VigieDock`, new shared component)

- **Where:** bottom-left of each canvas, where Vigie already lives (Map `.eco-guide`, AI lens `.af-guide`). It replaces those two guides, so there is still exactly one Vigie per screen.
- **Size:** Vigie at 72px (today 46–60px), with a speech bubble beside it holding the current line (the existing caption logic). Under the bubble sits a row of up to 3 move chips, for example "Show me the cut".
- **Bubble:** white, 1.5px ink border, with a tail pointing at Vigie. Lines are one sentence. The chips are plain text buttons with a small arrow.
- **Busy screens:** when a sheet occupies the bottom of the canvas (Compare sheet, story deck), the dock shrinks to Vigie plus its line and hides its chips. If the user opened the sheet themselves, Vigie stays docked; it perches on a sheet only when one of its moves opened it.
- **Clicking Vigie** toggles the chips open or closed. The default is open on first visit to a screen, then closed until clicked; the state is remembered per screen in localStorage. This keeps it present without crowding.

### Flight (`useVigieFlight`, inside the dock)

- `fly(target: Element, line: string, mood: VigieMood)`: a fixed-position Vigie, portalled to `document.body`, animates from the dock's rectangle to a perch beside the target. The perch is the target's top-right corner, or its left when there is no room. The path is one arc of about 0.7s with an exponential ease-out. The dock shows an empty footprint (a dashed outline of the bubble) while Vigie is away, so the user knows where it lives.
- While perched, Vigie `watch`es the target, takes the move's mood, and shows its line in a bubble next to it, with "Back" in the bubble.
- **Return home** happens on Back, Esc, clicking empty canvas, or the screen's own close or reset. Vigie arcs back the same way.
- **Re-measure:** the perch follows the target every animation frame while the camera moves (same approach as the tour spotlight), and stops when it settles.
- **Reduced motion:** a crossfade instead of the arc.

### Moves per screen

Each move is `{ label, run(): Element | null, line, mood }`. `run` performs the screen action through existing handlers and returns the element Vigie flies to.

| Screen | Moves (chip label → what happens → where Vigie perches) |
|---|---|
| Map · Network | "Show me the cut" → the existing cut finding lights up and the camera frames it → the cut story pin. "Follow story 006" → the hero story card opens → the story card. "Who spreads the most?" → the recurring-accounts finding → that finding's row. |
| Map · Correction Race | "Play the race" → starts playback → the play button, then rides the time head. "Which story ran longest?" → the slowest row highlights → that row. |
| Map · Vigie AI | "Show me a changed wording" → opens the Compare sheet on the strongest twisted link → the sheet headline. "Which links need a person?" → the needs-a-person finding → the finding row. "Open the busiest story" → the story view of the case with the most links → the story's centre. |
| Cases · Verified route | Vigie keeps riding the time axis during replay (unchanged). At rest, its bubble holds the chips: "Show me the cut" → the cut sheet opens → the sheet. "Where did the Note come from?" → the Note card opens → the sheet. "Replay the journey". |
| Cases · What Vigie found | Vigie keeps riding the axis during replay. At rest, chips: "Show me a changed wording" → the strongest twisted link's sheet → the sheet. "Show me a confirmed link" → switches simulation on and opens a confirmed link (none exist without simulation; the chip says "(simulated)") → the sheet. "Replay". |

In Cases there is no separate dock. The axis rider is Vigie's home, and the chips attach to its bubble when no replay is playing. That keeps one Vigie per screen.

### Naming

| Today | New |
|---|---|
| Cases switch "What the AI found" | "What Vigie found" |
| Map lens "AI Draft" | "Vigie AI" |
| "Links the AI suggests between posts" | "Links Vigie found between posts" |
| "What the AI found" (panel) | "What Vigie found" |
| "How sure is the AI?" | "How sure is Vigie?" |
| "The two AIs disagree" | "Vigie's two readings disagree" |
| "AI 1 / AI 2" | "Reading 1 / Reading 2" |
| "All AI links on the map" | "All Vigie links on the map" |
| "Links the AI found" (AI case header) | "Links Vigie found" |
| Tours: "An AI reads the posts…" | "Vigie reads the posts…" |

One line in the "What Vigie found" panel foot: "Vigie reads with Albert AI." Lines about volunteers stay as they are ("volunteers", "people").

### Rules settled during review (builder's calls)

- **Back only sends Vigie home.** The screen stays as the move left it, so the user can keep reading: the sheet stays open and the finding stays lit. Closing the sheet, clearing the finding or resetting the screen also sends Vigie home. One exception: the "Show me a confirmed link" move remembers whether the volunteer simulation was on, and puts it back that way when Vigie goes home.
- **Narrow screens (under 960px).** The dock is compact: Vigie at 44px plus its line, with a single "Ask Vigie" button that opens the chips as a small menu. A move whose target sits inside a folded panel unfolds it first. The demo screen is a laptop, so desktop is the primary layout.
- **Tours win.** While any tour is open, the dock's Vigie and chips hide and moves cannot start; the tour card is Vigie's voice. Tours report open and closed through a tiny shared store, so the dock can listen. A first-time viewer meets the tour first, then the dock with its chips open.
- **One flight at a time.** Picking a move while Vigie is away first returns it, then sends it to the new target.

## Left to the builder

- Exact perch offsets and arc shape, within the motion rules above.
- Chip copy can be tightened, as long as each stays a plain action.
- Which twisted link counts as "strongest" (suggestion: highest impact score, then confidence).

## Success check

- On each of the five screens, a first-time viewer can find Vigie at once, read what the screen is, and press one chip that visibly does something with Vigie travelling to it.
- No screen shows two Vigies, and nothing that worked before breaks: tours, sheets, filters, replay, zoom.
- Reduced motion: every move still works, without flight.
