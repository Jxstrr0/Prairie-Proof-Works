# Prairie Proof Works: credits

Prairie Proof Works is made by Kelbo / Longlight Interactive.

Every picture, sound, texture, model and font in the game that we didn't
make ourselves gets a line here. No exceptions: a test will fail if a file
in `public/assets/` has no line in this file.

## The licence rules

- **Allowed:** CC0 (public domain), CC BY 3.0 and CC BY 4.0. Fonts may also
  use the SIL Open Font License (OFL).
- **Not allowed:** anything NC (non-commercial), ND (no derivatives), SA
  (share-alike), "free for personal use", or with an unclear licence.
- **No AI-made pictures.**
- **CC BY assets must be credited properly:** title, author, a link to where
  it came from, the licence with a link, and what we changed. CC BY lines
  are also shown on the game's About screen.
- CC0 assets don't legally need credit, but we list them anyway so we always
  know where every file came from.

Good places to look: Poly Haven, ambientCG, Kenney and Quaternius (all CC0),
plus Freesound and OpenGameArt (only their CC0 and CC BY entries).

## How to add a line

Copy this and fill it in, under the right heading below:

```
- **Title** by Author. Source: <link>. Licence: CC0 / CC BY 4.0 (<licence link>).
  File: `public/assets/...`. Changes: none / what we changed.
```

## Fonts

Both are self-hosted (bundled into the game from the `@fontsource-variable`
npm packages), so no font is loaded from another site.

- **Bricolage Grotesque** by The Bricolage Grotesque Project Authors
  Source: <https://github.com/ateliertriay/bricolage>.
  Licence: SIL Open Font License 1.1 (<https://openfontlicense.org>).
  Used for headings and text. Changes: none.
- **Red Hat Mono** by The Red Hat Project Authors. Source:
  <https://github.com/RedHatOfficial/RedHatFont>. Licence: SIL Open Font
  License 1.1 (<https://openfontlicense.org>). Used for numbers and pencil
  notes. Changes: none.

## Pictures and textures

*None yet.* The icons, the target card, `public/favicon.svg` and the
home-screen icons in `public/icons/` (drawn from the favicon) are made for
this game, so they need no credit.

## 3D models and skies

*None yet.* The rifles and their parts, the range (bench, roof, wall,
targets, berms) and the sky are all built in code from simple shapes and
colour gradients (`src/three/`), so they need no credit.

## Sounds

None from outside yet. Every sound (shots, paper, steel plates, the
cease-fire whistle, the proof bench, wind, the crowd and the PA chime) is
made in code with the browser's Web Audio API: see `src/audio/sound.ts`.
A recorded sound added later goes in `public/assets/audio/` with a line
here.

## Code libraries

Built into the game:

- **three.js** by the three.js authors. Source: <https://github.com/mrdoob/three.js>.
  Licence: MIT (<https://github.com/mrdoob/three.js/blob/dev/LICENSE>).
  Draws the 3D rifle and range. Loaded only when a 3D view is shown (not
  in Lite mode). Changes: none.

Tools used only to build and test it (Vite, Vitest, TypeScript) don't ship
in the game.
