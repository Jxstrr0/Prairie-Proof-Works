# Prairie Proof Works (PPW): the plan

*Written 28 November 2026 for Kelbo; name and setting picked the same day. Nothing is built yet.*

## 1. The game in one breath

Build a sport rifle part by part, take it to the range and push it until it
fails: the group opens up, the heat string walks the shots off the bull, or
the proof shot bursts the barrel. Tune it, test again, then hand it to your
shooter for a season of matches. Your workshop grows as you win, and every
match counts toward the season's builders' points race.

It's a **build it, break it, tune it** game, like Bump Stop and Burn Rate,
built from scratch (no Prairie Engine Works code, Kelbo, 28 Nov 2026).

## 2. Ground rules for the subject

Guns on a public, all-ages studio site, so the game stays firmly a
**sport and engineering** game:

- **Paper and steel targets only.** No hunting, no animals, no people, no
  combat, nothing that looks like a person or animal on a target.
- **Made-up everything.** No real makers, models or cartridge names. Bores
  are classes (Small bore, Mid bore, Long range), and stats are game
  numbers (accuracy, stiffness, heat, toughness, weight), not real specs.
- **No real gunsmithing or ammo detail.** No loads, powders, measurements
  or how-to. A proof shot is a "proof load ×1.3" slider and a burst, not a
  recipe.
- **Range-safety tone.** Eyes and ears on, cease-fire calls, a range
  officer character. Failures are dramatic but nobody gets hurt (proof
  shots are fired remotely, from behind the wall).

## 2b. Setting

A prairie gun shop, kept vague like Prairie Engine Works: **no named real
places** (no towns, cities or provinces). The world is "the shop", "the
range", "out past the grid roads". Names only go on things you'd see on a
match poster or a sign: tournaments, matches, ranges as venues, sponsors,
rival builders and shooters, all made up (Kelbo, 28 Nov 2026). Money in $.

Note: "Prairie" is already in several studio names (PEW, Frontier Lab,
Season Ticket), so the catalogue's name list should note PPW, and the
nickname "PPW" sits close to "PEW". Kelbo picked it knowing that.

## 3. The loop (2 to 5 minutes)

1. **Build:** pick an action layout, then fill about 9 part slots under the
   class's weight limit and your budget.
2. **Test on the range** (the heart of the game):
   - **Grouping test:** 5 or 10 shots on paper. You see the holes and the
     group size. Barrel quality, stiffness, trigger and bedding drive it.
   - **Heat string:** shots in a row until the zero walks or the action
     jams. Shown as a trace of where each shot landed vs barrel heat.
   - **Proof bench:** raise the proof load until it passes or the barrel
     bursts. Pass and it gets the house proof stamp, which matches require.
   - Later unlocks: **cold chamber** (−30, for biathlon) and the
     **long-range lease** (wind).
3. **Read the report card:** what failed, why, and a hint at which part to
   change. Tune and go again.
4. **Match day:** your shooter takes the rifle through the match. You make
   the calls: hold for a wind lull, rest the barrel between strings, swap a
   part between stages. The sim decides the score, deterministically.

**You build and call, you don't aim.** (A "take the shot yourself" mini
mode could come after 1.0 if Kelbo wants it.)

## 4. The three craft-habit changes

The studio catalogue says a new craft game should change at least two of
PEW and Scrapline's habits (weekly clock, a workshop that grows, rival
shops). This game changes two and keeps one:

| Habit | Here |
| --- | --- |
| Weekly clock | **Swapped for a match calendar.** A season is about 10 dated matches, April to October, plus a winter biathlon. Between matches you get a number of shop days to spend on building and testing. |
| Workshop that grows | **Kept, and tied to the tests.** You start in a one-bay garage with a bench and a 50 m paper lane. Upgrades unlock the heat chamber, the proof bench, the cold chamber, the long-range lease, and finally a machine shop that makes your own barrels. |
| Rival shops | **Swapped for a season points race.** Four other builders field rifles in the same matches. Points by finish; the top builder takes Builder of the Year. No sabotage or poaching, just standings. |

## 5. The content at 1.0

- **Action layouts (about 10):** single-shot falling block, single-shot
  break-open, bolt action (three lengths), lever action, straight-pull
  (biathlon), pump, semi-auto (sport only), and a benchrest special.
- **Part slots (about 9), 5 to 7 options each:** barrel, action, trigger,
  stock, bedding, sights or scope, muzzle, finish, sling or rest.
- **Match types (6):** benchrest (tiny groups), steel silhouettes (knock the
  plates down; plates are shapes, not animals), long range (wind calls),
  speed steel (fast strings, heat), biathlon (cold, ski course between
  stages), and a cowboy-style lever match (fun and fast).
- **Career:** a season calendar, entry fees and purses, a sponsor or two,
  a shooter (one at first, a second later), and an end-of-season review.
  Seasons repeat with harder fields.

## 6. The look and sound

- **Look: "Scoreboard"** since 1.10 (Kelbo, 28 Nov 2026): plum bars,
  coral and canola, rounded cards, LED-block meters with a state word.
  The original look below was "Match book":
- **Look (first): "Match book".** Manila target card, black ring lines, pencil
  notes, glued-on pasters, one target-yellow highlighter (`#FFC629`) for
  the player's own marks and buttons. Light first, with a dark "indoor
  range" mode. Traces always pair a colour with a word. Different from
  every look in the catalogue.
- **Fonts:** Bricolage Grotesque and Red Hat Mono (both OFL, self-hosted),
  unused by any other Longlight game.
- **3D:** three.js. The rifle assembles from part meshes on a turntable,
  then sits on the bench at the range. A Lite mode for slow phones.
- **Sound:** steel ring, paper tear, cease-fire whistle, prairie wind,
  a crowd for match days.

## 7. Assets: CC0 first, CC BY credited

Kelbo's rule (28 Nov 2026): CC0 or CC BY assets where useful, CC BY ones
cited properly.

- **Allowed licences:** CC0, CC BY 3.0 and 4.0. Nothing NC (non-commercial),
  ND (no derivatives), SA, "free for personal use", or unclear. No AI
  pictures (the site swapped those out on 27 Nov).
- **Good sources:** Poly Haven (CC0 HDRIs, textures, models), ambientCG
  (CC0 textures), Kenney (CC0), Quaternius (CC0 models), Freesound (only
  the CC0 and CC BY sounds), OpenGameArt (only CC0 or CC BY entries).
- **Credits:** every asset gets a line in `CREDITS.md`: title, author,
  source link, licence and link, and what was changed. CC BY lines are
  also shown in the game's About screen. A test fails if a file in
  `public/assets/` has no credit line.
- **Rifles and parts:** built in code from simple shapes so they match the
  look and stay made-up; textures from the CC0 sources.
- **Big files** (HDRIs, sound packs) can live in `longlight-assets` under
  `ppw/`, but only once Kelbo OKs that host for this game.

## 8. Tech

- Fresh repo, TypeScript (strict), Vite, three.js from npm, plain DOM UI,
  Vitest. GitHub Pages from Actions, `base: './'`.
- **The sim is pure:** no DOM or three.js in `src/sim/`, seeded random
  streams only, tuning numbers in `src/data/` tables. Failures come from
  the model (heat, stiffness, proof margin), never a plain dice roll.
- **Studio rules:** four-number versions in `VERSION`, phone portrait
  first, no backend, accounts, ads or keys; no analytics but the
  studio's cookieless visit counter (Kelbo, 30 November 2026).
- **Saves:** keys `ppw.*`, IndexedDB `ppw`, caches `ppw-`,
  save code `PPW1:`, rifle build codes `PPWB1:`, backup file
  `prairie-proof-works-backup-YYYY-MM-DD.txt`, `persist()` and a 14-day
  backup reminder. None of these clash with catalogue section 5.

## 9. Staged build (17 small PRs)

Each PR is phone-readable and leaves the game playable.

| PR | What lands |
| --- | --- |
| 0 | `docs/NAMES.md` (shooters, rival builders, match and tournament names, sponsors; no real places) for Kelbo's OK; `CREDITS.md` skeleton. |
| 1 | Repo scaffold: Vite + TS, Pages deploy, check workflow (types, tests, build), `VERSION`, `CLAUDE.md`, phone shell with tabs (Shop, Build, Range, Calendar, Standings), Match book theme and fonts. |
| 2 | Data tables: layouts, part slots and options, bore classes, weight and budget limits, with a test that every option is valid. |
| 3 | Sim core: seeded random streams, the shot model (group size from parts), the heat model. Unit tests. |
| 4 | Build screen: slot picker, stat bars, weight and budget meters, a flat side-view drawing of the rifle that changes with each part. |
| 5 | Range: grouping test, the target with holes, group size, the first report card. |
| 6 | Range: heat string, the walk-and-jam trace. |
| 7 | Range: proof bench, the load slider, the burst, the proof stamp. |
| 8 | 3D: rifle assembled from part meshes, turntable, the range scene with a CC0 sky; Lite mode. |
| 9 | Matches: the six match types in the sim, the in-match calls, the match results card. |
| 10 | Match calendar: season dates, shop days, entry fees and purses. |
| 11 | Points race: four rival builders with their own rifles, standings, Builder of the Year. |
| 12 | Growing workshop: upgrades that unlock tests and parts, up to the machine shop. |
| 13 | Saves: three slots, IndexedDB, `PPW1:` codes, build codes, backup file, reminder. |
| 14 | Sound: CC0 and CC BY sounds with credits, volume settings, haptics. |
| 15 | Help: first-run tour, glossary, a few short lessons. |
| 16 | Polish and 1.0: accessibility pass, light and dark, offline, release; then add to `projects.json` as hidden and write its catalogue profile. |

## 10. Still to decide (Kelbo)

1. **Repo name.** Suggested `PrairieProofWorks` (matches `BumpStop`,
   `BurnRate`). Kelbo creates it before PR 1.
2. **Web address.** Suggested `proofworks.longlight.games` (easy to read
   and say); `ppw.longlight.games` is the short option. Needs Kelbo's OK
   for the DNS line.
3. **Later:** whether it ever gets a "take the shot yourself" mode, and
   whether big files go in `longlight-assets`.

Settled since (Kelbo, 28 Nov 2026): the repo is `Prairie-Proof-Works`,
the address is `proofworks.longlight.games`, and big files may go in
`longlight-assets` under `ppw/`.

Calls already made (Kelbo, 28 Nov 2026): name Prairie Proof Works (PPW);
no named real places, only made-up tournament, venue and sponsor names;
fresh code; CC0 or cited CC BY assets; keep the growing workshop; match
calendar instead of a weekly clock; points race instead of rival shops.
