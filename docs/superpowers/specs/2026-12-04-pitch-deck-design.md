# Pitch deck v2 · 5 minutes · Team MX7

Date: 2026-12-04 · Status: awaiting approval

## Intent

A deck that follows the team's pitch beat by beat and makes the speaker stronger: it shows what the speaker can't say (a number, a motion, the product) and leaves out what they will say. The tone is genuine and simple, never technical on the main slides. The technical defence lives in the appendix, for Q&A.

## Decisions (from the user)

- The demo is a **recorded video of the real app**, not screenshots. Claude records it with a scripted browser at a human pace with a visible cursor, split into clips. Each click plays the next clip, so the speaker controls the pace. Clips can be swapped for a hand recording later.
- Look: **our brand, bolder.** Paper, ink, Barlow Condensed, Bleu France Nono, green only for the Note, red only for the twist. More icons, more motion, and Nono acts on every slide.
- **5 minutes** spoken, Q&A not counted.
- Replaces `viewer/public/deck/index.html` (the old one stays in git).

## Goals / non-goals / anti-goals

- Goals: one idea per slide; every reveal is a click the speaker triggers on a spoken word; Nono's three roles build up one at a time; the close lands in a few huge words.
- Non-goals: no new app features; the appendix reuses the existing technical slides and adds an AI engine slide.
- Anti-goals: the speaker's sentences on the slide; hard words like "debunk" in the script; titles that fade in word by word as decoration (the user disliked this on the old hook); screenshots in the demo; any number not traceable to data or a cited source.

## Script (spoken, conversational; `[click]` = what the speaker advances)

The opening, from the hook to the idea, follows the team's other draft. The demo, Nono, scale and close follow this one. The two are joined with a few bridge lines. It tells the ideal story: the jury sees the deck and the recorded demo, never the live site.

**0:00 · Hook.** "Okay, I want to start with a quick question for all of you. Do you know how long it takes a fact-checker to prove a false story is fake… `[click]` and how many people have already seen it by then?"
*(Pause a second, let people throw out a guess.)*

**0:15 · Problem.** "Okay, almost! The truth is, roughly half of all the views on a piece of misinformation happen in the first 80 minutes. `[click]` Meanwhile, traditional fact-checking takes hours, and sometimes days. Even crowd notes on X show up way too late, and on Instagram or TikTok, here in Europe, there's nothing like them at all. By the time a correction arrives, millions of people have already seen the rumour and moved on."

**0:40 · Step back.** "So how do we fix what current systems get wrong? Well, we decided to take a step back. `[click]` Instead of asking 'how do we prove things false faster?', let's ask: how can regular citizens check a story for themselves, from minute one?"

**0:55 · Idea.** "Because honestly, most viral rumours aren't even 100% made up. They take a real news article, or a real event, and twist it. You can't fact-check the whole internet by hand in an hour. But seeing where a story came from, and what changed on the way? With the AI we have today, that takes minutes. `[click]` So that's what we built. Narrative Observatory France, or Naro, maps how a story changes as it moves across platforms, and lets anyone check it in 90 seconds. Let me show you how it works."

**1:20 · Demo (video).**
1. *Search.* "The other day I was scrolling my feed, and I saw this crazy post, supposedly from Donald Trump: 'WTF is going on with Jensen! And we thought Elon was the horny one?' Almost 25 million views, and no context at all. And I was literally like… wait, what? Did he actually say that? So I go on Naro. I click the search bar, type a simple word, 'Jensen', and there it is, that exact story. I click on it."
2. *What Nono found.* "What loads first is what Nono found: the first step of our AI. On top, the original news sources. At the bottom, the posts. And the AI draws the links between them. Each colour tells you how a post changed the source: told it the same, left something out, exaggerated it, or added something. And this percentage? That's how sure the AI is."
3. *Verified route.* "Now look at this solid line. I click on it, and it's already been verified by 128 citizens. Once a story goes through the AI and through people, Naro builds the full picture: the verified route. `(it plays)` Look how clear it is. The real article where it started, how it moved onto social media, the exact moment someone added that fake Trump screenshot, and what the community concluded. Nobody tells you what to think. You just see the whole journey."
4. *Not made yet.* "Now, what if I want to see the same thing for another story on the same topic? Let's try this one: a letter supposedly written by Nvidia's staff. I open its verified route and… oh. It hasn't been made yet. And that's exactly where you come in. When the AI isn't sure, it doesn't guess. It asks people. `[click → handshake slide]` AI and humans, together." *(Shake hands on stage.)*
5. *The vote.* "So I click 'Help make it', and Naro takes me to a link nobody has checked yet. Here's the source, here's the post. How are they related? I pick an answer, I can add a little explanation if I want, and… submit. That's it. I just added my grain of sand, for everyone."
6. *The map.* "And it's not only about Jensen Huang. Economy, politics, health, tech… every story has its place on this map, and you can see how they connect."

**3:15 · Nono.** "Now, maybe you noticed this little guy during the demo. Say hi to Nono. Nono is here to guide everyone who uses the platform, and Nono has three jobs. `[click]` First, Nono is the AI. It reads the posts and the sources, and suggests those first links you saw. `[click]` Second, Nono is the guard. When accounts team up to cheat the votes, Nono spots them, so a fake crowd can't push a link onto the map. `[click]` And third, Nono goes with you, as a browser extension. Because let's be honest: you don't find rumours on our website. You find them scrolling your feed. `[click → extension slide]` So Nono lights up: 'hey, I know this one.' One click, and right there on the post you see where it started and what changed. And if Nono has never seen it? You send it, and people check it on Naro."

**4:05 · Scale and next.** "Now you might be wondering: okay, but thousands of new stories come out every day. How does this keep up? `[click]` Here's the thing: the AI does the heavy work on every story, and people only step in where the AI isn't sure. Nono keeps the voting honest, without an army of moderators. So going from a few stories to thousands doesn't mean hiring thousands of fact-checkers. It means more citizens, 90 seconds each. `[click → next]` And this is just the start. Next: more sources, more kinds of sources, like newspapers and official websites, and more kinds of content: video, audio, images."

**4:35 · Close.** "And this matters right now. In under five months, France elects a president. And Romania already showed us that an election can be won, and lost, on social media. `[click]` So the question isn't whether rumours will flood 2027. They will. The question is: will anyone see the twist in time? `[click]` With Narrative Observatory France, millions of citizens could. Help us get there before the first round. We're Team MX7. I don't want the elections in my country to be flawed. Do you? Thank you."

If the run-through goes long, cut first: demo clip 6 (the map), then the "And this is just the start" sentence.

## Pitch stance: we sell the vision

The jury sees only the deck and the recorded demo, never the live site, and nobody expects a finished product after two days. So the pitch presents Narrative Observatory France as it will work: the verified route as the result of AI plus readers, Nono with its three jobs (the extension included), every platform. What we don't do is state a fact that is wrong. The demo shows one chosen case with a handful of links, not the whole data set.

Every question this invites has an answer ready in [the Q&A bank](../../pitch/2026-12-04-qa-bank.md), and the appendix slides back up the technical ones.

Kept from the line-by-line check:
- "You can't fact-check the whole internet by hand in an hour" (not "you can't prove it in an hour"). No case-specific figures in the opening; they stay in the Q&A bank.
- "We don't tell you what's true. We show you what changed, and you judge." Neutral wording for the demo stories ("a screenshot of a Trump tweet", "a letter supposedly written by Nvidia's staff").
- Nono the guard stops accounts that team up to cheat the votes, "without an army of moderators".
- The four colours as the app shows them: told the same, something left out, exaggerated, something added.
- The 80 minutes is said for social media in general. Sources: Pfeffer, Matter & Sargsyan, *The Half-Life of a Tweet*, ICWSM 2023 (peer-reviewed; measured on X, median 79.5 min) and Fan 2026 (Cambridge preprint, algorithmic platforms in general).
- Romania stays emotional on purpose; the factual version is in the Q&A bank.
- Jensen is the demo because it's funny, tech, and politically neutral; a sensitive topic would start a debate in the room.

## Slides

| # | Slide | On screen (speaker's words are NOT on it) | Motion |
|---|---|---|---|
| 1 | Hook (the deck opens here, no title slide) | The question big, typed in as it's asked. Click: "…and how many have seen it?" and a live views counter starts climbing behind | counter keeps ticking while the speaker waits |
| 3 | Problem | A clock that sweeps 80 minutes while a views curve races to 50%; click: a fact-check flag far off at "hours… days", and crowd notes marked "too late" on X and absent elsewhere, the line stretching off-screen. Source line | time-lapse, then the long stretch |
| 4 | Step back | "Prove it false faster?" gets struck out; "Check it yourself, from minute one" replaces it. No "a step back" title | strike, swap |
| 5 | Idea | "Where did it come from? What changed?" beside a source → twist → Note route that Nono rides; click: the name and a 90 s ring | route draws, ring fills |
| 6 | Demo | A browser frame almost full-bleed, a small beat chip, and a legend (colours, %) when it's needed. One video clip per click | clip plays, holds on its last frame |
| 7 | Together | Nono's bubble and a human hand meet; "AI + humans, together" | handshake animation |
| 8 | Meet Nono | Big Nono in the centre. Each click, one role flies out and expands: engine (links drawing), guard (shield blocking fake accounts), extension (toolbar) | roles build one by one |
| 9 | Extension | An animated mock X post: Nono lights up in the toolbar, one click, the changed words get underlined in red and the source appears | step by step on click |
| 10 | Scale | AI drafts 300 links → 204 go to people → Nono guard; "15 stories → thousands" with player icons multiplying | flow, then multiply |
| 11 | Next | Three tiles appear: × sources, × kinds of sources, × kinds of data, each with icons | stagger on click |
| 12 | 2027 | Big countdown to the April 2027 first round; Romania 2024 as one marker. Click: "Will anyone see the twist in time?" Click: "Millions could." in Bleu France | words land on cue |
| 13 | Thanks | Nono waving, "Merci", Team MX7 | |
| A0 | Appendix divider | "Under the hood", with an index of A1–A6 so the speaker can jump straight to one | |
| A1 | How we get the data | Public sources → backward to the origin, forward to the shares; X, Telegram and the web today; TikTok, Instagram, YouTube and the press next (official APIs, DSA researcher access) | Q1–Q5 |
| A2 | How the AI links posts | Fingerprint (bge-m3 on Albert) → score (similarity + reranker + time, calibrated) → read (Albert LLM: four kinds of change + the exact words). The 45% and 80% bands: 18 drafted, 204 to people, 78 dropped | Q6, Q7, Q10, Q11 |
| A3 | How good the AI is | ROC-AUC 0.74 vs 0.64 TF-IDF; source found first try 54%, top-5 75%; 81% of pointed words grounded; models agree only 36% on hard cases, which is why people decide | Q8 |
| A4 | How people take part | One link, four answers, 90 s; a three-group agreement; the survey fields (no politics) | Q13–Q16 |
| A5 | Nono guard | The three rules with their thresholds, and the attack test: 200 bots, plain counting released after 12 fakes, the guard released nothing | Q17–Q20 |
| A6 | Architecture, privacy and safety | Engines → static files → site; under 10k followers → alias; no true/false anywhere; next: backend on sovereign hosting, DPIA | Q3, Q21 |

Figures come from `viewer/public/ai/ai_atlas.json` (15 stories, 300 links, 204 gray zone, median Note 13.1 h) and Pfeffer et al. (ICWSM 2023) plus Fan (2026) for the 80 minutes.

## Approaches

1. **Clips per click inside the deck (chosen).** The speaker controls the pace, nothing to alt-tab to, and the deck works offline.
2. A single long video: simpler, but the speaker has to keep up with it.
3. A live demo: most authentic, but risky on stage Wi-Fi, and the user asked for a recording.

The full question bank, with short answers and numbers, is in `docs/pitch/2026-12-04-qa-bank.md`.

## Left to the builder

Exact icons, easing, and the cursor's path in the recording. Recording: Playwright Chromium against the local dev server at 1920×1080, a drawn cursor, WebM clips in `viewer/public/deck/assets/demo/`.

## Honesty note for Q&A

Today the verified route comes from scraped data and the readers' votes are simulated. The pitch shows the verified route as where the AI and the readers end up. The appendix says plainly what is built and what is simulated, so no question catches the team out.
