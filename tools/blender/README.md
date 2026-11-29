# The Blender models

The rifle parts, the range and the winter venue are modelled by the Python scripts in this
folder, run in Blender with no window. Nothing here ships in the game:
only the `.glb` files the scripts make do, in `public/assets/models/`.

| Script | Makes | What's in it |
| --- | --- | --- |
| `rifle_parts.py` | `rifle-parts.glb` | Every stock, action (one per layout), barrel, muzzle device, sight, scope (and its rings) and support, as separate named pieces. The game puts them together (`src/three/rifle-model.ts`). |
| `range.py` | `range.glb` | The firing-line shelter, bench, sandbags, proof wall, paper frames and cards, steel plates on stands, berms, the mown lane, wind flags, distance posts, and the farmland beyond. |
| `winter.py` | `winter.glb` | The Snowfence Nordic Centre: shooting mats, five-circle target boards at 50 m (the piece `targets`), the snow backstop and backboard, slatted snow fences, the ski trail and penalty loop, timing hut, scoreboard, stand, floodlights, wind flags, spruce woods and drifts. |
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
npx gltfpack -i /tmp/range-raw.glb -o public/assets/models/range.glb -cc -kn -km -vpf

blender -b -P tools/blender/winter.py -- /tmp/winter-raw.glb
npx gltfpack -i /tmp/winter-raw.glb -o public/assets/models/winter.glb -cc -kn -km -vpf
```

`-kn -km` keep the piece and material names (the game finds parts and
swaps in theme colours by name). `-vpf` keeps the range's (and the winter venue's) positions
exact, because it stretches hundreds of metres. Then run `npm run check`:
the tests open the files and build every rifle from them.

## Rules the game relies on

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
  range is about 17,000 and the winter venue about 20,000. The scripts
  print the counts.
