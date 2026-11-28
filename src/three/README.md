# The 3D

The rifle, the range and the winter venue in 3D, drawn with three.js.
The shapes are modelled in Blender (`tools/blender/`, see its README) and
loaded from three files in `public/assets/models/`. Simple shapes made in code stand in
while those load, or if they can't. This code only downloads when a 3D
view is shown, so Lite mode (Shop tab, Settings) never loads it.

| File | What's in it |
| --- | --- |
| `kit.ts` | Loads the Blender files (`rifle-parts.glb`, `range.glb`, `winter.glb`) once, and hands out copies of their pieces. |
| `rifle-model.ts` | Puts the rifle together from its parts: from the Blender kit (stock, action, barrel, muzzle device, sights, support, each moved into place; stocks and slings stretch to fit the action's length), or from code shapes as a backup. Follows the flat drawing (`src/ui/rifle-drawing.ts`) part for part, so change both together. |
| `turntable.ts` | The Build screen's slowly turning rifle. Drag sideways or use the arrow keys to turn it. Stays still with "reduce motion" on. |
| `range-scene.ts` | The Range screen: the Blender range (shelter, bench, proof wall, paper frames at 50 m, steel plates, berms, flags, farmland), the rifle on the bench (on a sandbag, or standing on its bipod or front rest), and the code-made ground, sky and clouds. Draws once, not every frame, with sun shadows around the bench. Its scenery (`addRangeBackdrop`) is shared with match day. |
| `winter-scene.ts` | The Snowfence Nordic Centre, where the winter biathlon is shot: the Blender venue (mats, five-circle target boards at 50 m, snow fences, ski trail and penalty loop, timing hut, stand, floodlights, spruce woods) under a code-made winter sky. A daytime race in the light theme, an evening race under the floodlights in the dark one. `addWinterBackdrop` gives the venue alone, for views that draw their own things on it (same axes as the range; the target boards are the piece named `targets`); `mountWinterScene` is the Calendar's venue picture, with your rifle on the middle mat. |
| `match-scene.ts` | Match day on the Calendar: the range from beside the line while you make your call, gliding to just behind your shooter while the stage is shot, with a spotting-scope close-up of the targets in the top corner. Draws only while something moves, then stops. With "reduce motion" on it never moves: it stays behind the shooter and each shot's result just appears. |
| `match-props.ts` | What moves on match day, all made in code: your shooter (highlighter cap, eyes and ears) at the bench, prone on a mat or standing; Marg the range officer, who raises an arm for her calls; the crowd behind the rope, who hop and cheer; wind flags that blow as hard as the stage's wind; and the stage's targets (plain circle, square or diamond plates that fall or swing, or a paper card that shows the holes). No clock or page here, so the tests run it. |
| `stage.ts` | What every 3D view shares: the canvas, sizing, soft room reflections for metal and glass, colours from the theme, and freeing old views so a phone doesn't run out. |

Colours for the rifle come from the CSS variables in
`src/styles/theme.css` (`--wood`, `--metal` and so on), so a theme switch
repaints it; the Blender material names say which colour goes where. The
wood grain is a small picture drawn in code. The range's own colours are
set in `tools/blender/range.py`.
