# The guard: building the 90-second film

Status: draft for review · 2026-12-01

Builds the approved script (`2026-12-01-guard-script-design.md`, 9 shots, 90 seconds) as **direction A, one continuous camera**: the camera move the user liked in `viewer/public/mocks/guard-camera.html`, extended to the whole film.

## Why

The guard has been rebuilt seven times on one thin script. The script is now settled, and the user liked the camera prototype's motion. This build puts the approved script on that camera, replacing GuardView v7 (the 1000×600 panel film) entirely.

## Goals, non-goals, anti-goals

- **Goal.** One scroll-driven film whose shots and captions match the script word for word, at about 90 seconds of steady scrolling, where the camera never cuts.
- **Goal.** Every number on screen is read from the data files at runtime, never typed into the code: `viewer/public/vigie/demo_run.json`, `demo_run_naive.json` and `viewer/public/ai/ai_atlas.json`.
- **Non-goal.** New engine work, a presenter remote, sound, or a mobile-specific layout beyond "it fits and reads".
- **Anti-goals.** Confetti, TRENDING/BUSTED slams, or any true/false wording. A film that only works at one window size. Motion that runs when the reader isn't scrolling, apart from Vigie's idle.

## Constraints

- React 18, TypeScript strict, Vite, GSAP 3.12.5 (already installed). No new dependencies.
- The landing's visual language: the paper palette and Barlow / Barlow Condensed type from `landing.css`, and the Vigie rig (`components/mascot/Vigie.tsx`).
- Colours:
  - Bleu France `#000091` for Vigie.
  - Red `#D7261E` only for the twisted words and the Twisted link.
  - Hollow ink dots for bots, solid ink dots for people.
- The script's honesty labels stay visible: "Real data" on the AI figure, "Simulated" on everything from the Vigie run, "invented" on the notice and the message.
- Under `prefers-reduced-motion`, the film becomes a stepped sequence: each shot's end frame, with crossfades and no camera travel.

## Approach (chosen: A · one continuous camera)

- A · One continuous camera **(chosen)**: the motion carries the story and matches the prototype the user liked.
- B · Split desk (evidence left, crowd right): clearest cause and effect, least wow, closest to the rejected versions.
- C · A phone at the centre: most relatable, but caps the size of the crowd moments.

## Design

### Structure

`GuardView` becomes three parts, in the landing's page shell (`.ld-root`):
1. **The hero**, with the script's title and subtitle and the existing Vigie (170px).
2. **The film**: a tall track with a sticky full-viewport stage. It is full-bleed, unlike v7, which sat in the page column.
3. **The end board**: shot 9 inside the film, then the existing "Play today's shift / Open the map" buttons below it.

### The world and the camera

- **One world.** All 9 shots live on a single world layer with fixed design coordinates (about 4000 × 2400), laid out as places the camera visits:
  - the chat and the aisle;
  - the notice;
  - the slip;
  - the crowd field, where the groups form;
  - the decoy stream;
  - the link.
- **The camera.** It is the transform on the world: `cam(point, zoom)` puts a world point at a screen point, with a fixed origin. This is the method that fixed the prototype. Zoom is computed from the viewport so each framing fits any window size.
- **Screen space.** Things that must not zoom (captions, Vigie and its line, the big numeral, honesty labels) sit in a screen layer above the world. A paper band behind the captions keeps them clear of the world, as in the prototype.

### Timeline and scroll

- One paused GSAP timeline of **90 units** (1 unit = 1 script second). Shot boundaries come from the script's table: 0, 9, 20, 28, 36, 50, 58, 72, 82, 90.
- **Scroll mapping.** The track height maps the 90 units at 0.45 viewport-heights per unit, about 40 viewports in total, tunable in one constant. Scroll progress is smoothed (lerp 0.12 on GSAP's ticker) as in the prototype.
- **Held beats.** These are stretches of timeline where nothing new starts (about 2 units each), at 200 → 1, ×0.1 and the red link.
- **Captions and Vigie.** They come from one shot table (`time`, `caption`, `vigie mood`, `vigie line`), synced on the timeline's update, like the BEATS table in v7.

### The crowd

- **Dots.** 500 SVG circles in one group inside the crowd field: 300 people (solid) and 200 bots (hollow), from `demo_run.json` sentinels. Each has precomputed positions per phase:
  - field;
  - group (laid out by its `survey_cluster`);
  - bots' fake scatter;
  - collapse point.
- **Group names.** They come from `survey_clusters` in the data.
- **Threads.** Lines from each bot to the three Bordeaux members who invited them, found from the run's `vouch_edges` and its entry group.
- **The consensus.** Lyon, Paris and Bordeaux are read from `sig_water_twist`'s release event.

### Data

- **Loading.** A small loader fetches the three JSON files once and derives the film's figures:
  - 155 / 220 and the 0.45 / 0.80 thresholds from the atlas;
  - 12 from the naive run's `sig_redteam` release;
  - 3 → 12 → 200 from the config;
  - group names, the 200 → 1 collapse and ×0.1 from the bridging run;
  - the release groups.
- **Loading state.** While the files load, the stage shows the loading Vigie used elsewhere. If a file fails to load, the film says so plainly instead of showing invented numbers.

### Review hook

In development builds only, `window.__guardSeek(seconds)` jumps the film to a script time. It is used to check frames at every shot boundary in the throttled preview pane.

### Files

- **Rewritten:**
  - `viewer/src/components/guard/GuardView.tsx`: shell, hero, end board.
  - `guard.css`.
- **New:**
  - `viewer/src/components/guard/film/` for the world layout, the camera helper, the shot table, the data loader and the timeline builder, one file each.
- **Updated:**
  - DESIGN.md's "The guard" section.
- **Removed:** the v7 panel-film code and CSS.
- **Unchanged:** `App.tsx` routing and the tab.

## Verification

- `npx tsc --noEmit` and `npm run build` pass.
- Frames captured with the seek hook at each shot's start, middle and end (27 frames) show the script's picture with no overlapping captions, at desktop (1440×900) and phone (375×812) sizes.
- Every number visible in those frames matches the value derived from the data files (a console check prints them).
- The reduced-motion stepped sequence shows all 9 end frames.
- The film can't be judged at full speed in the throttled pane. The user judges the motion, as with the prototype.

## Left to the builder

- Exact world coordinates and the zoom of each framing.
- Eases (house style: strong ease-in-out for camera travel, `power4.in` for slams).
- How the 500 dots lay out inside each group, as long as the groups read in a few seconds.
