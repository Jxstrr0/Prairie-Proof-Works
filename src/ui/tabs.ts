// The five main tabs along the bottom of the screen, and how the address
// bar's "#..." part picks one. Pure data and functions, no DOM, so the
// tests can check them.

export type TabId = 'shop' | 'build' | 'range' | 'calendar' | 'standings';

export interface Tab {
  id: TabId;
  /** The word under the icon in the tab bar. */
  label: string;
  /** The big heading at the top of the screen. */
  title: string;
  /** One line under the heading saying what this screen is for. */
  blurb: string;
  /** What lands here later, shown until the screen is built. */
  coming: string;
}

export const TABS: readonly Tab[] = [
  {
    id: 'shop',
    label: 'Shop',
    title: 'The shop',
    blurb: 'A one-bay garage, a bench and a 50 m paper lane, out past the grid roads.',
    coming: 'Your money, shop days and workshop upgrades will live here.',
  },
  {
    id: 'build',
    label: 'Build',
    title: 'Build a rifle',
    blurb: 'Pick an action, then fill each part slot under the weight limit and your budget.',
    coming: 'The part picker, stat bars and a drawing of your rifle are next.',
  },
  {
    id: 'range',
    label: 'Range',
    title: 'The range',
    blurb: 'Eyes and ears on. Group it on paper, run a heat string, then proof it from behind the wall.',
    coming: 'Grouping test, heat string and proof bench, one at a time.',
  },
  {
    id: 'calendar',
    label: 'Calendar',
    title: 'Grid Road Series',
    blurb: 'About ten matches from April to October, plus a winter biathlon.',
    coming: 'Match dates, entry fees and purses will appear here.',
  },
  {
    id: 'standings',
    label: 'Standings',
    title: 'Standings',
    blurb: 'Five shops race for Builder of the Year. Points by finish, no sabotage.',
    coming: 'The builders’ points table will appear here.',
  },
];

export const DEFAULT_TAB: TabId = 'shop';

/** Turns the address bar's hash ("#range") into a tab. Anything unknown goes to the shop. */
export function tabFromHash(hash: string): TabId {
  const id = hash.replace(/^#\/?/, '').toLowerCase();
  const found = TABS.find((t) => t.id === id);
  return found ? found.id : DEFAULT_TAB;
}

/** Looks up a tab by id. */
export function getTab(id: TabId): Tab {
  const tab = TABS.find((t) => t.id === id);
  if (!tab) throw new Error(`Unknown tab: ${id}`);
  return tab;
}
