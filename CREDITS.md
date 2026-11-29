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
- **No AI-made pictures.** Sound effects from ElevenLabs are allowed (a
  cost quote to Kelbo first); see Sounds.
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

- **Natural Walnut Veneer** by Jenelle van Heerden. Source:
  <https://polyhaven.com/a/natural_walnut_veneer>. Licence: CC0
  (<https://creativecommons.org/publicdomain/zero/1.0/>). File:
  `public/assets/textures/wood-walnut.jpg` (the walnut stocks). Changes:
  colour photo (2K) evened out to a grey average so the game's theme colour
  tints it, grain contrast raised a little, resized to 1536 px.
- **Cherry Veneer** by Jenelle van Heerden. Source:
  <https://polyhaven.com/a/cherry_veneer>. Licence: CC0
  (<https://creativecommons.org/publicdomain/zero/1.0/>). File:
  `public/assets/textures/wood-hardwood.jpg` (the plain hardwood stocks).
  Changes: as for the walnut.
- The laminated stock's stripes and the carbon barrel's weave are drawn
  in code (`src/three/surfaces.ts`), so they need no credit.

- **Denim Fabric 04** by colormass (photography) and Rico Cilliers
  (processing). Source: <https://polyhaven.com/a/denim_fabric_04>. Licence:
  CC0 (<https://creativecommons.org/publicdomain/zero/1.0/>). File:
  `public/assets/textures/cloth-denim.jpg` (jeans on match day's people).
  Changes: colour photo (1K) turned grey and evened out to an average grey
  so each person's own colour tints it, weave contrast raised, resized to
  512 px.
- **Jersey Melange** by colormass (photography) and Rico Cilliers
  (processing). Source: <https://polyhaven.com/a/jersey_melange>. Licence:
  CC0 (<https://creativecommons.org/publicdomain/zero/1.0/>). File:
  `public/assets/textures/cloth-cotton.jpg` (shirts, vests and toques on
  match day's people). Changes: as for the denim, with the contrast
  lowered instead.

- **Sparse Grass** by Amal Kumar. Source:
  <https://polyhaven.com/a/sparse_grass>. Licence: CC0
  (<https://creativecommons.org/publicdomain/zero/1.0/>). File:
  `public/assets/textures/range-grass.jpg` (the ground, berms and lane on
  the range). Changes: colour photo (2K) turned grey and evened out to an
  average grey so the game's own colours tint it, contrast raised a
  little, resized to 1024 px.
- **Rough Wood** by Rob Tuytel. Source: <https://polyhaven.com/a/rough_wood>.
  Licence: CC0 (<https://creativecommons.org/publicdomain/zero/1.0/>).
  File: `public/assets/textures/range-timber.jpg` (the range's timber:
  the shelter, bench, frames, clubhouse, poles and the Snowfence fences).
  Changes: as for the grass, resized to 512 px.
- **Concrete Floor 02** by Rob Tuytel. Source:
  <https://polyhaven.com/a/concrete_floor_02>. Licence: CC0
  (<https://creativecommons.org/publicdomain/zero/1.0/>). File:
  `public/assets/textures/range-concrete.jpg` (the firing-line pad and
  the proof wall). Changes: as for the grass, contrast lowered, resized
  to 512 px.
- **Rough Linen** by colormass (photography) and Rico Cilliers
  (processing). Source: <https://polyhaven.com/a/rough_linen>. Licence:
  CC0 (<https://creativecommons.org/publicdomain/zero/1.0/>). File:
  `public/assets/textures/range-hessian.jpg` (the sandbags). Changes: a
  corner of the 1K photo, turned grey and evened out, weave contrast
  raised, resized to 256 px.
- **Snow 02** by Rob Tuytel. Source: <https://polyhaven.com/a/snow_02>.
  Licence: CC0 (<https://creativecommons.org/publicdomain/zero/1.0/>).
  File: `public/assets/textures/range-snow.jpg` (the snow at the Snowfence
  Nordic Centre). Changes: the small twigs and marks painted out, turned
  grey and evened out, contrast lowered, resized to 512 px.
- **Red Brick 03** by Rob Tuytel. Source:
  <https://polyhaven.com/a/red_brick_03>. Licence: CC0
  (<https://creativecommons.org/publicdomain/zero/1.0/>). File:
  `public/assets/textures/range-brick.jpg` (the chimneys and kilns at the
  Old Brickyard Range, and its pallets of bricks). Changes: evened out to
  an average grey, keeping a little of the bricks' own colour variation,
  resized to 512 px.
- The evening-up script for all these photos is
  `tools/textures/even.py`. The sky, clouds, fields, grass tufts and
  spruce trees are made in code or in Blender, so they need no credit.

The icons, the target card, `public/favicon.svg` and the home-screen icons
in `public/icons/` (drawn from the favicon) are made for this game, so they
need no credit. So are the checkering and stippling on the stocks, drawn
in code (`src/three/surfaces.ts`), and the flannel checks on match day's
shirts (`src/three/people.ts`).

## 3D models and skies

Made for this game by Longlight Interactive in Blender, from the scripts
in `tools/blender/` (simple shapes only, no outside models), so they need
no outside credit. Listed so we know where they came from. (The rifle's
wood photos are credited above.)

- **Rifle parts kit**: every stock, action, barrel, muzzle device, sight,
  scope and support. File: `public/assets/models/rifle-parts.glb`. Made by
  `tools/blender/rifle_parts.py`.
- **The range**: shelter, bench, proof wall, target frames, steel plates,
  berms, flags and the farmland beyond. File:
  `public/assets/models/range.glb`. Made by `tools/blender/range.py`.
- **The other summer clubs' landmarks**: Windrow Range's hay windrows,
  windsock and wind farm (`public/assets/models/club-windrow.glb`); the
  Old Brickyard Range's clay pit, chimneys, beehive kilns and brick stacks
  (`public/assets/models/club-brickyard.glb`); and the Rail Spur Rifle
  Club's grain elevators, rail line, hopper cars, boxcar and lever-match
  stage (`public/assets/models/club-railspur.glb`). Made by `tools/blender/range.py` (the brick photo
  is credited above).
- **The winter venue** (the Snowfence Nordic Centre): mats, target
  boards, backstop, snow fences, ski trail, timing hut, stand,
  floodlights, flags, spruce woods and drifts. File:
  `public/assets/models/winter.glb`. Made by `tools/blender/winter.py`.
- **Match day's people**: your shooter in each position, Marg the range
  officer, the crowd in six poses, heads, hair, hats, ear muffs, shooting
  glasses, camp chairs, a cooler, a shade canopy and a spotting scope.
  File: `public/assets/models/people.glb`. Made by
  `tools/blender/people.py`. (The fabric photos are credited above.)

The sky, clouds, ground, target rings, the studio in "Look closer" and the
backup wood grain are made in code (`src/three/`) from colour gradients and
simple shapes.

## Sounds

Eight sounds were made for this game with **ElevenLabs Sound Effects**
(model `eleven_text_to_sound_v3`) by Longlight Interactive, from the
prompts below, on a paid ElevenLabs plan, which allows commercial use
(terms: <https://elevenlabs.io/terms-of-use>). Kelbo OK'd ElevenLabs for
this game's audio (28 Nov 2026). Four takes were made of each; the best
one is kept. Changes to every file: trimmed to start on the sound, faded
out, levelled, made mono and saved as 96 kbps MP3.

- **Rifle shot**: "Single sport rifle shot at an outdoor range, sharp crack
  with a short open-air echo". File: `public/assets/audio/shot.mp3`.
- **Paper hit**: "Paper target card punched through, quick crisp paper tick
  with a tiny flutter, close-mic". File: `public/assets/audio/paper.mp3`.
- **Steel plate**: "Steel target plate struck from a distance, bright
  metallic ping that rings and slowly fades, outdoors". File:
  `public/assets/audio/steel.mp3`.
- **Cease-fire whistle**: "Pea whistle, two short sharp blasts outdoors".
  File: `public/assets/audio/whistle.mp3`.
- **Proof shot**: "Heavy muffled boom heard from behind a thick concrete
  wall, deep thud with a short rumble". File: `public/assets/audio/proof.mp3`.
- **Burst**: "Loud muffled metal bang behind a concrete wall, then steel
  pieces clattering onto a workbench". File: `public/assets/audio/burst.mp3`.
- **Prairie wind**: "Gust of wind across open prairie grassland, soft
  rushing whoosh rising and falling, no birds". File:
  `public/assets/audio/wind.mp3`.
- **Crowd**: "Small outdoor crowd cheering and clapping, friendly, a couple
  of whistles, short". File: `public/assets/audio/crowd.mp3`.

The proof stamp and the PA chime are made in code with the browser's Web
Audio API (`src/audio/sound.ts`), which also keeps a code-made version of
every sound above in case a file can't load.

## Code libraries

Built into the game:

- **three.js** by the three.js authors. Source: <https://github.com/mrdoob/three.js>.
  Licence: MIT (<https://github.com/mrdoob/three.js/blob/dev/LICENSE>).
  Draws the 3D rifle and range. Loaded only when a 3D view is shown (not
  in Lite mode). Changes: none.

Tools used only to build and test it (Vite, Vitest, TypeScript) don't ship
in the game.
