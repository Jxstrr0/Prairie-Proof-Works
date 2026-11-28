// Sliders: the game's own look for <input type="range"> (the Sound
// setting and the proof load). The CSS draws the track and the knob; it
// needs to know how far along the knob is to fill the track up to it, so
// this sets --fill (0 to 1) on the slider each time it moves.

/** How far along a slider's value is, from 0 (left end) to 1 (right end). */
export function sliderShare(input: HTMLInputElement, value = Number(input.value)): number {
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  return max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
}

/** Keeps the filled part of the slider's track up to date. Call once after drawing it. */
export function wireSlider(input: HTMLInputElement): void {
  const paint = (): void => input.style.setProperty('--fill', String(sliderShare(input)));
  input.addEventListener('input', paint);
  paint();
}
