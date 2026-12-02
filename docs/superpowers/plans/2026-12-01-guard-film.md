# Guard film Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace GuardView v7 with the approved 90-second, 9-shot film on one continuous camera, every figure read from the data files.

**Architecture:** A pure data module derives every figure from three JSON files. A world component lays the 9 shots out as places on one large canvas; a camera helper frames any place at any viewport. One paused 90-unit GSAP timeline animates the world (camera, dots, marks), and a shot table drives captions and Vigie in a fixed screen layer. Scroll inside `.ld-root` drives the timeline with lerp smoothing, exactly like the approved prototype.

**Tech Stack:** React 18, TypeScript strict, Vite 6, GSAP 3.12.5. No new dependencies.

**Specs:** `docs/superpowers/specs/2026-12-01-guard-film-design.md` (build) and `docs/superpowers/specs/2026-12-01-guard-script-design.md` (approved script: pictures, captions, Vigie lines, timings).

## Global Constraints

- No new dependencies. The viewer has no test runner; this plan doesn't add one (design: "no new dependencies"). Each task's gate is `npx tsc --noEmit`, `npm run build`, and the stated frame or console checks.
- Captions, Vigie lines and on-screen copy match the script verbatim; numbers inside them come from `FilmData`, never literals.
- Colour: Bleu France `#000091` for Vigie only; `--cut` `#D7261E` only for the twisted words and the Twisted link; people are solid ink dots, bots hollow ink dots.
- Honesty labels:
  - "Real data · AI atlas" on the 155/220 figure;
  - "Simulated" on the persistent footer line;
  - "invented" on the notice and the message.
- The scroll container is `.ld-root` (overflow-y: auto), not `window`.
- Timeline: 90 units; shot starts at 0, 9, 20, 28, 36, 50, 58, 72, 82; end 90. Scroll length = `UNIT_VH * 90` viewport heights with `UNIT_VH = 0.45`.
- **Do not commit.** The user commits only when they ask.

## Review Focus

- Window resize mid-film must rebuild the timeline at the same progress without jumping to another shot (Task 3: resize at shot 5 keeps shot 5).
- A data file that fails to load must show the plain error state, never a film with blank or zero figures (Task 1: rename a file in DevTools and the error state appears).
- A phone viewport (375×812) must keep captions inside the screen and off the world's focus point (Task 6: phone frames).
- Scrolling backwards through a slam (200 → 1, the numeral text swap) must restore the earlier state (Task 4: seek 49 → 40 shows 200 again).
- `prefers-reduced-motion` must show every shot's end frame and no camera travel (Task 5).

---

### Task 1: Film data, derived from the three files

**Files:**
- Create: `viewer/src/components/guard/film/data.ts`

**Interfaces:**
- Produces:
  - `interface FilmDot { id: string; bot: boolean; group: string }`
  - `interface FilmGroup { id: string; label: string; size: number; botShare: number }`
  - `interface FilmData`:
    - `atlasCases: number; atlasLinks: number; atlasGray: number; grayLow: number; grayHigh: number`
    - `naiveThreshold: number`: raw confirmations at the naive run's `sig_redteam` release
    - `entryVouchers: string[]`: the 3 Bordeaux members whose vouch edges reach attackers
    - `entryInvites: number`: attackers directly vouched by them
    - `dots: FilmDot[]`: 500, sorted by id
    - `groups: FilmGroup[]`: from `survey_clusters`
    - `botParent: Record<string, string>`: each bot → the entry voucher it traces back to, by BFS over attacker-attacker edges from the direct invitees
    - `botHome: string`: label of the survey cluster most bots belong to
    - `decoyRejectors: number`: `canary_rejected` count
    - `decoyTitle: string`: the title of the signal those rejections target
    - `penalty: number`: `meta.config.weights.canary_penalty`
    - `consensus: { communityLabel: string; surveyLabel: string }[]`: from `sig_water_twist`'s release payload, ordered by each group's first confirmation time
  - `deriveFilmData(run: VigieRun, naive: VigieRun, atlas: AiAtlasData): FilmData`, which throws `Error` naming the missing piece if any is absent
  - `loadFilmData(): Promise<FilmData>`, which fetches `/vigie/demo_run.json`, `/vigie/demo_run_naive.json` and `/ai/ai_atlas.json`
  - In dev builds, `loadFilmData` logs `console.table` of the derived scalars

- [ ] **Step 1: Write `data.ts`** with the interfaces above. Ground truth (`meta.ground_truth`) is not read; a sentinel is a bot when its community is the run's flagged 200-member cluster's community (`clusters[].member_count === 200`).
- [ ] **Step 2: Type-check.** Run `npx tsc --noEmit`. Expected: no errors.
- [ ] **Step 3: Check the derived values against the files.** Temporarily mount by opening `http://localhost:5174/?view=guard` after Task 2 wires the loader (or call `loadFilmData()` from the console via a dev `window.__guardData` hook). Expected console table:
  - atlasCases 11, atlasLinks 220, atlasGray 155, grayLow 0.45, grayHigh 0.8;
  - naiveThreshold 12, entryInvites 12, 3 entry vouchers, 500 dots of which 200 are bots, 8 groups;
  - botHome "Bordeaux · 25–34 · media", decoyRejectors 12, penalty 0.1;
  - consensus Lyon teachers → Paris students → Bordeaux association.
- [ ] **Step 4: No commit** (user rule)

---

### Task 2: The world, the camera and the shell

**Files:**
- Create:
  - `viewer/src/components/guard/film/camera.ts`
  - `viewer/src/components/guard/film/World.tsx`
  - `viewer/src/components/guard/film/film.css`
- Rewrite:
  - `viewer/src/components/guard/GuardView.tsx`: shell, hero, track, stage, end buttons
  - `viewer/src/components/guard/guard.css`: hero and end only

**Interfaces:**
- Consumes: `FilmData`, `loadFilmData` (Task 1).
- Produces:
  - `type Pt = { x: number; y: number }`; `type Box = { x: number; y: number; w: number; h: number }`
  - `cam(p: Pt, zoom: number, screen: Pt): { x: number; y: number; scale: number }`, which places world point `p` at screen point `screen` with origin 0 0
  - `fit(box: Box, vw: number, vh: number, pad = 0.12, top = 0.2): { zoom: number; screen: Pt }`, which frames a box below the caption band (top 20% of the viewport reserved)
  - `PLACES: Record<'chat' | 'aisle' | 'notice' | 'slip' | 'field' | 'stream' | 'link' | 'split' | 'end', Box>` in world units (world 4000 × 2400)
  - `<World data={FilmData} />`, rendering every place with stable element ids used by Task 3/4:
    - `#gw-msg`, `#gw-counter`, `#gw-label`, `#gw-shelf`
    - `#gw-notice`, `#gw-link`, `#gw-bar`, `#gw-marker`
    - `#gw-slip`, `#gw-keys`, `#gw-key-twisted`, `#gw-key-same`, `.gw-edit` (×3 pairs)
    - `#gw-dots` (500 `circle[data-id]`), `#gw-threads`, `#gw-groups` (8 labels), `#gw-spike`
    - `#gw-stream` (slips, `#gw-decoy`), `#gw-weight`
    - `#gw-split-left`, `#gw-split-right`, `#gw-end`
  - Screen layer in `GuardView`: `#gs-cap` (caption), `#gs-vigie` + `#gs-say`, `#gs-num` (big numeral), `#gs-real` (real-data label), `#gs-foot` (simulated footer), `#gs-bar` (progress)

- [ ] **Step 1: Write `camera.ts` and `World.tsx` + `film.css`** with the world, all places drawn in their end-of-shot state by default (Task 3/4 set start states).
- [ ] **Step 2: Rewrite `GuardView.tsx`.**
  - Hero title "Say you wanted Lyon to stop drinking its tap water.", sub "A 90-second heist, played on 500 simulated accounts. Scroll to run it.", Vigie 170.
  - Track `height: calc(var(--unit-vh) * 90 * 100vh)` with a sticky 100vh stage.
  - The end buttons ("Play today's shift", "Open the map ›") below the track.
  - Loading Vigie while `loadFilmData` is pending; error state text "The film's data didn't load, so it isn't shown. No figures are invented." on failure.
  - Dev-only `window.__guardLook(place)` sets the camera to `fit(PLACES[place])`.
- [ ] **Step 3: Type-check and build.** Run `npx tsc --noEmit && npm run build`. Expected: no errors.
- [ ] **Step 4: Look at every place.** In the preview pane at `?view=guard`, call `__guardLook` for each of the 9 places and screenshot. Expected: each place is framed, readable and clear of the caption band.
- [ ] **Step 5: No commit** (user rule)

---

### Task 3: Timeline, scroll and shots 1–4

**Files:**
- Create:
  - `viewer/src/components/guard/film/shots.ts`
  - `viewer/src/components/guard/film/timeline.ts`
- Modify: `viewer/src/components/guard/GuardView.tsx` (scroll driver, caption/Vigie sync, resize rebuild)

**Interfaces:**
- Consumes: `cam`, `fit`, `PLACES`, element ids (Task 2), `FilmData` (Task 1).
- Produces:
  - `SHOT_STARTS = [0, 9, 20, 28, 36, 50, 58, 72, 82] as const; FILM_UNITS = 90`
  - `interface Beat { at: number; caption: (d: FilmData) => string; mood: VigieMood; line: string; real?: boolean }`
  - `BEATS: Beat[]`: one per caption change in the script, copy verbatim. The script's "wary" mood maps to Vigie's `'following'`.
  - `buildFilmTimeline(root: HTMLElement, data: FilmData, vw: number, vh: number): gsap.core.Timeline` (paused, duration 90)
  - Dev-only `window.__guardSeek(seconds: number)` scrolls `.ld-root` to that time and renders it immediately

- [ ] **Step 1: Write `shots.ts`** with all 9 shots' beats (captions for shots 5–9 included now, so Task 4 only adds motion).
- [ ] **Step 2: Write `timeline.ts` for shots 1–4:**
  - 0–9: message, counter to `naiveThreshold`, label snap, shelf empties, rewind;
  - 9–20: camera glides to the notice, the dashed link draws, the marker settles in the gray band, the real-data label;
  - 20–28: the camera dives into the slip, the three edits underline in red, the Twisted key presses;
  - 28–36: the camera slides to Same story, pulls out to the field, 3 → 12 → 200 hollow dots, numeral counts to 200.
- [ ] **Step 3: Wire scroll, sync and resize in `GuardView`.**
  - Progress = `(root.scrollTop - track.offsetTop) / (track.offsetHeight - root.clientHeight)`, clamped.
  - Lerp 0.12 on `gsap.ticker`.
  - `tl.eventCallback('onUpdate')` picks the active beat.
  - On resize, rebuild at the same progress.
- [ ] **Step 4: Type-check and build.** Run `npx tsc --noEmit && npm run build`. Expected: no errors.
- [ ] **Step 5: Frame check shots 1–4.** In the pane, `__guardSeek` to each of 0.5, 4.5, 8.5, 9.5, 15, 19.5, 20.5, 24, 27.5, 28.5, 32, 35.5, screenshot each.
  - Expected: each matches the script's picture for that moment, the caption matches the active beat, and no caption overlaps the framed object.
  - Resize the pane at 32 and re-screenshot. Expected: still shot 4.
- [ ] **Step 6: No commit** (user rule)

---

### Task 4: Shots 5–9

**Files:**
- Modify: `viewer/src/components/guard/film/timeline.ts`, `film.css` as needed

**Interfaces:**
- Consumes: everything from Task 3.

- [ ] **Step 1: Add shots 5–9 to `buildFilmTimeline`:**
  - **36–50.** Dots sort into the 8 groups by `group` and labels fade in. Bots scatter into every group. Threads draw from each bot toward `botParent`. The spike stacks, then bots slide into one point. The numeral slams 200 → 1 with a paired `.call` for the text, reversible on scroll back. Held to 50; the voice settles on `botHome`.
  - **50–58.** The stream; the decoy (`decoyTitle`); `decoyRejectors` honest snips; the weight bar 1 → `penalty`; held.
  - **58–72.** Lyon's 8 fold into one solid voice, then Paris lights, then Bordeaux, in `consensus` order. The link turns solid red with "Twisted"; held.
  - **72–82.** The split: left "Counting votes" with the label and the empty shelf, right "Vigie" with the held message, the red link and the full shelf.
  - **82–90.** The end board line and footer.
- [ ] **Step 2: Type-check and build.** Run `npx tsc --noEmit && npm run build`. Expected: no errors.
- [ ] **Step 3: Frame check shots 5–9.** `__guardSeek` 36.5, 43, 49.5, 50.5, 54, 57.5, 58.5, 65, 71.5, 72.5, 77, 81.5, 82.5, 86, 89.5; screenshot each.
  - Expected: matches the script, and the numbers shown equal the Task 1 console table.
  - Then seek 49 → 40. Expected: the numeral shows 200 again and the bots are back in their groups.
- [ ] **Step 4: No commit** (user rule)

---

### Task 5: Reduced motion, phone size, cleanup, docs

**Files:**
- Modify:
  - `GuardView.tsx`, `film.css`
  - `DESIGN.md` ("The guard" section)
- Delete: the v7 code paths and selectors left unused (`gx-*` in `guard.css`)

- [ ] **Step 1: Reduced motion.** Under `prefers-reduced-motion: reduce`, render the 9 shots as a stepped sequence: snap the timeline to each shot's end time as the scroll crosses its band, with a 200 ms opacity crossfade and no camera travel.
- [ ] **Step 2: Phone.** At widths under 600px, the caption band takes the top 26% and `fit` uses `top = 0.26`; captions at 22px.
- [ ] **Step 3: Remove v7 leftovers;** rewrite DESIGN.md's "The guard" section to describe the film (direction A, 9 shots, data-driven figures, honesty labels).
- [ ] **Step 4: Verify.**
  - Run `npx tsc --noEmit && npm run build`. Expected: no errors.
  - Emulate reduced motion in the pane and seek through all 9 bands. Expected: 9 end frames, no travel.
- [ ] **Step 5: No commit** (user rule)

---

### Task 6: Full verification

- [ ] **Step 1: Desktop frames.** At 1440×900, the 27 frames (start, middle, end of each shot) via `__guardSeek`. Expected: all match the script, with no overlap.
- [ ] **Step 2: Phone frames.** At 375×812 (pane mobile preset), the same 27 frames. Expected: captions on screen, the framed object visible.
- [ ] **Step 3: Numbers.** Every figure visible across those frames equals the Task 1 console table.
- [ ] **Step 4: Report** what couldn't be checked (full-speed motion in the throttled pane).
