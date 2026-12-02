# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Three audiences for the MVP, weighted equally:

- **Hackathon jury** (Artefact Adopt AI Hackathon, Grand Palais, Challenge 4). They see the product in a short live demo that follows the pitch, and must leave convinced that each mechanism works on real evidence.
- **Fact-checkers and journalists** working on French disinformation. Their job is to see how a story changed as it moved between platforms: where the claim started, which article or channel it came from, the moment the context got cropped out, and who pushed it.
- **Everyday citizens, especially young people, playing Vigie Switchboard.** For them it is a quick daily ritual on the metro, not unpaid fact-checking homework. They pick everyday topics (transit, health, sports) and are never asked for their politics.

Future audiences of the full platform (named in the pitch, not served by the MVP): mayors and town halls, local and regional newsrooms, neighborhood WhatsApp and Telegram groups, and state agencies such as VIGINUM.

## Product Purpose

Telling people what is true after a rumor has peaked loses the race against the clock and drags you into political arguments. Narrative Observatory France instead **maps how a story changes as it moves from one platform to another, without ever asking an AI or a citizen to judge political truth.**

The system has three parts that work together:

1. **The Observatory** maps rumor cascades. The pipeline drafts the map, and gray-zone links (where a model would be only 60–70% sure) need human checks.
2. **Vigie Switchboard** is a 90-second daily game, somewhere between Wordle and Papers, Please, that gets real humans to check those uncertain links.
3. **The Vigie engine** keeps the human network honest by neutralizing coordinated fake accounts mathematically, with zero human moderators.

Success means the verified data is usable *before* a rumor blows up, instead of days afterward.

## Positioning

- **Mapping, not judging.** No screen anywhere has a true/false button. The product records relationships between posts (same story, twisted, calls it out, unrelated), never verdicts on political truth.
- **Provenance you can trust.** Every link in a cascade is either verified structural evidence (direct quote, direct citation, Community Note) or explicitly marked as parallel and unverified. The two are never blended.
- **Volume buys nothing.** A link stays locked until enough different profile clusters confirm it, each through a separate branch of the invite network (M1). The threshold is a setting still to be justified with real data, so no screen states a fixed number; the demo simulation happens to use three. Profile clusters group volunteers by an onboarding survey of everyday answers (city, age band, type of work, when they play, two interests), the way a streaming service groups viewers; never politics. Profiles say who is *different*; invites and voting behaviour say who is *separate*, so faking a profile buys nothing.
- **Coordination collapses to one voice** (M2). Accounts that are invited together or click in lockstep count as a single voice without being banned. Honest bursts are not punished: 8 Lyon teachers reporting together count as one city voice, keep full trust, and the alert still goes through once Paris and Bordeaux confirm.
- **Blind bots expose themselves** (M3). Harmless, absurd decoy stories (for example, a made-up biometric surcharge on regional TER tickets) are mixed into every queue. Humans flag them and keep their influence. Bots that auto-confirm them lose 90% of their weight.
- **Demo proof point:** 200 attacker accounts, entering through three bought invites in a Bordeaux association and claiming profiles all over France, push a public post on X telling Lyon not to drink its tap water (an invented twist of a one-street, one-day pipe-work notice). Naive click-counting labels it as repeating an official notice; Vigie holds it and records the twist once three profile clusters from separate invite branches agree (Lyon teachers, then Paris students, then Bordeaux).

## Operating Context

- **Live demo** in front of the jury, run locally (`cd viewer && npm run dev`, `http://localhost:5173/`) with no backend. The demo follows the pitch: the threat → the Observatory (all 11 cases, then one case) → the Switchboard game → the Vigie attack replay → the roadmap.
- **Hero case:** `fr-006`, "Valdaï : communiqué Telegram MoD → X". A Russian Ministry of Defense Telegram post jumped onto X in France with its original source stripped away. Case study: `docs/case-study-fr-006.md`.
- **Observatory surfaces:** Universe (all 11 cases together, to spot shared accounts and domains; Free Canvas, Timeline and Virality modes) and Case View (one case's chain of evidence, assembled step by step).
- **Switchboard loop:** a player gets one suspected rumor case with 5 uncertain links. For each link they compare two posts side by side and stamp what happened between them: Same Story, Twisted (then tap the exact words that got twisted), Calls It Out, or Unrelated (snipping a bad AI match). After each stamp the rumor graph pins itself together on screen. After 5 links the shift ends with their rank, a bell curve comparing their play to everyone else's today, and a receipt showing how many real readers their work helped clarify. Players have a press-pass profile with an operator ID and unlockable stamps.
- **Vigie surfaces:** Network and Network v2 replay the attack under bridging (k=3) versus naive quorum.
- Data comes from the Python collector (`collector/`) and the Vigie engine (`vigie/`). Both export static JSON to `viewer/public/`.

## Capabilities and Constraints

**Built and shown live** (the pitch says "everything we show live is built and working right now"):

- 11 traced French cases in the Observatory (Universe and Case View).
- The Vigie engine stopping 200 coordinated attackers (M1, M2, M3), with bridging and naive replays.
- The playable Switchboard game with all four stamps, word tapping, the bell curve, the receipt, and topic preferences.

**Gaps between the pitch and the code (decide before the demo):**

- The pitch says the pipeline drafts links by "combining explicit links with multilingual AI reranking". The collector currently builds only deterministic explicit links (every exported confidence is `1.0`), and `docs/STATE_REPORT.md` lists ML/embedding tracking as unimplemented. Either build it, or present AI reranking as next step.
- The Switchboard shift content appears to be hand-authored demo data (`viewer/src/switchboard/data.ts`), not uncertain links drawn from the pipeline. Taps do not yet feed labels back to a model.
- The pitch says Vigie was "stress-tested with 300 volunteers across five French cities". The 300 sentinels are a **synthetic simulation** (`"synthetic": true`), not real volunteers, and must be presented that way.

**Full platform, not in the MVP** (never imply it is running): Météo Narrative (a territorial "weather map" of France that tracks rumor acceleration the way epidemiologists track a virus, flags known foreign networks such as Portal Kombat, and keeps small failed hoaxes hidden so they get no free publicity); a tipline bot for WhatsApp and Telegram groups; a browser extension; a one-click printable bulletin with a QR code for town halls and newsrooms; STIX 2.1 / DISARM export for VIGINUM; 24/7 live feeds including short-form video; live paste-any-link tracing; and a pilot with town halls and regional newsrooms. The six-month roadmap covers the live feeds, paste-any-link tracing and the first pilot.

**Technical and ethical constraints:**

- Client-side React 18, TypeScript, Vite, Tailwind v4 and `@xyflow/react`. Static JSON only, with no API.
- Interface copy is **English**. Source content (posts, articles, notes) stays in its original French.
- Terminology to preserve: case IDs `fr-001` to `fr-011`; edge labels `CITED IN NOTE` and `PARALLEL TOPIC · UNVERIFIED`; Vigie mechanics M1, M2, M3; "bridging (k=3)" vs. "naive quorum"; the four stamps Same Story, Twisted, Calls It Out, Unrelated; Universe, Case View, Switchboard, Vigie, Météo Narrative.
- Pseudonymisation is mandatory for real data: accounts under 10,000 followers appear only as per-case aliases (`Compte X #1`, …), with `@handle` mentions scrubbed. No UI may reintroduce real handles.
- Vigie scores manipulation *techniques*, never truth claims or individuals. Public records never expose `profile` or `is_canary`.
- Never collect or display players' political views.

## Brand Commitments

- Product name: Narrative Observatory France. Team MX7. Engine: Vigie. Game: Vigie Switchboard. Future map: Météo Narrative.
- Voice: editorial and evidence-first. State what is verified, label what is not, and be openly transparent about what runs today versus what comes next.
- Closing line of the pitch: lies spread at machine speed while institutions react at committee speed. The product doesn't tell citizens what to believe; it gives them a 90-second switchboard to trace how a story was twisted and helps stop it before it takes over the conversation.

## Evidence on Hand

- 11 verified, pseudonymised French cases: `viewer/public/exports/fr-001.graph.json` to `fr-011.graph.json`, with 35 UI-referenced thumbnails in `viewer/public/media/`.
- Deterministic Vigie demo runs (`seed=42`, hero `fr-006`): `viewer/public/vigie/demo_run.json` (bridging) and `demo_run_naive.json`. The red-team story (the Lyon tap-water message), its honest counterpart `sig_water_twist`, the synthetic onboarding surveys and the decoy (TER biometric surcharge) are defined in `vigie/scenario.py` and `vigie/config.yaml`.
- Threat context from the pitch. These figures were supplied by the team; confirm the source of each before showing it on screen:
  - France was hit by 152 foreign information manipulation campaigns between 2023 and 2024.
  - In March, VIGINUM documented four separate foreign operations targeting local municipal elections.
  - Fact-checks and X Community Notes typically arrive half a day to two days after a post, once thousands have already seen and shared it.
  - A September 2025 DITP study found that abstract media-literacy teaching does not help people spot manipulation while scrolling.
  - Background video: [Public Sénat report on VIGINUM's warning](https://www.youtube.com/watch?v=b5xCzBRecAA).
- Absent, and must not be fabricated: real sentinel or player users, player counts, real "readers helped" figures, testimonials, partner newsrooms, or town-hall pilots.

## Product Principles

1. **Map the twist, never judge the truth.** Show how a story changed between posts; never ask anyone, human or AI, for a true/false verdict on politics.
2. **Verified and unverified never look the same.** The visual difference between a proven link and a parallel or uncertain one is part of the evidence.
3. **Show the mechanism, not just the verdict.** Every release or block should be traceable to the communities, clusters or canaries that caused it.
4. **A ritual, not homework.** Citizen participation must fit in 90 seconds and feel rewarding in itself.
5. **Real evidence, honestly labeled.** Use the real cases, mark synthetic data as synthetic, separate built from roadmap, and never fabricate proof.
6. **Protect people.** Pseudonymise by default, judge techniques rather than individuals, and never ask for politics.
