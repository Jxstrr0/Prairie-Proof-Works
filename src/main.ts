// Prairie Proof Works starts here.
//
// Order matters a little: the fonts and colours load first, then the
// theme is set before the shell draws, so the screen never flashes the
// wrong colours.

import '@fontsource-variable/bricolage-grotesque/wght.css';
import '@fontsource-variable/red-hat-mono/wght.css';
import './styles/theme.css';
import './styles/app.css';

import { initSound } from './audio/sound';
import { registerOffline } from './pwa/register';
import { startSaves } from './save/manager';
import { mountShell } from './ui/shell';
import { initTheme } from './ui/theme';

initTheme();
initSound();
registerOffline();

// Open the saved game first (a moment at most), then draw the screens.
// If saves can't be read, the game still starts, fresh.
const root = document.querySelector<HTMLElement>('#app');
void startSaves()
  .catch(() => undefined)
  .then(() => {
    if (root) mountShell(root);
  });
