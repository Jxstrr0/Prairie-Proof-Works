# The 3D

The rifle, the range and the winter venue in 3D, drawn with three.js.
The shapes are modelled in Blender (`tools/blender/`, see its README) and
loaded from the files in `public/assets/models/`. Simple shapes made in code stand in
while those load, or if they can't. This code only downloads when a 3D
view is shown, so Lite mode (Shop tab, Settings) never loads it.

| File | What's in it |
| --- | --- |
| `kit.ts` | Loads the Blender files (`rifle-parts.glb`, `range.glb`, the clubs' `club-*.glb`, `winter.glb`, `people.glb`) once, and hands out copies of their pieces. |
| `rifle-model.ts` | Puts the rifle together from its parts: from the Blender kit (stock, action, barrel, muzzle device, sights, support, each moved into place; stocks and slings stretch to fit the action's length), or from code shapes as a backup. Follows the flat drawing (`src/ui/rifle-drawing.ts`) part for part, so change both together. |
| `turntable.ts` | The Build screen's slowly turning rifle. Drag sideways or use the arrow keys to turn it. Stays still with "reduce motion" on. |
| `range-scene.ts` | The Range screen: the Blender range (shelter, bench, proof wall, paper frames at 50 m, steel plates, berms, flags, clubhouse, farmland and shelterbelts), the rifle on the bench (on a sandbag, or standing on its bipod or front rest), and the code-made ground, grass, sky and clouds. A summer afternoon in the light theme, a summer evening with the sun going down beyond the steel in the dark one. Draws once, not every frame, with sun shadows around the bench. Its scenery (`addRangeBackdrop`) is shared with match day, at whichever summer club the match is (`src/data/clubs.ts`); with `card` set it's the Calendar's picture of that club, its camera placed so the club's landmarks show. |
| `sky.ts` | The open sky over the venues: a dome shaded from horizon haze to deep blue, the sun and its glow, soft fair-weather clouds drawn on canvases, and the same sky turned into reflections for steel, glass and roofs. Each look is a handful of colours (`SkyLook`). |
| `scenery.ts` | What makes the venues look real up close: photos of weathered timber, concrete, hessian, grass, snow and brick laid on the Blender pieces by material name (`SCENERY`), the ground (a grass or snow photo tiled small under a big code-drawn picture of the land: the club's prairie, then fields and grid roads), and a few thousand grass tufts around the firing line and down the lane's edges in one mesh. |
| `winter-scene.ts` | The Snowfence Nordic Centre, where the winter biathlon is shot: the Blender venue (mats, five-circle target boards at 50 m, snow fences, ski trail and penalty loop, timing hut, stand, floodlights, spruce woods) under the code-made sky, with sun shadows round the mats. A daytime race in the light theme, an evening race under the floodlights in the dark one. `addWinterBackdrop` gives the venue alone, for views that draw their own things on it (same axes as the range; the target boards are the piece named `targets`); `mountWinterScene` is the Calendar's venue picture, with your rifle on the middle mat. |
| `match-scene.ts` | Match day on the Calendar: the range from beside the line while you make your call, gliding to just behind your shooter while the stage is shot, with a spotting-scope close-up of the targets in the top corner. Draws only while something moves, then stops. With "reduce motion" on it never moves: it stays behind the shooter and each shot's result just appears. |
| `match-props.ts` | What moves on match day: your shooter at the bench, prone on a mat or standing, with a spotting scope beside them; Marg the range officer, who raises an arm for her calls; the crowd behind the rope, who hop and throw their arms up to cheer, with camp chairs, a cooler and a shade canopy; wind flags that blow as hard as the stage's wind; and the stage's targets (plain circle, square or diamond plates that fall or swing, or a paper card that shows the holes). Simple round figures made in code stand in for the people until `people.glb` loads. No clock or page here, so the tests run it. |
| `people.ts` | Puts match day's people together from `people.glb`: a body in its pose, then a head with hair, a hat, ear muffs and glasses, dressed in a look from `src/data/looks.ts`. Clothes get a fabric photo (heathered cotton or denim twill) or flannel checks drawn in code. Each person is joined into a few meshes with their colours painted on, so a crowd stays cheap to draw on a phone. |
| `surfaces.ts` | The pictures on the rifle's surfaces: the two wood photos (loaded with the parts kit), and the checkering, stippling, laminate stripes and carbon weave, drawn in code. Each wooden stock's checkered panels are outlined in `PANELS`. |
| `inspect.ts` | "Look closer" (the button on the Build screen's turntable): the rifle full screen in a photo studio, with a soft shadow under it. Drag to turn it, pinch to zoom in where you point, two fingers to slide it. Always in the light theme's colours, since it's a photo. Draws only while it moves. |
| `xray.ts` | "X-ray" (the other button on the Build screen's turntable): the rifle full size on a plum screen with a faint grid, its outside a glowing outline and its parts inside in colour. Labels stand off the rifle on thin lines, spread along it so none overlap; tap a label or a part and it lights up in the target yellow (the sheet's card, `src/ui/xray-sheet.ts`, says what's fitted). Drag, pinch and slide like "Look closer"; draws only while it moves. |
| `xray-model.ts` | The x-ray itself, no DOM (the tests build every rifle's). The normal rifle re-dressed: each piece knows its slot (`userData.slot`, set in `rifle-model.ts`) and what it's made of (`userData.mat`). Shells become a see-through glow brightest at the edges, with lines on the sharp edges; polished steel (the bolt, the trigger blade, parted off from the bolt here) and lenses stay solid. The rest of the inside is made in code: the bore, chamber and rifling, the bolt's spring (or a breech block and spring), the trigger housing with its springs, the bedding (pillars, a moulded bed, the floated barrel's gap), and the scope's inner tube, lenses and crosshairs. Colours are `--xray-*` in `theme.css`. |
| `stage.ts` | What every 3D view shares: the canvas, sizing, soft room reflections for metal and glass (or, for the turntable and "Look closer", a photo studio of long soft lights), colours from the theme, and freeing old views so a phone doesn't run out. |

Colours for the rifle come from the CSS variables in
`src/styles/theme.css` (`--wood`, `--metal` and so on), so a theme switch
repaints it; the Blender material names say which colour and finish goes
where (`materials()` in `rifle-model.ts`). The wood is the theme colour
times a wood photo under clear lacquer; blued and oiled steel get a thin
clear coat, satin is bare bright metal, ceramic is a flat coating, bolts
are polished, and lenses have a coloured coating shimmer. The small
grain picture drawn in code stands in until the photos load. A laminated
stock picks its stripe by how far across the stock a point is, so the
flat sides show one sheet and the curves cut through the layers; the
carbon barrel's weave is wrapped round it in whole repeats, so it meets
itself underneath. The range's
own colours are set in `tools/blender/range.py`; its photos are evened out
the same way as the wood (`tools/textures/even.py`), so those colours
still decide the look.
