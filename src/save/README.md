# Saves

How the game remembers your careers. Everything stays on the phone: no
accounts, no server, and save codes are only ever read here.

| File | What's in it |
| --- | --- |
| `codes.ts` | Save codes (`PPW1:`), build codes (`PPWB1:`) and backup files (`prairie-proof-works-backup-YYYY-MM-DD.txt`). Every code is checked before use, so a broken or edited one can't break the game. |
| `store.ts` | The IndexedDB database `ppw`: three save slots and a few notes (first save, last backup). Asks the browser to keep the saves (`persist()`). |
| `manager.ts` | Saves the current slot a moment after anything changes, and straight away when you leave the page. Switching, loading and emptying slots, and the 14-day backup reminder. |

The Saves card on the Shop screen and the build-code card on the Build
screen are in `src/ui/saves.ts`.

**Changing the save format:** add fields so old saves still load (missing
fields take the new-game value in `cleanCareer`). If a change can't be
read by the old code, bump `v` and teach `cleanSave` to read both.

**A save can come from anyone** (1.24.0.2). A code or backup file may be
written by hand, so `cleanSave` keeps nothing it can't check:

- Names of shops and shooters must be ones the game has; anything else is
  dropped. Free text (a match result's label) loses `<`, `>`, `&` and
  quotes on the way in, and the screens still escape it on the way out
  (`escapeHtml`).
- A match in progress is never believed as written. `cleanLive` replays it
  from its seed and the calls the player made, so the stages on screen are
  always ones the game worked out itself. A match that can't be replayed
  is dropped and the career still loads.
- Lists and codes have limits (`SAVE_LIMITS`), far above what a real career
  reaches, so an enormous code is refused instead of freezing the phone.

A new field in the save needs a line in `cleanSave` that follows the same
rules, and a test in `tests/save.test.ts` ("a save from anyone").
