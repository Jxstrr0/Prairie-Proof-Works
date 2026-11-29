# Data tables

The game's tuning numbers: action layouts, part slots and options, bore
classes, weight and budget limits. All stats are game numbers (accuracy,
stiffness, heat, toughness, weight), never real specifications, and no
part is named after a real maker or model.

| File | What's in it |
| --- | --- |
| `stats.ts` | The six stats (accuracy, stiffness, cooling, toughness, handling, weather). Higher is better; a finished rifle's run 0 to 100. |
| `bores.ts` | Small bore, Mid bore, Long range: weight limits, heat per shot, stress, wind drift, kick, range fees. |
| `layouts.ts` | The ten action layouts and their bare-rifle stats. |
| `parts.ts` | The nine part slots and every option (5 to 7 each). The first option in a slot is the cheap starter part. |
| `matches.ts` | The match types (stages, distances, plate sizes, wind, medal lines, who may enter), including the mixed finals, the calls, and the six shooters. |
| `season.ts` | The Grid Road Series: each match's date, type, range, entry fee and purse, plus shop time (hours per day, shop days between matches, hours per range test at home and away, the proof fees, the machine shop's barrel remake share) and what silver and bronze pay. |
| `rivals.ts` | The points race: the four rival shops (their builder, shooter, style, starting workshop level and rifle budget), points by place, and what each kind of match wants when a rival picks parts. The rival shooters themselves are in `matches.ts`. |
| `growth.ts` | Shooter growth: matches needed for each skill level and what a level adds, the eight traits (what earns each and what it does), each shooter's signature trait, and how fast the rival shooters grow. |
| `story.ts` | The words between matches: each rival builder's lines in the pits (after beating you, losing to you, winning a match you sat out, and at season's end) and each of your shooters' story beats. |
| `clubs.ts` | The four summer clubs' looks in 3D (match day and the Calendar card): Sightline (the home club, the range as it is), Windrow (open fields, windrows, windsock, wind farm), Old Brickyard (the clay pit, chimney and kilns) and Rail Spur (grain elevators, the rail line and cars, a boxcar, the lever-match stage). Each says which `club-*.glb` to add, which shared range pieces to leave out, its clubhouse and lane colours, its land, its Calendar camera and its words for screen readers. `clubFor(range)` finds a match's club by its range name. |
| `looks.ts` | How people look in 3D on match day: each of your shooters (hair, skin, shirt, jeans or work trousers, boots; all wear the shop's yellow cap, a shooting vest, ear muffs and shooting glasses), Marg the range officer, the colours the crowd is dressed from, and where each of the crowd stands. |
| `xray.ts` | The words for the Build screen's X-ray: each part slot's short label on the rifle, and one line on what you're looking at inside, plus lines for particular parts (each bedding, the triggers, scopes and muzzle devices). |
| `orders.ts` | Custom orders: the six walk-in customers and the two clubs, their briefs (bore, layouts, a grouping or heat string grade, weight, stats, a wanted part, the pay, the workshop level and reputation stars it appears at), plus the board size, when orders are due, reputation points for each star, the bonus for beating a brief and the points lost for a late or dropped order. `tests/orders.test.ts` builds a rifle for every brief to check it can be done at its level and pays at least $150 over the parts that leave with it. |
| `design.ts` | Your own parts line (machine shop): for barrels and stocks, the base numbers, the materials (and which catalogue part's look each borrows) and the sliders (what each step adds, its weight and price), plus the tooling fee, prototype hours, the size of the design book and the longest name, and `SELLING` (signing fee, royalty share, most licences out). `tests/design.test.ts` checks no design simply beats the catalogue's best at everything. |
| `wear.ts` | Barrel life: the wear points each barrel takes before it's shot out (and how your own designs work theirs out), wear per shot for each bore class and each kind of shooting (grouping, heat string, proof, match), when a barrel stops being fresh, the accuracy a shot-out barrel loses, and what a re-barrel costs in money and shop hours. `tests/wear.test.ts` checks it. |
| `workshop.ts` | The six workshop levels: cost, what each unlocks (parts, layouts, bores) and its perk for testing (`UNLOCKS`), plus the starting money. |
| `validate.ts` | Checks every table for mistakes. A test runs it, so a bad edit turns the Check run red. |

To add a part, copy one in `parts.ts`, give it a new `id`, and run the
tests. A part only lists the stats it changes.

## Balance notes (1.14)

The 1.14 balance pass came from a bot playing whole three-season careers
(`tests/playtest.test.ts`; run it with `PLAYTEST=1 npx vitest run
tests/playtest.test.ts`). What it found, and what changed:

- **An empty bank was the end.** Spend too much early (easy at the
  opener) and you could never pay another entry fee. Now skipping a match
  pays `SHOP.repairPay` ($150) from repair jobs at the counter, so a skip or
  two always gets you back on the line. It's never as good as a medal.
- **The workshop was out of reach.** Three good seasons only reached the
  heat chamber, while the rivals grow a level for free every few matches,
  so most parts (and three of the four newest) never came up. Upgrades now
  cost $700, $1,200, $1,800, $2,400 and $3,600 (were $1,200 to $6,000), and
  purses are about 15% bigger. A good career now reaches level 3 or 4 by
  season 3 and starts buying the newest parts in seasons 2 and 3.
- **Two calls always won.** Pushing the pace was faster every time, and
  holding for a lull was always better at long range. Now there are two
  lulls a match (`lullsPerMatch`), and a push shakes the hold more
  (`pushWobble` 1.55), so it pays for a fast, steady shooter on big plates
  and costs misses on small ones.
- **Two stocks had no job.** The laminated target stock lost to the
  cheaper benchrest stock everywhere; it's now as accurate (and $20
  cheaper), so it's the pick for long range and all-round target work. The
  biathlon stock was no better than the synthetic one at the biathlon; it's
  now lighter, steadier and more weatherproof.

How a season feels now (the bot, which is a decent player): season 1 is a
learning year (a handful of medals, near the bottom of the points race),
season 2 is in the hunt, and season 3 can win Builder of the Year.
`tests/balance.test.ts` keeps these fixes from being undone by accident.

## Barrel life (1.23)

Every shot wears the barrel (`wear.ts`, `sim/wear.ts`). The numbers came
from the play-test bot, which now wears its barrels too and re-barrels at
three-quarters worn (`PLAYTEST_GROUPS` and `PLAYTEST_STRINGS` set how much
it tests before each match, `PLAYTEST_WEAR=0` turns wear off to compare):

- **A light tester** (one 5-shot group a match) gets two to three seasons
  out of a heavy barrel. Its results were the same as with no wear at all.
- **A keen tester** (three groups and a 20-shot heat string a match) wears
  a barrel out in about a season and re-barrels about once a season
  ($500 or so). Over three seasons that cost it roughly one medal a season
  against the same bot with no wear: testing is worth it, but not
  without thinking.
- Season 1 is still the learning year: the bot can't afford a re-barrel
  until season 2, and a half-worn barrel by then only costs a few points
  of accuracy.
