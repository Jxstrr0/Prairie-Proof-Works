# The Blender models

The rifle parts, the range, the winter venue and match day's people are modelled by the Python scripts in this
folder, run in Blender with no window. Nothing here ships in the game:
only the `.glb` files the scripts make do, in `public/assets/models/`.

| Script | Makes | What's in it |
| --- | --- | --- |
| `rifle_parts.py` | `rifle-parts.glb` | Every stock, action (one per layout), barrel, muzzle device, sight, scope (and its rings) and support, as separate named pieces. The game puts them together (`src/three/rifle-model.ts`). |
| `range.py` | `range.glb` | The firing-line shelter (doubled beams bolted through the posts, rafters, purlins and a corrugated roof with a gutter, the rules board), bench and stool, hessian sandbags, the board-formed proof wall, paper frames and cards, steel plates hung on chains from A-frame stands, berms, the mown lane, wind flags with guy wires, distance posts, the club's clubhouse and picnic table behind the line, and the farmland beyond (fence, bales, grain bins, a power line, and poplar shelterbelts: the far rows `shelterbelts` and `trunks`, the belts down the sides `sidebelts` and `sidetrunks`). The side berms are a piece of their own too (`sideberms`), so a club can leave them out. |
| `range.py` with a club name | `club-windrow.glb`, `club-brickyard.glb`, `club-railspur.glb` | The other summer clubs' own landmarks (the game adds them to the range on those clubs' match days; see `src/data/clubs.ts`). Windrow: hay raked into windrows, the windsock, a wind farm on the horizon. Old Brickyard: the clay pit round the targets (a shaped heightfield with layered clay faces), the brickworks chimney, beehive kilns with a square stack, pallets of bricks. Rail Spur: the grain elevator (house, cupola, driveway shed, annex, office, spout), an older one behind the club, the main line with six hopper cars, the club's boxcar on its own siding, and the lever-match stage. |
| `winter.py` | `winter.glb` | The Snowfence Nordic Centre: shooting mats, five-circle target boards at 50 m (the piece `targets`), the snow backstop and backboard, slatted snow fences, the ski trail and penalty loop, timing hut, scoreboard, stand, floodlights, wind flags, spruce woods (tiers of drooping boughs with snow on them) and drifts. |
| `people.py` | `people.glb` | Match day's people: a body in each pose (your shooter at the bench, prone and standing, in a shooting vest; Marg in her orange vest with a clipboard, and her right arm on its own; the crowd standing, arms crossed, hands in pockets, holding a coffee, sitting and cheering), the head and face, six hair styles, three hats (ball cap, toque, sun hat), ear muffs and shooting glasses, plus camp chairs, a cooler, a shade canopy and a spotting scope. |
| `common.py` | | Shared shape helpers: outlines pushed out into rounded solids, lathe-turned round parts (with grip ridges if asked), tubes, straps, bevelled boxes, boolean cuts and slicing a piece off a solid (grip caps). |

Everything is made from those simple steps, so there are no outside
models to credit (see `CREDITS.md`; the wood photos the game paints on
the stocks are credited there). Designs are made up: no
real maker's look, model or markings, and targets are plain paper and
steel shapes only.

## Rebuilding the files

You need Blender 4.2 or newer and Node (for `gltfpack`, which squeezes
the files small). From the repo's top folder:

```sh
blender -b -P tools/blender/rifle_parts.py -- /tmp/rifle-raw.glb
npx gltfpack -i /tmp/rifle-raw.glb -o public/assets/models/rifle-parts.glb -cc -kn -km

blender -b -P tools/blender/range.py -- /tmp/range-raw.glb
npx gltfpack -i /tmp/range-raw.glb -o public/assets/models/range.glb -cc -kn -km -vpf -kv -vtf

for club in windrow brickyard railspur; do
  blender -b -P tools/blender/range.py -- /tmp/club-raw.glb $club
  npx gltfpack -i /tmp/club-raw.glb -o public/assets/models/club-$club.glb -cc -kn -km -vpf -kv -vtf
done

blender -b -P tools/blender/winter.py -- /tmp/winter-raw.glb
npx gltfpack -i /tmp/winter-raw.glb -o public/assets/models/winter.glb -cc -kn -km -vpf -kv -vtf

blender -b -P tools/blender/people.py -- /tmp/people-raw.glb
npx gltfpack -i /tmp/people-raw.glb -o public/assets/models/people.glb -cc -kn -km
```

`-kn -km` keep the piece and material names (the game finds parts and
swaps in theme colours by name). `-vpf` keeps the range's (and the
winter venue's) positions exact, because they stretch hundreds of metres
(squeezed, a bolt on the bench would move by most of its own size). `-kv -vtf` keep the venues' texture positions exactly
as made (gltfpack would drop them, since the materials have no pictures
in the file: the game lays its photos on by material name). Then run `npm run check`:
the tests open the files and build every rifle from them.

## Rules the game relies on

- **People are made of metaballs**: soft blobs (eggs for the chest and
  hips, rods for arms and legs) that melt into one smooth body, from the
  same stick-figure joints the game's stand-in figures use (`POSES` in
  `people.py`). The skin is then thinned to a phone-friendly number of
  triangles and cut cleanly where the clothes change (belt, sleeves,
  cuffs, collar, vest bands), so each part gets a material: `shirt`,
  `sleeve` (shirt colour for long sleeves, skin for short), `belt`,
  `pants`, `skin`, and on top `vest`, `stripe`, `jacket` and `pad`. A test
  fails on a name the game doesn't dress (`PERSON_MATERIALS` in
  `src/three/people.ts`). The crowd's gear keeps its Blender colours.
- **Heads go on at an empty.** Each body has an empty named
  `body-<pose>-head` where the game puts the head, hair, hat, muffs and
  glasses (all made around the head's middle, facing forward). Marg's
  right arm (`ro-arm`) has its origin at her shoulder so it can be raised.
- **Your shooter's poses hold the rifle where the game puts it**
  (`rifleAt` in `src/three/match-props.ts`): move one and check the other.

- **Piece names** match the game's ids: stocks, barrels, muzzles and
  supports use the part id (`stock-walnut`), actions are
  `layout-<layout id>`, iron and aperture sights are `<id>-front` and
  `<id>-rear`, scopes are `<id>` plus `<id>-ring`. A test checks every
  part has its piece.
- **Material names** pick the theme colour and finish: `wood`, `walnut`
  (wood photo, clear lacquer, checkering), `laminate` (glued-up sheets
  of light wood and walnut, striped in code), `synthetic` (stippled),
  `carbon` (carbon fibre weave, drawn in code, under a deep clear coat),
  `metal` (follows the finish: blued, oiled, satin or ceramic), `dark`,
  `bright` (polished bolts and triggers), `stainless` (the stainless
  barrel, whatever the finish), `rubber`, `glass` (coated lenses),
  `strap`, `rest`, `paster`, `marks` (white turret lines) and `spacer`
  (the white line behind a butt pad or grip cap). A test fails if the
  file uses a name the game doesn't know (`MATERIAL_NAMES` in
  `src/three/rifle-model.ts`). The colours set in Blender are only for
  previews. The range keeps its Blender colours, except `card`, which the
  game paints with target rings. The winter venue keeps its own too; only
  `lamp` changes, glowing in the dark theme's evening race.
- **The venues' photos follow the material names.** `timber`,
  `timber-light`, `pole`, `bark`, `paint` and `lath` get the weathered
  timber photo, `concrete` the concrete, `sandbag` the hessian, `earth`
  the grass and `snow` the snow (`SCENERY` in `src/three/scenery.ts`).
  Their texture positions are made here at one unit a metre: `part(...,
  uvs=1.0)` presses a photo on each piece from the side it faces most,
  with the grain along its longest side (`box_uvs` in `common.py`), and
  the ground pieces are seen from above (`top_uvs`).
- **Shelterbelt trees are lit as one soft mass.** Their crowns are
  clusters of small balls, but each point's normal leans out from the
  middle of the crown, so they shade like a leafy tree, not a bunch of
  grapes.
- **Painted pieces stay apart.** Snow banks, trails and trees are
  coloured per point. A piece that mixes painted and plain shapes turns
  the plain ones black, so painted shapes get pieces of their own.
- **Where pieces sit** is written at the top of `rifle_parts.py`. The
  top of each action (for rear sights) and the stock thickness (for
  slings) are copied in `rifle-model.ts` (`ACTION_TOP`, `STOCK_DEPTH`);
  change both together.
- **Checkering lines up with the stock outlines.** The panels are drawn
  in code from outlines in `src/three/surfaces.ts` (`PANELS`), in the
  same side-view numbers as the stocks here. Move a stock's grip or
  fore-end and move its panels too.
- **Keep it light for phones.** The rifle kit is cut finer than the
  scenery (`common.SEG = 2` and finer outlines, set in `build()`), since
  "Look closer" shows it full screen: the whole kit is about 200,000
  triangles and 820 KB with the 1.12 parts, and one rifle shows about 25,000 to 35,000. The
  range is about 77,000 (about 650 KB) since the 1.15 detail pass, a quarter
  of it the far shelterbelts, and the winter venue about 39,000 (about 370 KB).
  Each club's own landmarks add 12,000 to 25,000 (130 to 175 KB; the
  Brickyard's pit is most of its share), and only load on that club's
  match days or Calendar card. The crowd's
  bodies are about 3,000 triangles each, your shooter and Marg about
  8,000 (they're closer to the camera), and a head about 1,200. The
  scripts print the counts.
