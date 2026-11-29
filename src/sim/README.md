# The sim

Everything that decides what happens in the game lives here: shot groups,
barrel heat, proof loads, match scores. The rules for this folder (a test
checks the first three):

- **No DOM and no three.js.** The sim never touches the screen, so it can
  be tested on its own and replayed exactly.
- **No `Math.random()` or `Date.now()`.** Only the seeded random streams,
  so the same seed always gives the same result.
- **No numbers made up inline.** Tuning numbers live in tables in
  `src/data/`.
- Failures come from the model (heat, stiffness, proof margin), never a
  plain dice roll.

| File | What's in it |
| --- | --- |
| `random.ts` | Seeded random streams. Each part of the sim forks its own named stream. |
| `rifle.ts` | A build (layout, bore, a part per slot), adding it up into a finished rifle, and what stops a build going on the range (too heavy, locked, doesn't fit). |
| `report.ts` | Scoring the target card (rings and X count), grading a group, and the report card with a hint at which part to change. |
| `career.ts` | The career: workshop level and upgrades (and how long each test takes at that level), money, the parts you own (bought once, fitted again for free; a burst barrel is scrapped), shop time before the next match, the hired shooter, entry fees, purses, skipping a match (repair jobs pay `SHOP.repairPay` instead, so an empty bank can always recover) and starting the next season. |
| `heat-string.ts` | The heat string: paces, running a string until the zero walks off the bull or the action jams, grades and its report card. |
| `match.ts` | Match day: playing a match stage by stage from the rifle, the shooter, your call and the seeded wind; scoring (rings, plates or time), medals, the results card, and who may enter. |
| `rivals.ts` | The points race: each rival builds a rifle for the match (best parts for the job, within its workshop level and budget, lighter parts if it's too heavy), shoots it through the same match sim, then everyone is placed and given points. The season table and Builder of the Year. |
| `proof.ts` | The proof bench: each rifle's strength (mostly toughness, plus a small fixed per-build metal spread), strain at a load, bursts, the house proof stamp, grades and its report card. |
| `form.ts` | A shooter's form for one match: their skill level at its type and their traits, what those add to skill, and each trait's effect. Rival shooters' form by season. |
| `growth.ts` | Shooter growth: what a finished match adds to the shooter's record (a match at that type, strong-wind stages, lulls, jams and so on), level-ups, traits earned (signature traits in half the time), and what each shooter is working towards. |
| `story.ts` | Who says what between matches: the rival builder closest to you in the finishing order (or the winner of a match you sat out, or the Builder of the Year), and your shooters' story beats (first match, first medal, a five-star level, their third season). Lines picked from a seeded stream. |
| `orders.ts` | Custom orders: the board (two briefs, seeded by season and match), taking one onto the order bench, best test grades for the exact order rifle, the brief as a checklist, handing it over (pay in, its parts out except the starter stock), dropping it, and lapsing once its match is shot. Reputation: stars from points, the bonus for beating a brief's grade, the clubs and bigger briefs at more stars. |
| `design.ts` | Your own designs: their numbers from the material and sliders, making a prototype (money, shop time, a unique id), putting designs on the part list (`registerDesigns`, called whenever a career loads or changes), the catalogue part whose look a design borrows in drawings, 3D and the x-ray (`lookBuild`), each design's track record from range tests and matches (`recordDesignTest`, `recordDesignMatch`, `isProven`), and retiring a design (`retireDesign`, refused while a bench rifle uses it). Rival shops and report card hints never use designs. |
| `licences.ts` | Selling proven designs to the rival shops: which shops would field a design (`interest`, by running their part picks for the matches left), signing a licence (`sellLicence`, a fee up front), and the royalties at each match a shop fields it (`payRoyalties`, called from `finishMatch` and `skipMatch`). Licences end with the season. |
| `range.ts` | Where each shot lands (accuracy, stiffness, heat walk, wind) and barrel heat (builds per shot, halves with rest, jams past the rifle's limit). |

The tuning numbers for `range.ts`, `heat-string.ts`, `proof.ts` and `match.ts` are in `src/data/tuning.ts`; the match types themselves are in `src/data/matches.ts`.
