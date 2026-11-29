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
| `looks.ts` | How people look in 3D on match day: each of your shooters (hair, skin, shirt, jeans or work trousers, boots; all wear the shop's yellow cap, a shooting vest, ear muffs and shooting glasses), Marg the range officer, the colours the crowd is dressed from, and where each of the crowd stands. |
| `workshop.ts` | The six workshop levels: cost, what each unlocks (parts, layouts, bores) and its perk for testing (`UNLOCKS`), plus the starting money. |
| `validate.ts` | Checks every table for mistakes. A test runs it, so a bad edit turns the Check run red. |

To add a part, copy one in `parts.ts`, give it a new `id`, and run the
tests. A part only lists the stats it changes.
