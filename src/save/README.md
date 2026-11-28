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
