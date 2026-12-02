# The guard: the script

Status: approved · 2026-12-01 · **runtime: 90 seconds** · captions revised the same day (see "Captions, as shipped": they replace every Caption line below)

Draft 3 keeps draft 2's story (the AI's doubt, profile groups, the heist) and cuts it to 90 seconds of scrolling for the live demo: 9 shots, each opening on what the last one ended on.

## Why this exists

Every animated version of The guard so far animated the same four captions ("This is a stamp. Now, 200 fake accounts. Then we lay a trap. Three cities agree."). Each scene was a definition, nobody was at stake, and nothing would have gone wrong without Vigie. This script replaces it first; design and motion come after it is approved.

## Goals, non-goals, anti-goals

- **Goal.** In 90 seconds, a jury member with no vocabulary follows a heist from the attacker's side and can retell:
  - the AI proposes a link, and when it is unsure, people decide;
  - fake accounts collapse into one voice;
  - the decoy exposes them;
  - a link needs three groups of people who look nothing alike.
- **Goal.** Not rushed. Fewer ideas instead of faster ones; every shot is caused by the one before ("but" or "so", never "and then").
- **Non-goal.** Engine internals (Louvain, k-means, Jaccard, matching).
- **Anti-goal.** A true/false verdict, a how-to for attackers, or a figure the data didn't produce.

## Constraints

- No true/false key anywhere. People say how the second post relates to the first: Same story, Twisted, Calls it out, Unrelated.
- Interface copy in English; the notice and the message in French.
- The notice and the message are invented: no real water company, town hall or prefecture name, logo or layout.
- **Sources of numbers:**
  - The AI figure is real (`viewer/public/ai/ai_atlas.json`, 11 real cases).
  - Volunteers, bots and votes are simulated (`viewer/public/vigie/demo_run*.json`, seed 42) and labelled so.
  - There are no wall-clock times.
  - The invented water pair never gets a confidence percentage.
- Colour: red only for the twisted words and the Twisted link. Bleu France for Vigie.
- **Pacing:**
  - Each shot has at most two short caption sentences; Vigie's lines are two to four words.
  - The three walls each keep a short held beat: 200 → 1, ×0.1, and the link turning red.

## Approaches considered

- Point of view (chosen **C**): A · follow the hoax; B · follow one volunteer; **C · follow the attacker, as a heist**, where each move hits a wall.
- Payload (chosen **tap water**): €80 cash machine limit; Navigo hike; Bac leak; **tap water in Lyon**, the most familiar format with the clearest consequence on screen.
- Length (chosen **90 s**): draft 2 ran four to five minutes; a one-minute cut had to drop the decoy and every supporting detail. 90 seconds keeps all three mechanisms and the AI's figure.

## The script

Times are scroll positions at a steady presenter's pace. **Picture** is what's on screen, **Caption** what's written, **Vigie** mood · line.

### Hero (before the clock starts)

- Title: Say you wanted Lyon to stop drinking its tap water.
- Sub: A 90-second heist, played on 500 simulated accounts. Scroll to run it.

### 1 · The ending (0–9 s)

- **Picture.**
  - A forwarded message lands in a neighbourhood chat:
    > « URGENT – Ne buvez pas l'eau du robinet à Lyon jusqu'à vendredi. Contamination détectée. Faites passer. »
  - A vote counter beside it bursts up to 12, and a label snaps on: "Repeats an official notice".
  - Below, a water aisle empties.
- **Caption.** A platform that only counts votes believed it after a dozen. By lunch, the water aisle is empty.
- **Vigie.** wary · "That was fast."
- **Hand-off.** The shot rewinds: shelves refill, counter to zero, back to the lone message.

### 2 · The AI's doubt (9–20 s)

- **Picture.**
  - A line reaches out from the message and settles on its source, a plain notice:
    > « Travaux sur canalisation – coupure d'eau rue des Lilas, Lyon 3e, mardi de 9 h à 17 h. À la remise en eau, laissez couler l'eau une minute. »
  - The line goes dashed and grey. A confidence bar below shows three zones (dropped / unsure / automatic), and the marker settles in the middle one, with no number.
  - A small label: "Real data: 155 of the 220 links our AI proposed across 11 real cases land here."
- **Caption.** An AI finds where the message came from, a notice about pipe work on one street. But it can't tell if the message repeats it or twists it, so it asks people.
- **Vigie.** curious · "Not sure."
- **Hand-off.** The pair lifts out and becomes a stamp slip.

### 3 · A person sees it (20–28 s)

- **Picture.**
  - The slip with the game's four keys, and the line "no true / false key".
  - A finger taps the words that changed, and three pairs underline in red:
    - *rue des Lilas* → *Lyon*
    - *mardi de 9 h à 17 h* → *jusqu'à vendredi*
    - *laissez couler l'eau une minute* → *contamination détectée*
- **Caption.** In a 90-second daily game, a volunteer spots it: one street became the whole city, one day became four. Twisted.
- **Vigie.** twisted · "Twisted."
- **Hand-off.** The camera slides from the Twisted key to Same story.

### 4 · The heist begins (28–36 s)

- **Picture.**
  - The Same story key glows.
  - The camera pulls out to 300 volunteer dots. Three dots in a Bordeaux association light up; from them 12, then 200 hollow dots appear, and a numeral counts to 200.
- **Caption.** Now play the attacker. You need them to press Same story, so you buy three invites and grow 200 accounts.
- **Vigie.** wary · "New faces."
- **Hand-off.** All 500 dots start to drift.

### 5 · Look like everyone (36–50 s)

- **Picture.**
  - The 500 dots sort into 8 soft groups with names like "Lyon · 25–34 · education" and "Paris · 18–24 · student".
  - The hollow bots fill in fake surveys and scatter into every group.
  - Then threads draw from every bot back to the same three Bordeaux members, and their votes stack into one spike on a timeline.
  - They slide into one point. Thud. The numeral slams from 200 to 1.
- **Caption.**
  - (first half) People are grouped by an everyday survey, like a streaming service groups viewers, never by politics. A link needs three groups that look nothing alike, so your bots fake 200 different lives.
  - (second half) But a survey is easy to fake; behaviour isn't. Same door, same burst: one voice.
- **Vigie.** wary · "Same door."
- **Held beat** on "1".
- **Hand-off.** The single bot voice sinks into a stream of stamp slips.

### 6 · The decoy (50–58 s)

- **Picture.**
  - The bots confirm every slip that passes, including a dashed one: « Note SNCF : surtaxe biométrique sur les billets TER régionaux ».
  - Honest volunteers snip it as Unrelated.
  - The bots' weight bar drains from 1 to 0.1.
- **Caption.** So they confirm everything, including a story we invented. Real people shrug it off; the bots lose 90% of their weight.
- **Vigie.** noted · "Gotcha."
- **Held beat** on "×0.1".
- **Hand-off.** The stream clears, back to the water pair, now arriving in Lyon.

### 7 · The real consensus (58–72 s)

- **Picture.** One at a time:
  - "Lyon · 25–34 · education": eight teachers stamp Twisted together and fold into one solid voice, solid where the bots were hollow.
  - "Paris · 18–24 · student" lights up.
  - "Bordeaux · 65+ · retired" lights up.

  The three groups connect, and the line between the notice and the message turns solid red: "Twisted".
- **Caption.**
  - (on Lyon) Eight Lyon teachers stamp it together. One voice, full weight: acting together isn't punished.
  - (on the link) Then students in Paris, retirees in Bordeaux. Three groups that look nothing alike: the link is recorded as Twisted.
- **Vigie.** noted · "Three groups."
- **Held beat** on the red link.
- **Hand-off.** The camera pulls back and splits the screen.

### 8 · Two mornings (72–82 s)

- **Picture.** Split screen:
  - left, "Counting votes": "Repeats an official notice", then the empty aisle;
  - right, "Vigie": the message held, the red Twisted link, the aisle still full.
- **Caption.** Same message. Same 200 accounts. One counts votes; the other asks who is different, and who is really separate.

### 9 · End board (82–90 s)

- **Title.** Anyone can fake a crowd. Nobody can fake three different groups of people.
- **Vigie.** inviting.
- **Footer.** The AI figure comes from 11 real cases. Volunteers, accounts and votes are simulated (seed 42). The notice and the message are invented.

## What draft 3 cut, and why

- **The plan card with its checklist, and "get in" as its own act.** The goal and the invites now share shot 4.
- **The Bordeaux irony and the "three groups are mostly bots" reveal.** True, but each needs its own beat.
- **The specialist screen.** It stays in the pitch; the film shows only the game.
- **Separate held beats in the opening.** The opening is one continuous shot.

## Where every number comes from

| On screen | Source |
|---|---|
| 155 of 220 links, 11 real cases, the three confidence zones | Real · `ai_atlas.json` (meta.triageThresholds 0.45 / 0.80, signals[].triageBand) |
| Counting votes believes it after 12 | Simulated · naive run, sig_redteam released with 12 confirmations |
| 300 volunteers, 3 invites → 12 → 200 bots | Simulated · `config.yaml` population |
| 8 groups and their names | Simulated · `demo_run.json` survey_clusters |
| 200 → 1 voice | Simulated · cluster_flagged, capped at 1.0 |
| Weight 1 → 0.1 | Simulated · canary_triggered (200), canary_penalty 0.1 |
| 8 Lyon teachers, then Paris, then Bordeaux | Simulated · sig_water_twist confirmations and release |

## Left to the builder

- The visual world, layout and motion for each shot, starting from the camera prototype (`viewer/public/mocks/guard-camera.html`) for shots 2 to 4.
- How 500 dots sort into groups so it reads in 7 seconds.
- Exact scroll lengths, keeping the timings above at a steady pace and giving each held beat its own stretch.

## Captions, as shipped (revision 1, 2026-12-01)

The user rejected the first captions as poetic and unclear ("Is this poetry? This has to be an explanation"), and asked for more context on how the guard works and why the AI hands links to people. Captions are now plain explanations, each under a step label, and the hero explains the system before the film starts. Pictures and timings are unchanged. Numbers come from the data.

**Hero.** "How Vigie guard stops fake accounts from rewriting our map." Then: "Our AI traces where viral posts come from. When it isn't sure, real people check the link in a quick daily game. Vigie guard makes sure those people are real and different, so a crowd of fake accounts can't vote a rumour onto the map." And: "Scroll to watch one attack fail, step by step. It takes about 90 seconds; the accounts are simulated."

| At | Step label | Caption |
|---|---|---|
| 0 | The rumour | This post on X tells Lyon not to drink its tap water. On a site that just counts votes, 12 fake confirmations are enough to label it as an official notice, and people rush to buy bottled water. |
| 7 | The rumour | Let's rewind and follow the same post through our system, step by step. |
| 9 | Step 1 · The AI finds the source | Our AI reads public posts and web pages, and finds where this post most likely came from: a notice on a website about pipe work on one street in Lyon. |
| 14.5 | Step 1 · The AI finds the source | But it can't tell whether the post repeats the notice or distorts it. When the AI is unsure, it doesn't guess: it sends the pair to people. |
| 20 | Step 2 · People check it | In a 90-second daily game, a volunteer compares the two texts and spots the changes: one street became the whole city, one day became four, "let the water run" became "contamination". They stamp it Twisted. |
| 28 | Step 3 · Someone tries to cheat | Because people's stamps decide what the map shows, an attacker could try to fake them. Here, the attacker wants this pair stamped "Same story", so they buy three invitations and create 200 fake accounts. |
| 36 | Vigie guard · rule 1 of 3 · Different groups must agree | Volunteers are grouped by a short survey: city, age, job, habits, never politics. A link only counts when enough different groups agree. So the attacker gives each of the 200 accounts a different profile, to land in every group. |
| 43 | Vigie guard · rule 2 of 3 · Same entry, one voice | But Vigie guard also checks behaviour. All 200 accounts came in through the same three invitations and voted within seconds of each other, so together they count as one voice, not 200. |
| 50 | Vigie guard · rule 3 of 3 · Decoy stories | A few stories in everyone's queue are fakes we made up. Real people mark them as unrelated. The fake accounts confirm everything without reading, so each one loses 90% of its weight. |
| 58 | The real check | Meanwhile, real volunteers check the same pair. Eight teachers in Lyon stamp it Twisted together: they count as one voice, but keep their full weight. |
| 65 | The real check | Students in Paris and retirees in Bordeaux agree. Now different groups with no shared invitations agree, so the link is recorded: the post twists the notice. |
| 72 | Two outcomes | Same post, same 200 fake accounts. Counting votes labels the rumour as official. Vigie guard holds it back and shows readers exactly how it was twisted. |
| 82 | (end board) | Anyone can fake a crowd. Nobody can fake many different kinds of people. |

**Revision 2 (2026-12-01).** The rumour is a public post on X (author shown as the pseudonym "Compte X #1") and its source a notice on a website, because the tool only reads what is public on the internet (X, Telegram channels, the web); private WhatsApp-style groups are out of scope. The tab and every mention are now "Vigie guard". Shot 8 animates: on the left, "Repeats an official notice" stamps on and the shelves empty; on the right, "Held" and "Twisted" stamp on while the shelves stay full; each side ends on a one-line result.



> 2026-12-02: the shipped captions no longer state a fixed number of groups (the threshold is not yet justified). Draft lines above that say "three groups" are superseded by the table.
