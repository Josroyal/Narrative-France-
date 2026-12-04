# Pitch deck v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace `viewer/public/deck/index.html` with the 5-minute pitch deck from the spec, with the demo as recorded video clips of the real app.

**Architecture:** One self-contained HTML deck (fixed 1920×1080 stage, frontend-slides `viewport-base.css`), GSAP from `viewer/vendor/gsap.module.js`, step-by-step reveals driven by a `data-steps` counter per slide. Demo clips are recorded by a Node Playwright script against the Vite dev server and saved as WebM in `viewer/public/deck/assets/demo/`.

**Tech Stack:** HTML/CSS/vanilla JS, GSAP (vendored), Playwright (Chromium, Node) for recording.

**Spec:** `docs/superpowers/specs/2026-12-04-pitch-deck-design.md`

## Global Constraints

- Brand: paper `#F7F6F1`, ink `#1C1C1C`, Bleu France `#000091` for Nono only, red `#D7261E` only for the twist, green `#0E7C55` only for the Note; Barlow / Barlow Condensed.
- Vote colours exactly as `viewer/src/aifield/voteCategories.ts`: Faithful `#3E63B8`, Omission `#7E57A8`, Exaggeration `#9A6A16`, Addition `#2B7C8C`.
- Speaker words never appear as slide text; the script lives in each slide's `.note-src` (notes panel, N key).
- No screenshots in the demo: video only.
- Every reveal advances on → / Space; ← steps back; a slide with steps finishes them before moving on.

## Review Focus

- Pressing → fast during a clip: the next clip starts at once, never two clips playing.
- Going back (←) onto the demo slide: it shows the last clip played, paused on its last frame, not a blank frame.
- A missing clip file: the frame shows the beat label instead of a broken video icon.
- Opening `?slide=N` directly: the slide renders in its first step with no prior state needed.
- A projector at 1280×720 or 4:3: the stage letterboxes and nothing reflows.

---

### Task 1: Record the demo clips

**Files:**
- Create: `scripts/record_demo.mjs` (Playwright; runs against `http://localhost:5173`)
- Create: `viewer/public/deck/assets/demo/01-search.webm` … `06-map.webm`

- [ ] Explore the live app to find the selectors for each beat (search, Jensen case, What Nono found, verified link, Verified route, Nvidia case, Help make it, the vote form, the map).
- [ ] Write the script: 1920×1080 viewport, an injected cursor that follows `mousemove` and pulses on click, human pacing (eased moves of 600–900 ms, typing at 110 ms per key, 1.2–2 s holds).
- [ ] Run it; check: six files exist, each plays, the text is readable in an extracted frame.

### Task 2: Build the deck

**Files:**
- Modify (replace): `viewer/public/deck/index.html`

- [ ] Slides per the spec table: Title, Hook, Problem, Step back, Idea, Demo (6 clips), Together, Meet Nono, Extension, Scale, Next, 2027, Thanks, appendix A0–A6.
- [ ] Step engine: `data-steps="n"` on a slide; `next()` increments the step and dispatches `stepchange`; GSAP handlers per slide id play each step.
- [ ] Demo slide: one `<video>` per clip; step k plays clip k from 0 and pauses the others.

### Task 3: Verify

- [ ] Open the deck in the browser pane at 1920×1080, step through every slide and step, screenshot each; check no overflow or overlap, and the console is clean.
- [ ] Check at a 1280×720 viewport and one phone viewport that the stage letterboxes.
