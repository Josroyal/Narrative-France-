---
name: Narrative Observatory France
description: A line diagram of how a story travels between platforms, stop by stop.
colors:
  ground: "#FFFFFF"
  rail: "#F4F4F2"
  band: "#F6F6F3"
  ink: "#1C1C1C"
  mute: "#5E5E5E"
  rule: "#DEDED9"
  guide: "#ECECE8"
  spread: "#9C9C97"
  note: "#12925F"
  note-text: "#0E7C55"
  cut: "#D7261E"
  kept: "#FFE58A"
typography:
  display:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "30px"
    fontWeight: 700
    lineHeight: 1.05
  headline:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1
  sign:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.02em"
  figure:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "30px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  title:
    fontFamily: "Barlow, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.1
  body:
    fontFamily: "Barlow, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.4
  quote:
    fontFamily: "Barlow, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Barlow, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.3
  pixel-display:
    fontFamily: "Press Start 2P, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
  pixel-body:
    fontFamily: "Pixelify Sans, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.35
rounded:
  sign: "4px"
  card: "8px"
  sheet: "10px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  line-sign:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    typography: "{typography.sign}"
    rounded: "{rounded.sign}"
    padding: "0 9px"
  line-sign-note:
    backgroundColor: "{colors.note}"
    textColor: "{colors.ground}"
    typography: "{typography.sign}"
    rounded: "{rounded.sign}"
    padding: "0 9px"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    rounded: "{rounded.sign}"
    padding: "0 12px"
  button-secondary:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sign}"
    padding: "0 12px"
  post-card:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "9px 11px"
  station-sheet:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    padding: "12px 16px"
  time-pill:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    typography: "{typography.sign}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
---

# Design System: Narrative Observatory France

## Overview

**Creative North Star: "Plan de ligne"**

Every case is drawn as a transit line diagram. Platforms are lines (Telegram, X, Community Note, Press), posts are stations, and the story is a passenger that rides from the first record to the Community Note. The reader follows one route and sees where the story changed trains, how long each leg took, and where context was cut on a transfer. The look is borrowed from public wayfinding: plain white, black lines, condensed signage, and color reserved for the two things a rider must notice.

The map is the interface. Cards stand on stems above their stations; clicking one lifts it off the map into a sheet you can step through stop by stop. Nothing slides in from the side of the screen.

This system replaces "The Evidence Desk" (warm paper, Newsreader serif, cobalt/crimson/amber marks), which read as a generic AI-made editorial layout, and the earlier dark navy "intel dashboard". Both are anti-references.

**Key Characteristics:**
- White ground, black lines, condensed signage (Barlow Condensed) over a plain grotesk (Barlow).
- Color is meaning only: green = the Community Note, red = the context cut. Everything else is ink and grey.
- Real images on the cards wherever the case has them; posts are shown as recognizable post cards, not abstract boxes.
- Motion explains the journey: a story token travels the route on a timeline the reader can replay and scrub.
- Switchboard keeps its own 8-bit world.

## Colors

### Lines and ground
- **Ground** (ground): every surface.
- **Rail** (rail): toolbars, the route strip in sheets, reply bubbles, image placeholders.
- **Band** (band): alternate-day bands on time axes.
- **Ink** (ink): platform lines, station rings, text, primary buttons, line signs.
- **Mute** (mute): secondary text, axis labels. Passes AA on ground and rail.
- **Rule** (rule) and **Guide** (guide): dividers and the faint lane guides behind the lines.
- **Spread** (spread): reaction fans (quotes, replies, shares). Thin and grey so they never compete with the route.

### The two signal colors
- **Note Green** (note, text variant note-text): the Community Note line, its stations, its sheets, and the dotted "cited by the Note" links.
- **Cut Red** (cut): the context cut on a transfer, its sign, and claims that are not in the original record.
- **Kept Yellow** (kept): a highlighter for words that survived a transfer, used only inside the comparison.

### Named Rules
**The Two Signals Rule.** Only two colors carry meaning on the map: green for the Community Note and red for a context cut. Platforms are told apart by line signs, never by color.

**The No-Verdict Rule.** Red marks what changed between a record and a claim ("not in the ministry report"), never "false". Green marks the Note's presence, never "true". There is no true/false control anywhere.

**The No-Glow Rule.** No colored glows, gradients or translucent glass.

## Typography

**Signage Font:** Barlow Condensed (600–700)
**Body Font:** Barlow (400–700)
**Game Fonts:** Press Start 2P and Pixelify Sans (Switchboard only)

**Character:** Transit signage. Condensed caps name lines, times and figures; the plain grotesk carries post text and explanations. Post text stays in its original language, with a translation underneath when needed.

### Hierarchy
- **Display** (Barlow Condensed 700, 30px): the case title.
- **Headline** (Barlow Condensed 700, 26px): the name at the top of a sheet.
- **Sign** (Barlow Condensed 600, 15px, slight tracking): line signs (TELEGRAM, X, NOTE, PRESS), times, journey-time pills.
- **Figure** (Barlow Condensed 700, 30px, tabular): metrics in sheets (likes, views, hours).
- **Title** (Barlow 700, 15px): author names on cards.
- **Body** (Barlow 400, 14.5–15px): card text, clamped to 2–4 lines on the map.
- **Quote** (Barlow 400, 17px, 1.45): full post text in a sheet.
- **Label** (Barlow 500, 13px): legend, meta, captions.

### Named Rules
**The 11px Floor Rule.** No text below 11px at its rendered size, including inside the scaled map.

## Layout

The global header is one row: product mark, surface tabs (ink fill for the active one), and the view's own control on the right (the case picker in Case View). Case View gives the whole width to the map: a title row with the journey time, a toolbar (replay, pause, scrubber, inline legend), then the map.

The Observatory opens on its home (ObservatoryHome), where the question (large, up to 82px), the search, the hot strip and the category line fill exactly the first screen, spread over the window's height; the selected category's topics start just below the fold. Every story card, in the strip and in the topic grid, is the same height. One centred question, "What story are you following?", over a big pill search with Vigie inside it, watching what is typed; matching stories drop down with their picture, title, views and time to Note, and Enter opens the first. Under it, "Hot right now" (flame icon): the five most-seen stories as post cards (picture, flames for the top three, title, views, time to Note) sliding endlessly and slowly to the left (70 s per loop, edges faded); pointing at or focusing the strip holds it still, and under reduced motion the cards simply sit in a row. Under that, "Browse by category" draws the categories as stations on one solid transit line (Politics, Economy, Health, Science, Climate, Tech, Sport, Art & culture), each with its icon and topic count; on arrival the line draws itself and its stations pop in one after another, the page's one authored moment. One station is always selected (Politics on arrival, so readers see that the stations can be picked); picking another fills it and opens that category's topics under the line, rising in one after another: Politics lists the traced stories as post cards that open in the Observatory; the other categories show sample topics (title, date, the platforms it crossed, a quiet stand-in picture with the category icon) under the line "Sample topics: this category's stories are still being collected", and they do not open anything. Sample topics live in observatory/categories.ts, to be replaced by real data. Inside the Observatory the left column lists the topics of the category the reader came through, under its name and icon ("Politics" today), newest first, each with its picture, date, views and a Context cut tag. "All topics" at the top of that column returns home with the same category selected. Story numbers (001…011) are never shown to readers: stories are named by their title and picture everywhere, including the map's pins, search and cards. The Observatory tab merges Map and Cases into one surface (Map and Cases stay for now and will be removed). A top bar holds the map's own search (stories, sources, public accounts), with the map's "How to read this" and "What the shapes mean" beside it while the map is shown; when a story is open, "Back to the map" replaces the Observatory name and the story's own help and legend sit in its toolbar. Left: Hot topics, the stories ordered by how often their spreading post was seen (top three tagged Hot in Bleu France), each with its picture, number, views, time to Note and a red Context cut tag; hovering one lights its pin on the map. Right: the map, unchanged (Network and Vigie AI), until a story is opened from the list, the search, a pin's double-click or a Vigie AI link; the story then shows its existing case view with the Verified route / What Vigie found switch, and opens in whichever reading the reader was using. The map stays mounted while a story is open, so choosing a source or account in the search brings it straight back and focuses it; Esc or Back returns to the map as it was; "All Vigie links on the map" returns to the map in Vigie AI.

Universe is the ecosystem map and the first screen after the landing page: every account and source the collector has seen (exported by `collector/s10_ecosystem.py`), with lines kept for Case View. Each story's crowd sits in a soft shaded area under a pin (photo, number, title); accounts in several stories sit between crowds and draw darker links. Marks: small grey dot = private account (never named), white ring = public account, black disc = posted a noted claim, grey square = press source, green square = source cited by a Community Note, black diamond = Telegram, dashed ring = synthetic. A floating "What the map shows" panel lists findings computed from the data (recurring accounts, Note sources, correction speed, largest audience, context cuts, privacy); clicking one lights those nodes and moves the camera. Clicking a story pin docks its card top right, frames its crowd and draws its route (black chain to the noted post, red cut, green Note links). Network / Timeline moves the same crowds onto a dated strip that fills the height and starts at the earliest story; drag sideways to travel through time. Labels that would collide are hidden in priority order (story titles first). Pins and names counter-scale when the camera pulls back so they never drop below a readable size. The legend doubles as filters (public, private, sources, synthetic), a search box jumps to a story, source or public account, and the findings panel collapses to its title. Synthetic accounts are small hollow dots, never named, and never count in the findings. On arrival the crowds gather out of their pins and the hero story's route lights up for a few seconds before the map is handed over.

The landing page is the front door (Persuade mode) and opens the app. It carries the same top bar and surface tabs as every other screen, with no call to action in the hero. Every section is a stop on one black line down the left edge; section names are station signs on that line (no kickers above headings). The hero ("Rumours change as they travel. We follow them.") fills the first screen beside Vigie, which pops up and says "Hi! I'm Vigie. Scroll, I'll show you around."; a quiet "Scroll to see how it works" cue sits at the bottom. From there Vigie guides the reader: every section keeps an empty spot for it (beside a heading, under a story step's text, next to the stamp desk, beside the engine heading, on the closing board), and it glides between them on a low arc, leaning into each move, never covering content, looking at what it shows, with that stop's mood and one-line bubble. It lands on the closing board in white. It reacts when the pointer is on the twisted word, the cut sign, the Note or a call to action. It is never "caught". Order: 1. How it works, "Three parts, one line.": the Observatory station tells case 06 in three scroll steps with the art pinned beside them (on phones, pinned at the top); the Switchboard station has a playable 8-bit stamp desk in the game's own style; the Vigie engine station shows its two machines as two plain cards joined by a "people stamp them" arrow, each with three rules (a small line drawing, a bold title and one sentence) that rise in once: Vigie extension, marked concept and drawn as a browser window (dots, an address bar for x.com · instagram.com · lemonde.fr, and Vigie highlighted in the toolbar beside the extensions icon), "A browser extension: Vigie sits in your toolbar on X, Instagram and news sites." (Recognises, Marks what changed, Asks people) and Vigie guard ("Checks the people, not the story": Separate groups, One voice, Decoys; simulation figures). 2. The map: the real map behind "Open the map", which grows an ink circle into Universe, and "Play today's shift". Posts and titles that are not in English are first shown as written; once the reader scrolls on (into the story step, or past the middle of the screen), the original slides out to the left and the English slides in from the right, then a small tag with a translate glyph and the source language's drawn flag says "Translated from Russian/French". The rules live where they are proven: the solid/dashed key under the case art, the alias note inside the Compte X #1 card, the no-verdict line on the stamp desk. Only real or clearly labelled figures appear; figures hide when their data is missing.

The map is a schematic line diagram, not a scale chart: stations are placed in time order with spacing that grows gently with the gap, and every leg carries a pill with its real duration. Lanes run top to bottom: Telegram, X, Note, Press. Cards stand above their station on a short stem (press cards hang below). Reaction fans hang below an X station to its left. The map scales to the viewport height and scrolls sideways when the route is longer than the screen; during a replay the view follows the token.

## Elevation & Depth

Flat. Cards carry a 1.5px ink border and a soft drop (`0 8px 20px -12px rgba(0,0,0,.25)`); an open sheet lifts higher (`0 30px 60px -28px rgba(0,0,0,.45)`) over an 84% white scrim. Nothing else casts a shadow.

## Shapes

Signs and buttons: 4px corners. Post cards: 8px. Sheets: 10px. Pills: full. Stations are circles (14px radius, 4px ring); the context cut is the only square marker.

## Components

### Line sign
A black (green for NOTE) 4px-cornered tag in sign type at the start of each lane, and at the top of every sheet.

### Station and post card
A ringed circle on the lane; a filled black disc marks the post that carries the Community Note. Its card shows what the post looks like: avatar or alias badge, author, time, clamped text in the original language, the attached image when the case has one, and one metric line. Telegram posts use a chat bubble; press uses a thumbnail beside the headline; the Note card has a green header.

### Station sheet (signature interaction)
Clicking a card or station lifts it off the map (a FLIP from the card's box to the sheet) into a sheet: line sign and time, large image, full text plus translation, metrics as figures that count up, a link to the original, and a **route strip**: the whole journey as a small line diagram with one dot per stop, previous/next buttons and arrow-key stepping. Moving between stops slides the content the way you travel and glides the sheet toward the new stop. Esc or a click on the scrim returns it to its card.

### Transfer view (the context cut)
The cut sign opens a comparison: the original record on the left (translated), the claim on the right (original language). Words that survived are highlighted in Kept Yellow and joined across the gutter by drawn lines; dropped details are struck through in grey; claims that are not in the record get a red underline. A summary row counts kept / dropped / not in the record, and a footer states where the link comes from.

### Story token and playhead
A black dot that rides the route during a replay, with a dashed playhead and a clock on the time axis. When the case has an annotation it carries a label chip that changes at the cut (red) and at the Note (green).

### Reaction fan
Up to five grey alias avatars on thin stems, plus a "+N reactions" pill that opens a sheet of real replies under their aliases.

### Vigie (the guide)
The observatory's character, built in `viewer/src/components/mascot/Vigie.tsx`. A story drawn as a round speech bubble filled with Bleu France (#000091), white pill eyes, and an outline of the same bubble just off behind it: the retelling that never quite lines up with the original. Bleu France is used for Vigie only, as a colour; no Marianne, République Française block or DSFR branding. On dark surfaces it turns white with Bleu France eyes (`tone="light"`).

It is alive, not a sticker: a GSAP rig (body, echo outline, eyes, brows, Note tick) whose eyes follow the pointer or an element it is told to watch, which blinks every few seconds and, in large sizes, glances around when the pointer is still. Moods, one per stage of the story:
- **curious:** head tilt, one eye taller, a hop.
- **twisted:** wide eyes, brows up, the echo tears off in red and shivers. The only place red touches Vigie.
- **following:** squint and lean in; the echo trails behind like motion.
- **noted:** happy arc eyes, the echo snaps back into place with an elastic, a green tick pops. The only place green touches Vigie.
- **inviting:** a small bounce towards the call to action.

Reduced motion keeps the poses and drops the hops, shivers and idle. Beyond the landing: in Case View the story stays a dot travelling the route, and Vigie walks the time axis under it with the playhead, eyes on the dot, narrating each beat in a speech bubble (curious at the start, twisted on the red cut, following on the way, noted at the Note, inviting at the end; scrubbing scrubs its mood and line). In Universe it stands at the bottom of the map and speaks the caption: it looks at the story pin under the pointer and names it, and takes the mood and a one-line reading of the hovered finding (twisted for the cut, noted for Notes). It hops into the ink circle of the hand-off ("Opening the map…") and waits in following on loading screens. Its personality is the reference for the rest of the product: simple geometry, expressive motion that reacts to the reader and the story, never a verdict.

### The guard
Replaces Network and Network v2. Tab and station sign: "Vigie guard". The hero, in the landing's shell, explains the system first ("How Vigie guard stops fake accounts from rewriting our map.", then three plain sentences: the AI traces sources, unsure links go to people, Vigie guard keeps those people real and different) beside a 170px Vigie on a THE DESK stub. Below it, a full-bleed, scroll-driven film of 90 seconds at a steady scroll, built from the approved script (`docs/superpowers/specs/2026-12-01-guard-script-design.md`) on one continuous camera: all nine shots are places on one paper world (the public post on X and the water aisle, the invented notice with the AI's confidence bar, the stamp slip, the crowd field where 500 dots sort into the engine's 8 profile groups, the decoy stream, the Twisted link, the two mornings), and the camera glides, dives and pulls back between them without a cut. Captions sit top left on a paper band, Vigie bottom left with a two-to-four-word line, a giant numeral bottom right for the walls (counts to 200, slams to 1 voice), and a dark "Real data · AI atlas" label for the one real figure (155 of 220 links in the gray zone). Every number is read from `demo_run.json`, `demo_run_naive.json` and `ai_atlas.json` at load; if a file is missing the film says so instead of showing figures. Red appears only on the three twisted edits and the Twisted link; people are solid ink dots, fake accounts hollow ones. The three walls (200 → 1, weight ×0.1, the red link) each get a held beat. Under reduced motion the film steps through each shot's end frame with a short crossfade. A closing board below offers "Play today's shift" and "Open the map". The footer states what is real, simulated (seed 42) and invented.

### Vigie Switchboard
Keeps its 8-bit world (Press Start 2P, Pixelify Sans, square pixel frames, hard offset shadows, emoji pixel icons, all its animations and sounds) on the Paper desk palette: warm paper shades for surfaces (desk #E7E4DB, console #EEECE5, raised #F0EEE8, slips and cards white, a manila #F3EEDF for case folders), ink #1C1C1C for type, frames and the active state, greys #3A3935 / #55534D / #6B6862 for secondary text. Red #E1000F only for “twisted”, green #0E7C55 only for “calls it out”, each with a pale tint (#FCE4E5, #E3F1EA) for backgrounds. Big panels cast a soft #D3CEC2 shadow; only keys, slips and stamps keep the hard ink shadow. Text on ink, red or green fills is paper #F7F6F1. Icons are the game's own 8×8 pixel sprites (`PixelIcon.tsx`), never system emoji. Vigie appears as a pixel sprite (`PixelVigie.tsx`): waving beside the title, perched on the wire between the two posts where it acts out the stamp (nod for same story, wide eyes and a red jittering shadow for twisted, happy eyes and a green tick for calls it out, scissors snipping the thread for unrelated, a squint in red-pen mode), and cheering once the rank stamp lands. On the desk the wire pill between the posts is Vigie's speech bubble (a square pixel tail points at it): it greets each pair, leans over the keys and asks "Twisted?" on hover, says what a stamp means once it lands, adds a combo cheer, shrugs "Most players saw it differently. Still one vote." when the player is out of step, and glances around with a nudge after seven idle seconds. It moves only in whole pixels and stepped frames, and reacts to what was stamped, never to whether a post is true.

## Motion

- **Journey replay:** one GSAP timeline per case, labelled by stop, scrubbable. Legs draw as stroke-dashoffset while the token travels them (power2.inOut); stations pop (back.out), cards rise 14px from their stem (power3.out, 0.45s), images reveal top-down with clip-path, counts tick up. The replay holds about 1.4s on a context cut.
- **Sheets:** open with a 0.42s FLIP (power3.out), close back into the card in 0.3s; stepping between stops is a 0.14s exit and 0.26s enter with 2px blur.
- **Pressables:** scale 0.97 on press, 160ms `cubic-bezier(0.23, 1, 0.32, 1)`; hover effects only under `(hover: hover)`.
- **Reduced motion:** the map appears finished, sheets fade in place, nothing travels.

## Do's and Don'ts

### Do:
- **Do** draw every case as lines and stations on a time-ordered route, with real durations on the legs.
- **Do** show real images and real post text (original language, translated when needed).
- **Do** keep red for the context cut and green for the Community Note, and nothing else.
- **Do** open details on the map itself (station sheets), with stop-by-stop stepping.
- **Do** label anything synthetic as synthetic, and show accounts under 10k followers as aliases.

### Don't:
- **Don't** use the Evidence Desk look (warm paper, Newsreader, cobalt/crimson/amber) or the dark navy dashboard look.
- **Don't** color platforms differently (no purple/blue/orange lines); signs name them.
- **Don't** add a generic side inspector panel with pills and boxed quotes.
- **Don't** use glows, gradients, glass or uppercase mono labels.
- **Don't** pair red and green as false/true, or add any true/false control.
