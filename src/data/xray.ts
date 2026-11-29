// The words for the X-ray view (src/ui/xray-sheet.ts): a short label for
// each part slot, and one plain line on what you're looking at inside the
// rifle. Game words only: no real measurements or how-to.

import type { SlotId } from './types';

export interface XraySlot {
  /** The label on the rifle, short enough to sit beside it on a phone. */
  label: string;
  /** What the x-ray shows for this slot, in one line. */
  seeing: string;
}

/** The order the labels and chips run in, from the muzzle back to the butt and then the rest. */
export const XRAY_ORDER: readonly SlotId[] = ['muzzle', 'barrel', 'sights', 'action', 'trigger', 'bedding', 'stock', 'support', 'finish'];

export const XRAY_SLOTS: Record<SlotId, XraySlot> = {
  barrel: { label: 'Barrel', seeing: 'The bore runs the whole length. The spiral inside is the rifling that spins each shot.' },
  action: { label: 'Action', seeing: 'The bolt or breech block, and the spring behind it, inside the receiver.' },
  trigger: { label: 'Trigger', seeing: 'The blade, the springs and the little housing they live in.' },
  stock: { label: 'Stock', seeing: 'The outline is the stock. Everything inside is held by it.' },
  bedding: { label: 'Bedding', seeing: 'Where the action meets the stock.' },
  sights: { label: 'Sights', seeing: 'The sights, standing on the barrel and the action.' },
  muzzle: { label: 'Muzzle', seeing: 'The very end of the bore, where the shot leaves.' },
  finish: { label: 'Finish', seeing: 'The coat on every bit of metal: the receiver, the barrel and the muzzle.' },
  support: { label: 'Rest', seeing: 'What holds the rifle steady, or carries it.' },
};

/** Lines for particular parts, where the slot's own line isn't enough. */
export const XRAY_PART_SEEING: Record<string, string> = {
  'bedding-none': 'Nothing between them: the action sits straight on the wood.',
  'bedding-float': 'The glowing gap all down the fore-end: the barrel touches nothing.',
  'bedding-pillar': 'Two metal pillars through the stock, under the action screws.',
  'bedding-full': 'A moulded bed hugging the underside of the action.',
  'bedding-full-float': 'A moulded bed under the action, pillars through it, and a gap all down the fore-end.',
  'trigger-two-stage': 'Two springs: one for the slack, one for the break.',
  'trigger-adjustable': 'The screw at the back sets how heavy it feels.',
  'trigger-feather': 'A long, thin spring that gives way at a breath.',
  'trigger-cold': 'A sealed housing that keeps the cold and the grit out.',
  'trigger-speed': 'A short, stiff spring that resets fast.',
  'sights-iron': 'Plain posts: nothing inside to see.',
  'sights-aperture': 'A ring at the back and a post at the front.',
  'sights-biathlon': 'A ring at the back and a hooded post at the front.',
  'sights-low-scope': 'The lenses, and the tube inside that flips the picture the right way up.',
  'sights-target-scope': 'The lenses, the inner tube and the crosshairs, set back under the turrets.',
  'sights-long-scope': 'Big lenses, the inner tube and the crosshairs the turrets move.',
  'sights-benchrest-scope': 'A long tube of lenses with fine crosshairs, for the tiniest groups.',
  'muzzle-plain': 'Just the end of the barrel.',
  'muzzle-match-crown': 'A crown cut perfectly square, so the shot leaves cleanly.',
  'muzzle-brake': 'The holes let the blast out sideways, so it kicks less.',
  'muzzle-tuner': 'A weight that screws along the end, to tune how the barrel shakes.',
  'muzzle-snow-cap': 'A cap that keeps snow out of the bore.',
  'support-none': 'Nothing fitted.',
};

/** What the x-ray shows for one part: its own line if it has one, or its slot's. */
export function xraySeeing(slot: SlotId, partId: string): string {
  return XRAY_PART_SEEING[partId] ?? XRAY_SLOTS[slot].seeing;
}
