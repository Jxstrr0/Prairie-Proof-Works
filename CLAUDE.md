# Notes for Claude

Prairie Proof Works (PPW), a Longlight Interactive game by Kelbo. Build a
sport rifle part by part, break it on the range (grouping test, heat
string, proof bench), tune it, then hand it to your shooter for a season
of matches. The full plan is `docs/PLAN.md`; follow its staged build
(section 9), one small PR at a time.

The studio's shared rules are in Kelbo.Website's
`.github/LONGLIGHT-STUDIO.md` (the studio catalogue). This file adds what
is special to this game.

## Working on this repo

- **Branch, PR, merge.** Never push straight to `main`. Kelbo allows
  Claude to squash-merge its own PRs once the **Check** workflow is green
  (Kelbo, 28 Nov 2026). Never merge someone else's PR on a green check
  alone: tell Kelbo.
- Merging into `main` is the deploy (`.github/workflows/deploy.yml`,
  GitHub Pages from Actions). After merging, the **Deploy** run must go
  green; if it fails, the live game keeps the last good version, so fix it.
- Run `npm run check` (types, tests, build) before pushing.
- Every change to `VERSION` that reaches `main` publishes a GitHub Release
  `v<VERSION>` (`.github/workflows/release.yml`), titled from the merged
  PR's commit. The studio site reads the newest release for its version
  line, so bump `VERSION` in any PR players should hear about.
- Kelbo is a beginner-plus coder, mostly on his phone. Keep PRs small and
  phone-readable, explain changes in plain language, comment anything
  non-obvious. End each task with how to test it on a phone.
- Canadian spelling everywhere (colour, centre, licence as a noun).
- Commits: author `Jxstrr0 <322161611+Jxstrr0@users.noreply.github.com>`.
  Use the name Kelbo only; never his real name or initials.

## The subject: sport and engineering only

Guns on an all-ages studio site, so the game stays firmly a sport and
engineering game:

- **Paper and steel targets only.** No hunting, no animals, no people, no
  combat. Silhouette plates are plain shapes (circles, squares, diamonds).
- **Made-up everything.** No real makers, models, cartridge names, matches,
  trophies or shooters. Bores are classes (Small bore, Mid bore, Long
  range); stats are game numbers, not real specs.
- **No real gunsmithing or ammo detail.** No loads, powders, measurements
  or how-to. A proof shot is a "proof load ×1.3" slider and a burst.
- **Range-safety tone.** Eyes and ears on, cease-fire calls, the range
  officer. Failures are dramatic but nobody gets hurt (proof shots are
  fired remotely, from behind the wall).
- **No real places.** No towns, cities or provinces. The world is "the
  shop", "the range", "out past the grid roads". Money in $.
- **Names:** every person, shop, range, match and sponsor is in
  `docs/NAMES.md` (approved by Kelbo, 28 Nov 2026). A new name goes on that
  list first, for his OK.

## Assets

- Allowed: CC0, CC BY 3.0/4.0, and OFL for fonts. Nothing NC, ND, SA,
  "personal use only" or unclear. No AI-made pictures.
- Every asset gets a line in `CREDITS.md` (title, author, source link,
  licence and link, file path, changes). CC BY lines also show on the
  game's About screen. A test fails if a file in `public/assets/` has no
  line naming it.
- Rifles, parts and the range are modelled in Blender by the scripts in
  `tools/blender/` (simple shapes, no outside models) and saved as
  `public/assets/models/*.glb`; code-made shapes stand in if they can't
  load. Rebuild steps: `tools/blender/README.md`.
- **Audio from ElevenLabs is allowed, but quote the cost to Kelbo first
  and wait for his yes.** Never retry a paid generation in a loop.
- Big files (sound packs, sky images) may go in `longlight-assets` under
  `ppw/` and load from `https://assets.longlight.games/ppw/` (Kelbo, 28 Nov
  2026). Small files stay in `public/assets/`. Either way each file gets
  its `CREDITS.md` line.

## Code

- TypeScript (strict), Vite, plain DOM UI, Vitest. three.js arrives in
  PR 8 (from npm). `base: './'` so links stay relative.
- `src/sim/`: pure. No DOM, no three.js, no `Math.random()` or clock; seeded
  random streams only. A test enforces this. Failures come from the model
  (heat, stiffness, proof margin), never a plain dice roll.
- `src/data/`: every tuning number, in tables.
- `src/ui/`: screens and the phone shell (tabs: Shop, Build, Range,
  Calendar, Standings; `#shop` etc. in the address).
- `src/styles/theme.css`: every colour as a CSS variable. The
  "Scoreboard" look (Kelbo, 28 Nov 2026; it replaced "Match book" in
  1.10): plum top and tab bars (`--bar`) with a coral stripe, coral card
  headings and calls (`--coral`), rounded cards, LED-block meters, and
  the target-yellow `#FFC629` (`--hi`) for the player's own marks and
  buttons. Light is card stock under the plum bars; dark is a plum night
  match. Targets stay manila paper. Meters change colour by state
  (`--ok`, `--close`, `--over`) and always show the word too.
  Colour never carries meaning alone; pair it with a word.
- Fonts: Bricolage Grotesque and Red Hat Mono (OFL), self-hosted through
  the `@fontsource-variable` packages.
- Phone portrait first, down to 360 px wide; visible focus,
  `prefers-reduced-motion`, 44 px touch targets.
- No backend, accounts, ads or keys. No analytics except the cookieless
  Cloudflare Web Analytics beacon at the end of `index.html`, which counts
  visits and load speed like every Longlight game (Kelbo, 30 Nov 2026). It
  shares Scrapline's Web Analytics site; visits are told apart by address.
  No secrets in the repo.
- The built page carries a safety policy (Content-Security-Policy, 1.24.0.3,
  Kelbo 30 Nov 2026): `src/pwa/page-policy.ts`, written into
  `dist/index.html` by a plugin in `vite.config.ts`. The browser refuses
  anything not on it, so a new outside address (the asset host, a font
  host) or a new kind of thing the page loads must be added there in the
  same PR, then played through in `npm run build` + `npm run preview`
  (`npm run dev` has no policy).

## Versions and saves

- Four-number version in `VERSION` (`Major.Minor.Patch.Build`); it shows on
  the Shop screen. `package.json` keeps a three-number version players
  never see.
- Storage names (only ever touch our own): localStorage keys `ppw.*`
  (`ppw.theme`, `ppw.lite` for Lite mode, `ppw.draft` for the rifle
  on the bench, `ppw.slot` for the save slot being played, `ppw.volume` and
  `ppw.haptics` for sound and buzz, `ppw.tour` once the first-run
  tour is seen), IndexedDB `ppw`
  (stores `slots` and `meta`), caches `ppw-<version>` (the service
  worker in `src/pwa/` deletes only old `ppw-` caches), save code `PPW1:`,
  rifle build codes `PPWB1:`, backup file
  `prairie-proof-works-backup-YYYY-MM-DD.txt`, `persist()` and a 14-day
  backup reminder (PR 13).
- Players' save codes are their personal data: decode locally only.

## Web address

`https://proofworks.longlight.games/` (Kelbo, 28 Nov 2026). Its DNS line
is in `longlight-assets` `dns/records.json`; the custom domain is set in
this repo's Settings > Pages. The old `jxstrr0.github.io/Prairie-Proof-Works/`
address forwards there. Saves don't move between addresses on their own:
a player moves one with a save code or backup file.
