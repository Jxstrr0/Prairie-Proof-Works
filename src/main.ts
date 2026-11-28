// Prairie Proof Works starts here.
//
// Order matters a little: the fonts and colours load first, then the
// theme is set before the shell draws, so the screen never flashes the
// wrong colours.

import '@fontsource-variable/bricolage-grotesque/wght.css';
import '@fontsource-variable/red-hat-mono/wght.css';
import './styles/theme.css';
import './styles/app.css';

import { mountShell } from './ui/shell';
import { initTheme } from './ui/theme';

initTheme();

const root = document.querySelector<HTMLElement>('#app');
if (root) mountShell(root);
