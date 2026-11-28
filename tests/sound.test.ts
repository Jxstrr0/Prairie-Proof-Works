// Sounds: every sound has a recipe, and settings work without storage.
import { describe, expect, it } from 'vitest';
import { FILES, SOUND_IDS, getVolume, hasRecipe } from '../src/audio/sound';

describe('sound', () => {
  it('has a code-made recipe for every sound', () => {
    for (const id of SOUND_IDS) expect(hasRecipe(id), id).toBe(true);
  });

  it('only swaps in recorded files for sounds that exist', () => {
    for (const id of Object.keys(FILES)) expect(SOUND_IDS).toContain(id);
  });

  it('falls back to the default volume when storage is missing', () => {
    expect(getVolume()).toBeGreaterThan(0);
    expect(getVolume()).toBeLessThanOrEqual(100);
  });
});
