# Prairie Proof Works

Build a sport rifle part by part, take it to the range and push it until it
fails. Tune it, test again, then hand it to your shooter for a season of
matches. Paper and steel targets only.

Play it at <https://proofworks.longlight.games/>.

A Longlight Interactive game by Kelbo. The plan is in
[`docs/PLAN.md`](docs/PLAN.md), the approved names in
[`docs/NAMES.md`](docs/NAMES.md), and every outside asset in
[`CREDITS.md`](CREDITS.md).

## Editing guide

You can edit most things right in the GitHub app or website.

| To change | Edit |
| --- | --- |
| The version number | `VERSION` (four numbers: Major.Minor.Patch.Build) |
| A tab's heading or text | `src/ui/tabs.ts` |
| Colours (light and dark) | `src/styles/theme.css` |
| Layout and spacing | `src/styles/app.css` |
| A name in the game | `docs/NAMES.md` first, then the code |
| How tests behave (group sizes, heat, proof loads, grades) | `src/data/tuning.ts` |
| The 3D rifle, range and sky | `src/three/` (see its README) |
| Match types, medal lines, shooters and the second shooter (fee, when it opens) | `src/data/matches.ts` |
| Season dates, entry fees, purses and shop time | `src/data/season.ts` |
| Rival shops, how strong they are, points per place | `src/data/rivals.ts` |
| Sponsors, what they pay and what they want first | `src/data/sponsors.ts` |
| Help: the tour, lessons and glossary | `src/data/help.ts` |
| Sounds and buzzes | `src/audio/sound.ts` (recorded files in `public/assets/audio/`, with a code-made recipe as backup) |
| Saves, save codes and backup files | `src/save/` (see its README) |
| Offline play and the "new version" bar | `src/pwa/` (the service worker is built by `vite.config.ts`) |
| The home-screen name and icons | `public/manifest.webmanifest`, `public/icons/` |
| How fast barrels wear, what a worn barrel costs in accuracy, re-barrel prices | `src/data/wear.ts` |
| Rifle logbooks and the wall (how many lines a book keeps, longest name, how many rifles fit on the wall) | `LOGBOOK` in `src/sim/logbook.ts`; the words are in `src/ui/logbook.ts` |
| Workshop upgrade prices and what they do | `src/data/workshop.ts` (test hours and fees in `src/data/season.ts`) |

Every change goes on a branch with a pull request. The **Check** run
(types, tests, build) must be green before it merges. Merging into `main`
puts the game live through the **Deploy** run. When the merge changes
`VERSION`, the **Release** run also publishes a GitHub Release
(`v1.0.0.0` and so on), which is how longlight.games learns the new
version.

## Running it on a computer

You need Node 22. Then:

```
npm install
npm run dev      # a live copy at the address it prints
npm run check    # types, tests and a build: what the Check run does
```
