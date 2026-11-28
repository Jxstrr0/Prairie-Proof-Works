import { describe, expect, it } from 'vitest';
import { DEFAULT_TAB, TABS, getTab, tabFromHash } from '../src/ui/tabs';

describe('tabs', () => {
  it('has the five planned tabs in order', () => {
    expect(TABS.map((t) => t.id)).toEqual(['shop', 'build', 'range', 'calendar', 'standings']);
  });

  it('gives every tab a label, title and blurb', () => {
    for (const t of TABS) {
      expect(t.label.length).toBeGreaterThan(0);
      expect(t.title.length).toBeGreaterThan(0);
      expect(t.blurb.length).toBeGreaterThan(0);
    }
  });

  it('reads the tab from the address hash', () => {
    expect(tabFromHash('#range')).toBe('range');
    expect(tabFromHash('#/Calendar')).toBe('calendar');
  });

  it('sends anything unknown to the shop', () => {
    expect(tabFromHash('')).toBe(DEFAULT_TAB);
    expect(tabFromHash('#nope')).toBe(DEFAULT_TAB);
    expect(DEFAULT_TAB).toBe('shop');
  });

  it('looks tabs up by id', () => {
    expect(getTab('build').label).toBe('Build');
  });
});
