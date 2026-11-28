# The 3D

The rifle and the range in 3D, drawn with three.js. Everything is made in
code from simple shapes, so there are no model or picture files to credit.
This code only downloads when a 3D view is shown, so Lite mode (Shop tab,
Settings) never loads it.

| File | What's in it |
| --- | --- |
| `rifle-model.ts` | Builds the rifle from its parts: an extruded stock outline, the action, a tapered barrel, scope, muzzle device, bipod or sling. Follows the flat drawing (`src/ui/rifle-drawing.ts`) part for part, so change both together. |
| `turntable.ts` | The Build screen's slowly turning rifle. Drag sideways or use the arrow keys to turn it. Stays still with "reduce motion" on. |
| `range-scene.ts` | The Range screen: the bench under the firing-line roof, the proof wall, paper targets at 50 m, steel plates (plain circles, squares, diamonds), berms, clouds and a gradient sky. Draws once, not every frame. |
| `stage.ts` | What every 3D view shares: the canvas, sizing, colours from the theme, and freeing old views so a phone doesn't run out. |

Colours for the rifle come from the CSS variables in
`src/styles/theme.css` (`--wood`, `--metal` and so on), so a theme switch
repaints it. The range's own colours are at the top of `range-scene.ts`.
