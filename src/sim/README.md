# The sim

Everything that decides what happens in the game lives here: shot groups,
barrel heat, proof loads, match scores. The rules for this folder (a test
checks the first three):

- **No DOM and no three.js.** The sim never touches the screen, so it can
  be tested on its own and replayed exactly.
- **No `Math.random()` or `Date.now()`.** Only the seeded random streams,
  so the same seed always gives the same result.
- **No numbers made up inline.** Tuning numbers live in tables in
  `src/data/`.
- Failures come from the model (heat, stiffness, proof margin), never a
  plain dice roll.

Empty for now; the shot and heat models arrive in PR 3.
