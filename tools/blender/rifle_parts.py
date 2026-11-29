# The rifle parts kit: every stock, action, barrel, muzzle device, sight and
# support in the game, modelled in Blender and saved as one file the game
# loads (public/assets/models/rifle-parts.glb). See tools/blender/README.md.
#
# Run:  blender -b -P tools/blender/rifle_parts.py -- <out.glb>
#
# Sizes are in "drawing units", the same numbers as the flat drawing
# (src/ui/rifle-drawing.ts); the game scales the rifle to about 1.2 m.
#   x: along the barrel, muzzle at +x. z: up, the barrel's centre line at 0.
#   y: across. The rifle's right side (bolt handle, ejection port) is -y.
#
# Where each piece sits (the game moves them into place, see
# src/three/rifle-model.ts):
#   stocks, actions, scopes, slings: as modelled, for an action that starts
#     at x = 110 and is 64 long. The game stretches the part of a stock (and
#     sling) in front of the grip to fit shorter and longer actions.
#   barrels: breech at x = 0. Muzzle devices: muzzle at x = 0, made for a
#     muzzle radius of 3 (the game scales them to the barrel).
#   front sights and iron rears: x = 0 where they stand, z = 0 on the
#     barrel. Aperture rears: x = 0, z = 0 on top of the action.
#   scope rings: x = 0 at the ring. Bipod and front rest: x = 0 at the
#     fore-end swivel.
#
# All made-up designs: no real maker's look, model or markings.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import common  # noqa: E402
from common import (box, cut, export, lathe, material, outline, part, quad_path, reset, rod,  # noqa: E402
                    slice_off, sphere, strap, triangles, tube)
from mathutils import Vector  # noqa: E402

A = 110          # where every action starts
L_NOM = 64       # the action length the stocks are drawn for
E = A + L_NOM    # 174, the action's front end
FORE = E + 48    # 222, the fore-end tip
RIGHT = -1       # the right side is -y

# Each action's length (src/ui/rifle-drawing.ts ACTION_LENGTH).
ACTION_LENGTH = {
    'falling-block': 52, 'break-open': 46, 'bolt-short': 56, 'bolt-medium': 64, 'bolt-long': 72,
    'lever': 58, 'straight-pull': 56, 'pump': 60, 'semi-auto': 66, 'benchrest-special': 50,
}
# Barrel length, thickness at the breech and taper (BARREL in the same file).
BARREL = {
    'barrel-sporter': (150, 5, 0.7), 'barrel-standard': (158, 6.5, 0.75), 'barrel-heavy': (162, 9, 0.85),
    'barrel-fluted': (162, 8.5, 0.85), 'barrel-bull': (150, 12, 1), 'barrel-stainless': (165, 8.5, 0.85),
    'barrel-shop-made': (166, 8.5, 0.85), 'barrel-carbon': (164, 9, 0.92),
}


def mats():
    # Names matter: the game swaps in the theme's colours and finishes by
    # material name (src/three/rifle-model.ts).
    material('wood', '#a8743f', 0.6)
    material('walnut', '#6e4529', 0.5)
    material('synthetic', '#4b4d4a', 0.85)
    material('metal', '#2a2b2d', 0.35, 0.6)
    material('dark', '#151516', 0.5, 0.4)
    material('bright', '#c9cbcc', 0.15, 1)      # polished bolts
    material('stainless', '#b9bcbd', 0.3, 1)    # the stainless barrel, whatever the finish
    material('rubber', '#1c1c1b', 0.95)
    material('glass', '#1d3347', 0.08, 0.2)     # lenses, with a coloured coating in the game
    material('strap', '#8a5a2b', 0.9)
    material('rest', '#8d8a80', 0.85)
    material('paster', '#ffc629', 0.8)
    material('marks', '#ecebe4', 0.5)           # white lines engraved on turrets
    material('spacer', '#ecebe4', 0.4)          # the thin white line behind a butt pad or grip cap
    material('laminate', '#9a6a3c', 0.5)        # glued-up layers of wood, striped in the game
    material('carbon', '#1b1c1f', 0.35)         # carbon fibre weave, drawn in the game


# ---------------------------------------------------------------- stocks

def butt_pad(x0, top, bottom, depth, vents=True):
    """A rubber butt pad with a white spacer line, its sides cut with vents."""
    pad = outline('pad', [[(x0 - 3.5, top, True), (x0 - 0.2, top, True), (x0 - 0.2, bottom, True), (x0 - 3.5, bottom, True)]], depth + 0.6, 1.4, 'rubber')
    if vents:
        h = top - bottom
        # Shallow slots pressed into each side (not right through).
        side = (depth + 0.6) / 2 + 1.4
        cut(pad, [box((x0 - 1.6, s * side, bottom + h * f), (2.6, 2.6, h * 0.11), 'rubber', 0.5) for f in (0.2, 0.37, 0.54, 0.71) for s in (-1, 1)])
    spacer = outline('spacer', [[(x0 + 0.9, top - 0.3, True), (x0 + 1.3, top - 0.3, True), (x0 + 1.3, bottom + 0.3, True), (x0 + 0.9, bottom + 0.3, True)]],
                     depth + 0.2, 0.4, 'spacer')
    return [pad, spacer]


def grip_cap(body, x0, x1, z, mat='walnut'):
    """Splits a dark cap off the bottom of the pistol grip (below z, between x0
    and x1), with a white spacer line above it."""
    cap = slice_off(body, lambda: box(((x0 + x1) / 2, 0, z - 10), (x1 - x0, 30, 20), 'dark'), 'rubber')
    line = slice_off(body, lambda: box(((x0 + x1) / 2, 0, z + 0.3), (x1 - x0, 30, 0.6), 'spacer'), 'spacer')
    return [cap, line]


def stud(x, up):
    """A sling swivel stud under the stock."""
    return rod((x, 0, up + 1), (x, 0, up - 2.2), 0.9, 'metal', 8)


# The outlines are drawn a rounding-width (R) inside the finished shape.
# Under the action the stock's top sits at about the barrel's centre line,
# so the round receivers sit half in the wood, like a real inletted stock.
R = 2.4


def sporter(name, mat, hole=False):
    depth = 12
    comb = 8 if hole else 6.5
    pts = [(12.5, comb, True), (40, comb + 0.5), (72, comb - 1), (92, 1.5), (102, -2), (110, -2), (180, -2), (219, -2),
           (221, -5), (218, -8.5), (170, -9.5), (130, -10), (120, -10.5),
           (113, -13), (108, -19.5), (104, -24.5), (97, -25), (93, -21)]
    if hole:
        # The thumbhole: the grip joins the belly, leaving a hole for the thumb.
        pts += [(84, -22), (66, -20.5), (40, -23.5)]
    else:
        pts += [(90, -15), (70, -17), (40, -23)]
    pts += [(14.5, -26.5, True), (12.5, -22, True)]
    loops = [pts]
    if hole:
        loops.append([(88 + 11 * math.cos(t * math.pi / 8), -10 + 7.5 * math.sin(t * math.pi / 8)) for t in range(16)])
    body = outline(name, loops, depth, R, mat, smooth=True)
    pieces = [body, stud(40, -26), stud(205, -9.5)] + butt_pad(10, comb + 2.6, -29, depth) + grip_cap(body, 92, 112, -24.6)
    if hole:
        # A raised cheek rest on top of the comb.
        pieces.append(outline('cheek', [[(30, comb + 3.6), (76, comb + 2.6), (80, comb), (30, comb)]], 9, 2.2, mat, smooth=True))
    return part(name, pieces)


def walnut():
    depth = 10
    pts = [(12.5, 6, True), (40, 6.5), (76, 4.5), (96, 0), (108, -2), (180, -2), (203, -2, True), (203, -7.5, True),
           (170, -8), (120, -8.5), (104, -8), (84, -11), (50, -18), (14.5, -22.5, True), (12.5, -19, True)]
    body = outline('stock-walnut', [pts], depth, R, 'walnut', smooth=True)
    # A dark fore-end tip.
    tip = outline('tip', [[(203, -1.4, True), (208, -1.8), (211, -4.5), (208, -8.1), (203, -8.1, True)]], depth - 0.4, 2.2, 'rubber', smooth=True)
    return part('stock-walnut', [body, tip, stud(42, -22.5), stud(194, -9)] + butt_pad(10, 8.6, -25, depth, vents=False))


def benchrest():
    butt = [(12.5, 7, True), (70, 7), (98, 3.5), (108, -2), (116, -3), (112, -13), (107, -23), (98, -26), (91, -22),
            (80, -24.5), (14.5, -25.5, True), (12.5, -21, True)]
    body = outline('stock-benchrest', [butt], 12, R, 'wood', smooth=True)
    # The wide, flat fore-end that rides the front bag.
    fore = outline('fore', [[(108, -2, True), (243, -2, True), (244, -15.5, True), (120, -15.5, True), (110, -8)]], 20, R, 'wood', smooth=True)
    return part('stock-benchrest', [body, fore, stud(232, -18)] + butt_pad(10, 9.6, -28, 12) + grip_cap(body, 92, 110, -25.8))


def biathlon():
    pts = [(10.5, 11, True), (60, 10), (92, 6), (102, 1), (110, -2), (180, -2), (219, -2, True), (221, -5), (218, -8.5, True),
           (147, -8.5, True), (145, -18, True), (135, -19.5, True), (129, -8), (119, -8.5), (115, -12),
           (110, -27), (102, -30), (95, -27.5), (93, -14), (70, -15.5), (36, -20.5), (12.5, -21.5, True), (10.5, -18, True)]
    body = outline('stock-biathlon', [pts], 12, R, 'wood', smooth=True)
    cheek = outline('cheek', [[(26, 17), (76, 16), (80, 13.5), (26, 13.5)]], 9, 2, 'wood', smooth=True)
    posts = [rod((x, 0, 12), (x, 0, 15), 1, 'metal', 8) for x in (36, 66)]
    # A deep curved butt plate that hooks under the shoulder.
    plate = outline('plate', [[(5, 14.5, True), (10, 14.5, True), (10, -24, True), (8, -26.5), (2.5, -30), (4.5, -23)]], 12.6, 1.4, 'rubber', smooth=True)
    return part('stock-biathlon', [body, cheek, plate, stud(200, -9)] + posts + grip_cap(body, 94, 112, -29.6))


def chassis():
    # A machined metal chassis: slotted fore-end, skeleton butt, a separate grip.
    fore = outline('fore', [[(104, -1.5, True), (236, -0.5, True), (237, -8, True), (118, -8.5, True), (104, -4, True)]], 13, 1.4, 'metal')
    slots = [box((x, 0, -4.5), (9, 20, 3), 'metal', 1.2) for x in range(152, 232, 14)]
    cut(fore, slots)
    skeleton = outline('butt', [[(10, 10.5, True), (98, 7), (106, -1.5, True), (106, -8, True), (96, -12), (46, -21.5), (14, -23.5, True), (10, -23.5, True)],
                                [(22, 4), (84, 1.5), (84, -6), (46, -14), (22, -16)]], 8, 1.2, 'metal', smooth=True)
    riser = outline('riser', [[(26, 13.5), (78, 12.5), (80, 9.5), (26, 9.5)]], 7, 1.8, 'synthetic', smooth=True)
    risers = [rod((x, 0, 9), (x, 0, 11), 0.9, 'metal', 8) for x in (34, 68)]
    grip = outline('grip', [[(106, -7, True), (118, -7, True), (113, -30), (103, -31.5), (99, -27)]], 10, 3, 'synthetic', smooth=True)
    well = box((147, 0, -12), (16, 9, 9), 'metal', 1)
    # Screw heads holding the grip and the riser.
    screws = [lathe([(0, 0), (0, 1.3), (0.6, 1.3), (0.9, 0.9), (0.9, 0)], 'dark', 12, at=(x, s * 4.3, z), axis=(0, s, 0))
              for x, z in ((40, 4), (70, 1)) for s in (-1, 1)]
    screws += [lathe([(0, 0), (0, 1.1), (0.5, 1.1), (0.8, 0.7), (0.8, 0)], 'dark', 12, at=(108, s * 5.6, -16), axis=(0, s, 0)) for s in (-1, 1)]
    return part('stock-chassis', [fore, skeleton, riser, grip, well] + risers + screws + butt_pad(9, 11.5, -24.5, 8), weighted=True)


def laminated_target():
    """A laminated target stock: high straight comb, upright grip with a palm
    swell, and a deep flat fore-end with a rail underneath for a hand stop."""
    depth = 13
    pts = [(12.5, 10, True), (70, 10), (90, 7.5), (100, 2.5), (108, -1.5), (110, -2), (224, -2, True), (226, -6), (223, -15.5, True),
           (148, -15.5), (134, -14.5), (124, -10.5), (117, -12), (113, -28), (105, -31.5), (97, -28.5), (93, -16), (84, -18.5), (40, -24),
           (14.5, -27.5, True), (12.5, -23, True)]
    body = outline('stock-laminated-target', [pts], depth, R, 'laminate', smooth=True)
    rail = box((190, 0, -18.3), (52, 6, 2.2), 'metal', 0.5)
    cut(rail, [box((x, 0, -19.5), (1.6, 8, 1.4), 'metal', 0.2) for x in range(168, 214, 5)])
    stop = box((176, 0, -21.5), (8, 7, 4.5), 'synthetic', 1.2)
    screws = [screw((x, 0, -19.45), (0, 0, -1), 0.8) for x in (167, 213)]
    return part('stock-laminated-target', [body, rail, stop, stud(40, -27)] + screws + butt_pad(10, 12.6, -30, depth), weighted=True)


def adjustable():
    """An adjustable match stock: a wooden body cut down at the comb, a
    cheek piece on two polished posts with lock knobs, and a hooked butt
    plate on a slide that moves up and down."""
    depth = 12
    pts = [(14, 4.5, True), (60, 4), (90, 3.5), (100, 1), (108, -1.5), (110, -2), (222, -2, True), (224, -5.5), (221, -10, True),
           (150, -10), (130, -10.5), (119, -12), (114, -28), (106, -31.5), (98, -28.5), (94, -15), (70, -17.5), (36, -22.5),
           (16.5, -24, True), (14, -20, True)]
    body = outline('stock-adjustable', [pts], depth, R, 'wood', smooth=True)
    cheek = outline('cheek', [[(26, 15.2), (74, 14.7), (82, 12.2), (26, 11.2)]], 9.5, 2.2, 'wood', smooth=True)
    posts = [rod((x, 0, 3.5), (x, 0, 12), 1.35, 'bright', 14) for x in (38, 66)]
    collars = [lathe([(0, 0), (0, 2.3), (1.6, 2.3), (1.6, 0)], 'metal', 20, at=(x, 0, 3.6), axis=(0, 0, 1)) for x in (38, 66)]
    knobs = [lathe([(0, 0), (0, 1.8), (1.2, 1.8), (1.2, 0)], 'metal', 0, at=(x, RIGHT * 5.9, 2), axis=(0, RIGHT, 0), ridges=(14, 0.2, 0, 1.2))
             for x in (38, 66)]
    # The butt plate's slide: a polished bar behind the wood, and the plate on it.
    slide = box((10.2, 0, -8), (2.4, 5, 30), 'bright', 0.6)
    plate = outline('plate', [[(3.5, 13, True), (8.2, 13, True), (8.2, -24, True), (6.5, -27), (1.5, -31), (3.5, -24)]], 13, 1.4, 'rubber', smooth=True)
    clamp = box((9.3, 0, -9), (3.5, 8, 5), 'metal', 0.8)
    wheel = lathe([(0, 0), (0, 2.4), (1.4, 2.4), (1.4, 0)], 'metal', 0, at=(9.3, RIGHT * 4, -9), axis=(0, RIGHT, 0), ridges=(16, 0.2, 0, 1.4))
    return part('stock-adjustable', [body, cheek, slide, plate, clamp, wheel, stud(42, -24.5), stud(205, -10)] + posts + collars + knobs, weighted=True)


# ---------------------------------------------------------------- actions

def guard(a):
    """Trigger blade and guard bow, with the bottom metal along the stock."""
    blade = tube(quad_path((a + 10, 0, -7), [((a + 11.5, 0, -13), (a + 8, 0, -17.5))]), 0.9, 'bright')
    # Grooves across the face of the blade, for a sure finger.
    cut(blade, [box((a + 10.6 - k * 0.55, 0, -11 - k * 1.6), (0.5, 3, 0.35), 'bright', tilt=-25) for k in range(4)])
    bow = tube(quad_path((a + 1, 0, -9), [((a + 12, 0, -26), (a + 26, 0, -9))]), 1.1, 'metal')
    plate = box((a + 13, 0, -9.6), (36, 3.4, 1.4), 'metal', 0.5)
    return [blade, bow, plate]


def rail(a, e, top):
    """A slotted scope rail on top of the action, screwed down at each end."""
    r = box(((a + e) / 2, 0, top - 1.1), (e - a - 4, 6, 2.6), 'metal', 0.5)
    cut(r, [box((x, 0, top + 0.2), (1.6, 8, 1.4), 'metal', 0.2) for x in range(int(a + 6), int(e - 4), 5)])
    # Undercut sides, like a real rail's dovetail.
    cut(r, [box(((a + e) / 2, s * 3.3, top - 1.6), (e - a, 1.2, 0.8), 'metal') for s in (-1, 1)])
    return [r] + [screw((x, 0, top), (0, 0, 1), 1.0) for x in (a + 3.2, e - 4.6)]


def screw(at, axis, r=1.0, mat='dark'):
    """A round screw head with a slot across it, facing along axis (one of the
    main directions)."""
    head = lathe([(0, 0), (0, r), (0.35 * r, r), (0.6 * r, 0.75 * r), (0.6 * r, 0)], mat, 14, at=at, axis=axis)
    ax = [abs(c) for c in Vector(axis).normalized()]
    # The slot runs along x unless the head faces along x; then it runs along z.
    along = 2 if ax[0] > 0.5 else 0
    size = [0.35 * r, 0.35 * r, 0.35 * r]
    size[along] = 2.6 * r
    size[ax.index(max(ax))] = 0.6 * r
    centre = Vector(at) + Vector(axis).normalized() * 0.65 * r
    cut(head, [box(centre, size, mat)])
    return head


def pin(x, z, r=1.0, width=13.4):
    """A pin through a box receiver, its ends showing on both sides."""
    return rod((x, -width / 2 - 0.25, z), (x, width / 2 + 0.25, z), r, 'dark', 12)


def bolt_knob(at, direction, r=3.4):
    """A teardrop bolt knob with grip grooves, at the end of the handle."""
    prof = [(0, 0), (0, 1.1), (1.4, 1.9), (3.2, r * 0.9), (4.6, r), (6.2, r * 0.92), (7.2, r * 0.6), (7.7, 0)]
    return lathe(prof, 'metal', 24, at=at, axis=direction, ridges=(16, 0.22, 2.4, 6.4))


def round_receiver(a, e, r=7):
    """A round receiver: a front ring and rear bridge with a groove between."""
    L = e - a
    g = a + L * 0.4
    return lathe([(a, 0), (a, r - 0.8), (a + 0.4, r - 0.3), (a + 1.2, r), (g - 0.5, r), (g - 0.2, r - 0.35), (g + 0.2, r - 0.35), (g + 0.5, r),
                  (e - 1.5, r), (e - 0.5, r - 0.4), (e, r - 0.9), (e, 0)], 'metal', 32)


def fluted_bolt(a, e, r=5):
    """The bolt body, polished, with three grooves milled along it."""
    bolt = lathe([(a - 2, 0), (a - 2, r - 0.4), (a - 1.6, r), (e - 4, r), (e - 4, 0)], 'bright', 24)
    flutes = []
    for k in range(3):
        t = k * 2 * math.pi / 3 + 0.5
        flutes.append(rod((a + 6, r * 1.02 * math.cos(t), r * 1.02 * math.sin(t)), (e - 10, r * 1.02 * math.cos(t), r * 1.02 * math.sin(t)), 0.9, 'bright', 10))
    cut(bolt, flutes)
    return bolt


def bolt_action(name, L):
    a, e = A, A + L
    rec = round_receiver(a, e)
    # Ejection port on the right, with the bolt showing through it.
    cut(rec, [box((a + L * 0.55, RIGHT * 6, 3.8), (L * 0.34, 6, 5), 'metal', 1)])
    bolt = fluted_bolt(a, e)
    shroud = lathe([(a - 15, 0), (a - 15, 2.6), (a - 14.4, 3.2), (a - 11, 4.6), (a - 2.6, 5.4), (a - 2, 5.6), (a, 5.6), (a, 0)], 'metal', 24)
    # The cocking pin, peeping out of the back of the shroud.
    cocking = rod((a - 15.6, 0, 0), (a - 14.8, 0, 0), 1.1, 'dark', 12)
    lug = lathe([(e - 6, 0), (e - 6, 7.4), (e, 7.4), (e, 0)], 'metal', 32)
    handle = rod((a + 7, RIGHT * 4, 1.5), (a + 1, RIGHT * 11.5, -9), 1.3, 'metal', 12, 1.0)
    d = Vector((a + 1, RIGHT * 11.5, -9)) - Vector((a + 7, RIGHT * 4, 1.5))
    knob = bolt_knob(Vector((a + 1, RIGHT * 11.5, -9)) - d.normalized() * 0.6, d)
    # Safety lever behind the handle, and the bolt release on the left.
    safety = box((a - 3, RIGHT * 6.6, -2), (4.2, 1.4, 2.2), 'metal', 0.5)
    release = box((a + 4, -RIGHT * 6.9, 2.5), (5, 1.0, 2.4), 'metal', 0.4)
    return part('layout-' + name, [rec, bolt, shroud, cocking, lug, handle, knob, safety, release] + rail(a, e, 9.2) + guard(a), weighted=True)


def straight_pull():
    L = ACTION_LENGTH['straight-pull']
    a, e = A, A + L
    rec = round_receiver(a, e)
    cut(rec, [box((a + L * 0.55, RIGHT * 6, 3.8), (L * 0.36, 6, 5), 'metal', 1)])
    bolt = fluted_bolt(a, e)
    carrier = box((a + 16, RIGHT * 7.4, 1.5), (26, 1.6, 4.5), 'metal', 0.6)
    lever = rod((a + 6, RIGHT * 8, 1.5), (a - 4, RIGHT * 11, 1.5), 1.2, 'metal', 12)
    knob = sphere((a - 5.5, RIGHT * 11.5, 1.5), 3, 'metal')
    shroud = lathe([(a - 8, 0), (a - 8, 3.4), (a - 7.4, 4), (a, 5.4), (a, 0)], 'metal', 24)
    return part('layout-straight-pull', [rec, bolt, carrier, lever, knob, shroud] + rail(a, e, 9.2) + guard(a), weighted=True)


def hammer(x, top):
    """A hammer spur at the back of the action, with grooves on the spur."""
    h = outline('hammer', [[(x + 3, top - 4, True), (x + 4, top + 1), (x - 1, top + 5), (x - 4.5, top + 5.5), (x - 3, top + 3.5), (x - 1, top - 4, True)]], 3, 0.8, 'metal')
    cut(h, [box((x - 2.6 + k * 0.9, 0, top + 5.6 - k * 0.15), (0.35, 5, 1.2), 'metal') for k in range(4)])
    return h


def box_receiver(a, e, low, mat='metal', width=13.4):
    return box(((a + e) / 2, 0, (7 + low) / 2), (e - a, width, 7 - low), mat, 1.8, 4)


def lever_action():
    L = ACTION_LENGTH['lever']
    a, e = A, A + L
    rec = box_receiver(a, e, -9)
    gate = box((a + L * 0.62, RIGHT * 6.75, -3.5), (14, 0.5, 4.5), 'dark', 0.2)
    lever = tube(quad_path((a + 4, 0, -9), [((a + 1, 0, -24), (a + 14, 0, -25)), ((a + 30, 0, -26), (a + 36, 0, -9))]), 1.6, 'metal')
    blade = tube(quad_path((a + 12, 0, -8), [((a + 13, 0, -13), (a + 10, 0, -17))]), 0.9, 'bright')
    # The tube magazine under the barrel, held by a band.
    mag = lathe([(e, 0), (e, 2.6), (e + 92, 2.6), (e + 92.6, 2.4), (e + 93, 2.0), (e + 93, 0)], 'metal', 18, at=(0, 0, -7.2))
    band = box((e + 86, 0, -4.5), (4, 7.5, 9.5), 'metal', 1.2)
    pins = [pin(a + 8, -5), pin(a + 30, -6, 0.8), pin(a + 46, 1, 0.8)]
    return part('layout-lever', [rec, gate, lever, blade, mag, band, hammer(a, 7)] + pins, weighted=True)


def falling_block():
    L = ACTION_LENGTH['falling-block']
    a, e = A, A + L
    rec = box(((a + e) / 2, 0, -3), (L, 13.6, 20), 'metal', 2, 4)
    pin_ = rod((a + L * 0.7, -7, -5), (a + L * 0.7, 7, -5), 1.8, 'dark', 14)
    block = box((a + 6, 0, 2), (6, 13.9, 9), 'dark', 0.8)
    lever = tube(quad_path((a + 32, 0, -13), [((a + 30, 0, -22), (a + 16, 0, -25)), ((a + 2, 0, -27), (a - 2, 0, -21))]), 1.7, 'metal')
    blade = tube(quad_path((a + 14, 0, -12), [((a + 15, 0, -16), (a + 12, 0, -19))]), 0.9, 'bright')
    pins = [pin(a + 12, -8, 0.9, 13.6), pin(a + 40, -10, 0.9, 13.6)]
    return part('layout-falling-block', [rec, pin_, block, lever, blade, hammer(a + 4, 7)] + pins, weighted=True)


def break_open():
    L = ACTION_LENGTH['break-open']
    a, e = A, A + L
    rec = box_receiver(a, e, -8, width=13.8)
    hinge = rod((e - 4, -7.5, -5), (e - 4, 7.5, -5), 3.6, 'metal', 24)
    pin_ = rod((e - 4, -7.9, -5), (e - 4, 7.9, -5), 1.2, 'dark', 12)
    lever = outline('top-lever', [[(a + 2, 9, True), (a + 14, 9.5), (a + 16, 8, True), (a + 2, 7, True)]], 4, 0.9, 'metal')
    # The barrel's lump under the hinge.
    lump = box((e + 6, 0, -4), (12, 7, 6), 'metal', 1.5)
    # A thin inlaid border around each side panel.
    border = [box(((a + e) / 2 - 2, s * 6.95, -0.5), (L - 14, 0.2, 10), 'stainless', 0.1) for s in (-1, 1)]
    inner = [box(((a + e) / 2 - 2, s * 7.0, -0.5), (L - 15.2, 0.2, 8.8), 'metal', 0.1) for s in (-1, 1)]
    return part('layout-break-open', [rec, hinge, pin_, lever, lump, hammer(a + 2, 7)] + border + inner + guard(a), weighted=True)


def pump():
    L = ACTION_LENGTH['pump']
    a, e = A, A + L
    rec = box_receiver(a, e, -9)
    cut(rec, [box((a + L * 0.5, RIGHT * 6.7, 2), (L * 0.32, 4, 5), 'metal', 1)])
    port = box((a + L * 0.5, RIGHT * 5.5, 2), (L * 0.32, 1, 5), 'bright')
    # The ribbed slide under the barrel.
    slide = [box((e + 52, 0, -7.5), (44, 13, 10.5), 'synthetic', 3, 4)]
    slide += [box((x, 0, -7.5), (1.8, 13.8, 11.2), 'synthetic', 0.8) for x in range(int(e + 34), int(e + 72), 5)]
    bars = [rod((e + 32, s * 4.5, -6), (e - 4, s * 4.5, -6), 0.8, 'metal', 8) for s in (-1, 1)]
    mag = lathe([(e, 0), (e, 2.6), (e + 98, 2.6), (e + 98.6, 2.4), (e + 99, 2.0), (e + 99, 0)], 'metal', 18, at=(0, 0, -7.2))
    pins = [pin(a + 6, -6, 0.8), pin(a + 50, -6, 0.8)]
    return part('layout-pump', [rec, port, mag] + slide + bars + pins + guard(a), weighted=True)


def semi_auto():
    L = ACTION_LENGTH['semi-auto']
    a, e = A, A + L
    upper = box(((a + e) / 2, 0, 3.5), (L, 11, 7.5), 'metal', 1.5, 4)
    cut(upper, [box((a + L * 0.5, RIGHT * 5.5, 3.5), (L * 0.3, 3, 4), 'metal', 0.8)])
    carrier = box((a + L * 0.5, RIGHT * 4.6, 3.5), (L * 0.3, 1, 4), 'bright')
    lower = box(((a + e) / 2 - 2, 0, -4.5), (L - 4, 13, 9), 'metal', 1.5, 4)
    mag = outline('mag', [[(a + 30, -9, True), (a + 46, -9, True), (a + 48, -28), (a + 33, -29.5, True)]], 7.5, 1, 'dark')
    # Grip ribs on the magazine's sides.
    cut(mag, [box((a + 38 + k * 0.4, 0, -14 - k * 3), (9, 10, 0.6), 'dark', 0.2, tilt=-6) for k in range(4)])
    base = box((a + 40.5, 0, -30), (17, 8.5, 2), 'metal', 0.6)
    release = box((a + 28, RIGHT * 6.8, -4), (3, 1, 3), 'metal', 0.4)
    handle = rod((e - 10, RIGHT * 5.5, 4), (e - 10, RIGHT * 10, 4), 1, 'metal', 10)
    knob = sphere((e - 10, RIGHT * 10.5, 4), 2, 'metal', (1.4, 1, 1))
    pins = [pin(a + 8, -5, 0.8, 13), pin(a + 50, -5, 0.8, 13)]
    return part('layout-semi-auto', [upper, carrier, lower, mag, base, release, handle, knob] + pins + rail(a, e, 9.2) + guard(a), weighted=True)


def benchrest_special():
    L = ACTION_LENGTH['benchrest-special']
    a, e = A, A + L
    rec = round_receiver(a, e, 9)
    flat = box(((a + e) / 2, 0, -5), (L, 14, 8), 'metal', 1.2, 3)
    cut(rec, [box((a + L * 0.45, RIGHT * 8, 3), (L * 0.32, 6, 7), 'metal', 1.2)])
    bolt = fluted_bolt(a, e, 6)
    shroud = lathe([(a - 10, 0), (a - 10, 3.4), (a - 9.4, 4), (a, 6), (a, 0)], 'metal', 24)
    handle = rod((a + 6, RIGHT * 5, 2), (a + 2, RIGHT * 13, -2), 1.3, 'metal', 12)
    d = Vector((a + 2, RIGHT * 13, -2)) - Vector((a + 6, RIGHT * 5, 2))
    knob = bolt_knob(Vector((a + 2, RIGHT * 13, -2)) - d.normalized() * 0.6, d, 3.1)
    return part('layout-benchrest-special', [rec, flat, bolt, shroud, handle, knob] + rail(a, e, 11) + guard(a), weighted=True)


# ---------------------------------------------------------------- barrels

def barrel(name):
    length, thick, taper = BARREL[name]
    r0 = thick / 2
    r1 = r0 * taper
    r_at = lambda x: r0 + (r1 - r0) * min(1, max(0, (x - 16) / (length - 16)))  # noqa: E731
    if name == 'barrel-bull':
        prof = [(0, 0), (0, r0), (length - 0.8, r0), (length, r0 - 0.6)]
    else:
        shank = r0 * 1.12
        prof = [(0, 0), (0, shank), (12, shank), (16, r0)] + [(x, r_at(x)) for x in (40, 80, 120)] + [(length - 0.8, r1), (length, r1 - 0.5)]
    # A recessed crown at the muzzle.
    prof += [(length, r1 * 0.38), (length - 1.5, r1 * 0.38), (length - 1.5, 0)]
    pieces = [lathe(prof, 'stainless' if name == 'barrel-stainless' else 'metal', 24)]
    if name == 'barrel-fluted':
        x0, x1 = 34, length - 30
        flutes = []
        for i in range(6):
            t = i * math.pi / 3
            d = lambda x: r_at(x) + 0.35  # noqa: E731
            flutes.append(rod((x0, d(x0) * math.cos(t), d(x0) * math.sin(t)), (x1, d(x1) * math.cos(t), d(x1) * math.sin(t)), 1.0, 'metal', 10))
            # Round off the flute ends.
            flutes.append(sphere((x0, d(x0) * math.cos(t), d(x0) * math.sin(t)), 1.0, 'metal', segs=10, rings=6))
            flutes.append(sphere((x1, d(x1) * math.cos(t), d(x1) * math.sin(t)), 1.0, 'metal', segs=10, rings=6))
        cut(pieces[0], flutes)
    if name == 'barrel-carbon':
        # Carbon fibre wound over the liner, from just past the shank to a
        # steel sleeve at the muzzle.
        x0, x1 = 15, length - 9
        pieces.append(lathe([(x0, r_at(x0) - 0.2), (x0, r_at(x0) + 0.35), (x0 + 0.6, r_at(x0) + 0.75), (x1 - 0.6, r_at(x1) + 0.75), (x1, r_at(x1) + 0.35),
                             (x1, r_at(x1) - 0.2)], 'carbon', 32, closed=True))
    if name == 'barrel-shop-made':
        # The shop's own mark: a yellow band near the breech, and a step turned in by hand.
        pieces.append(lathe([(18, r0 + 0.35), (30, r0 + 0.35), (30, r_at(30) - 0.1), (18, r0 - 0.1)], 'paster', 24, closed=True))
        pieces.append(lathe([(60, r_at(60) + 0.25), (62, r_at(62) + 0.25), (62, r_at(62) - 0.2), (60, r_at(60) - 0.2)], 'dark', 24, closed=True))
    return part(name, pieces)


# ---------------------------------------------------------------- muzzle devices (muzzle radius 3)

def muzzles():
    out = []
    crown = lathe([(-1.6, 3.05), (0.1, 3.05), (0.1, 1.2), (-1.6, 1.2)], 'dark', 24, closed=True)
    out.append(part('muzzle-match-crown', [crown]))

    cap = lathe([(-5, 3.0), (-5, 3.6), (1.5, 3.6), (2.6, 3.0), (2.6, 0), (-5, 0)], 'paster', 24)
    hinge = rod((-1, -1.5, 3.9), (-1, 1.5, 3.9), 0.7, 'metal', 8)
    out.append(part('muzzle-snow-cap', [cap, hinge]))

    brake = lathe([(-1, 0), (-1, 4.3), (17, 4.3), (18, 3.6), (18, 0)], 'metal', 24)
    ports = [box((x, 0, 0), (2.2, 12, 4.4), 'metal', 0.6) for x in (3.5, 8, 12.5)]
    ports += [rod((x, 0, 1), (x, 0, 6), 0.8, 'metal', 8) for x in (5.5, 10.5)]
    cut(brake, ports)
    out.append(part('muzzle-brake', [brake, lathe([(-1.05, 1.2), (18.05, 1.2), (18.05, 0.6), (-1.05, 0.6)], 'dark', 12, closed=True)]))

    tuner = lathe([(-6, 0), (-6, 5.2), (10, 5.2), (11, 4.6), (11, 0)], 'metal', 28)
    lock = lathe([(-9, 0), (-9, 4.4), (-6.2, 4.4), (-6.2, 0)], 'dark', 24)
    marks = [box((x, 0, 5.2), (0.35, 1.2, 0.5), 'paster') for x in range(-4, 10, 2)]
    screws = [rod((2, s * 4.8, 0), (2, s * 5.7, 0), 1, 'dark', 8) for s in (-1, 1)]
    out.append(part('muzzle-tuner', [tuner, lock] + marks + screws))
    return out


# ---------------------------------------------------------------- sights

def iron():
    front = part('sights-iron-front', [
        box((0, 0, 1.2), (6, 3.4, 2.4), 'metal', 0.6),
        outline('post', [[(-1.5, 2, True), (1.8, 2, True), (0.6, 7.5, True), (-0.4, 7.5, True)]], 1.2, 0.3, 'metal'),
    ])
    rear = part('sights-iron-rear', [
        box((0, 0, 1), (7, 4.5, 2), 'metal', 0.6),
        box((0, -2.2, 4.2), (1.2, 2.8, 5), 'metal', 0.3),
        box((0, 2.2, 4.2), (1.2, 2.8, 5), 'metal', 0.3),
        box((0, 0, 2.8), (1.2, 1.8, 1.6), 'metal', 0.2),
    ])
    return [front, rear]


def diopter(name, flap=False):
    """A rear aperture sight (sits on the action), with knobs and an eyecup."""
    body = box((0, 0, 4.5), (12, 6, 9), 'metal', 1)
    knobs = [lathe([(0, 0), (0, 2.6), (2.4, 2.6), (2.4, 0)], 'metal', 16, at=(1, 0, 9), axis=(0, 0, 1)),
             lathe([(0, 0), (0, 2.6), (2.4, 2.6), (2.4, 0)], 'metal', 16, at=(1, RIGHT * 3, 6), axis=(0, RIGHT, 0))]
    eyecup = lathe([(-7.5, 1.1), (-7.5, 4.2), (-6.0, 4.2), (-6.0, 1.1)], 'rubber', 24, closed=True, at=(0, 0, 6.5))
    stem = lathe([(-6, 0), (-6, 1.8), (-5.5, 1.8), (-5.5, 0)], 'metal', 12, at=(0, 0, 6.5))
    pieces = [body, eyecup, stem] + knobs
    if flap:
        pieces.append(box((-8.5, 0, 11.5), (0.8, 9, 6), 'synthetic', 0.3))
    return part(name, pieces)


def globe(name, hood=False):
    """A front tunnel sight standing on the barrel."""
    base = box((0, 0, 1.5), (10, 4, 3), 'metal', 0.8)
    neck = box((0, 0, 4), (6, 2.5, 3), 'metal', 0.5)
    tunnel = lathe([(-6, 3.4), (6, 3.4), (6, 2.6), (-6, 2.6)], 'metal', 24, closed=True, at=(0, 0, 8.5))
    ring = lathe([(-0.3, 2.6), (0.3, 2.6), (0.3, 1.0), (-0.3, 1.0)], 'dark', 20, closed=True, at=(0, 0, 8.5))
    pieces = [base, neck, tunnel, ring]
    if hood:
        pieces.append(box((0, 0, 12.6), (16, 8, 1.2), 'metal', 0.5))
    return part(name, pieces)


def scope(name, length, tube_r, obj_r, kind):
    """A scope turned on the lathe, with turrets, at the height the rings hold it (20 up)."""
    up = 20
    eye = 7 if kind != 'low' else 6
    # The lenses sit back inside each end, behind a lip.
    prof = [(1.6, 0), (1.6, eye - 1.3), (0, eye - 1.3), (0, eye - 0.6), (0.6, eye), (12, eye), (13, eye - 0.4), (16, tube_r + 1.1), (20, tube_r + 1.1),
            (21, tube_r), (length - 26, tube_r), (length - 14, obj_r), (length - 2, obj_r), (length - 1.4, obj_r + 0.25), (length - 0.5, obj_r + 0.25),
            (length, obj_r - 0.3), (length, obj_r - 1.1), (length - 2.6, obj_r - 1.1), (length - 2.6, 0)]
    body = lathe(prof, 'metal', 40, at=(0, 0, up))
    # A rubber eye guard, and a ridged power ring just ahead of the eyepiece.
    guard_ = lathe([(-1.5, eye - 1.2), (-1.5, eye - 0.1), (-1.0, eye + 0.4), (2.5, eye + 0.4), (2.5, eye - 1.2)], 'rubber', 40, at=(0, 0, up), closed=True)
    power = lathe([(14.6, tube_r + 1.05), (14.6, tube_r + 1.5), (19.4, tube_r + 1.5), (19.4, tube_r + 1.05)], 'dark', 0, at=(0, 0, up), closed=True,
                  ridges=(48, 0.16, 14.5, 19.5))
    dot = box((17, 0, up + tube_r + 1.55), (0.5, 0.6, 0.2), 'marks')
    lens_rear = lathe([(1.5, 0), (1.5, eye - 1.3), (1.75, eye - 1.3), (1.75, 0)], 'glass', 32, at=(0, 0, up))
    lens_front = lathe([(length - 2.75, 0), (length - 2.75, obj_r - 1.1), (length - 2.5, obj_r - 1.1), (length - 2.5, 0)], 'glass', 40, at=(0, 0, up))
    mid = length * {'target': 0.36, 'bench': 0.34}.get(kind, 0.42)
    saddle = box((mid, 0, up), (14, tube_r * 2 + 2, tube_r * 2 + 2), 'metal', 2, 4)
    t_r, t_h = {'low': (2.6, 3.5), 'target': (3.6, 7), 'long': (4.2, 7.5), 'bench': (3.4, 10)}[kind]

    def turret(at, axis, r, h, ridged=True):
        # A base, then a cap with grip ridges and a rounded top.
        prof = [(0, 0), (0, r + 0.5), (h * 0.3, r + 0.5), (h * 0.3, r), (h - 0.5, r), (h, r - 0.6), (h, 0)]
        return lathe(prof, 'metal', 32, at=at, axis=axis, ridges=(28, 0.28, h * 0.42, h - 0.6) if ridged else None)

    top = turret((mid, 0, up + tube_r + 0.6), (0, 0, 1), t_r, t_h, kind != 'low')
    side = turret((mid, RIGHT * (tube_r + 0.6), up), (0, RIGHT, 0), t_r * 0.9, t_h * 0.8, kind != 'low')
    pieces = [body, guard_, power, dot, lens_rear, lens_front, saddle, top, side]
    if kind != 'low':
        # White click marks engraved round the base of the elevation turret.
        base = t_h * 0.3
        for k in range(20):
            t = k * math.pi / 10
            long_ = k % 5 == 0
            hgt = base * (0.8 if long_ else 0.5)
            pieces.append(box((mid + (t_r + 0.5) * math.cos(t), (t_r + 0.5) * math.sin(t), up + tube_r + 0.6 + base - hgt / 2 - 0.05),
                              (0.24, 0.24, hgt), 'marks'))
        # The zero line on the saddle the marks line up with.
        pieces.append(box((mid - t_r - 0.7, 0, up + tube_r + 1.0), (1.6, 0.3, 0.2), 'marks'))
    if kind in ('long', 'bench'):
        # The side focus knob on the left.
        pieces.append(lathe([(0, 0), (0, 4.8), (2.8, 4.8), (3.2, 4.3), (3.2, 0)], 'metal', 32, at=(mid, -RIGHT * (tube_r + 0.6), up), axis=(0, -RIGHT, 0),
                            ridges=(30, 0.3, 0.2, 2.8)))
        pieces.append(lathe([(0, 0), (0, 2.2), (0.6, 2.2), (0.6, 0)], 'metal', 24, at=(mid, -RIGHT * (tube_r + 3.6), up), axis=(0, -RIGHT, 0)))
    if kind == 'target':
        # A sunshade on the front.
        pieces.append(lathe([(length - 0.5, obj_r - 0.2), (length + 18, obj_r - 0.2), (length + 18, obj_r - 0.9), (length - 0.5, obj_r - 0.9)], 'metal', 40,
                            closed=True, at=(0, 0, up)))
    return part(name, pieces, weighted=True)


def scope_ring(name, tube_r):
    """A two-piece ring: the cap screwed down on the base at both sides, the
    base clamped to the rail by a cross bolt."""
    up = 20
    outer = tube_r + 1.6
    ring = lathe([(-2.2, tube_r), (2.2, tube_r), (2.2, outer - 0.3), (1.9, outer), (-1.9, outer), (-2.2, outer - 0.3)], 'metal', 40, closed=True, at=(0, 0, up))
    ears = [box((0, s * (outer + 0.6), up), (4.4, 2.6, 2.4), 'metal', 0.6) for s in (-1, 1)]
    seams = [box((0, s * (outer + 0.6), up), (4.6, 2.8, 0.18), 'dark') for s in (-1, 1)]
    screws = [screw((x, s * (outer + 0.6), up + 1.2), (0, 0, 1), 0.75) for x in (-1.1, 1.1) for s in (-1, 1)]
    leg = box((0, 0, (6 + up - tube_r) / 2), (4.4, 5, up - tube_r - 6 + 0.8), 'metal', 0.6)
    clamp = box((0, 0, 6.8), (5, 8.5, 2.4), 'metal', 0.6)
    nut = lathe([(0, 0), (0, 1.5), (1.3, 1.5), (1.6, 1.2), (1.6, 0)], 'dark', 6, at=(0, RIGHT * 4.25, 6.8), axis=(0, RIGHT, 0), exact=True)
    bolt_end = lathe([(0, 0), (0, 1.0), (0.8, 1.0), (1.0, 0.7), (1.0, 0)], 'dark', 16, at=(0, -RIGHT * 4.25, 6.8), axis=(0, -RIGHT, 0))
    return part(name, [ring, leg, clamp, nut, bolt_end] + ears + seams + screws, weighted=True)


# ---------------------------------------------------------------- supports

def bipod():
    clamp = box((0, 0, -9.5), (8, 7, 3.5), 'metal', 1)
    pivot = rod((0, -4.5, -12), (0, 4.5, -12), 2.2, 'metal', 14)
    pieces = [clamp, pivot]
    for s in (-1, 1):
        top = Vector((0, s * 3.5, -12))
        knee = Vector((-2, s * 10, -27))
        foot = Vector((-4, s * 15, -41.5))
        pieces += [rod(top, knee, 1.5, 'metal', 10), rod(knee, foot, 1.05, 'metal', 10),
                   lathe([(0, 0), (0, 1.8), (2, 1.8), (2, 0)], 'metal', 12, at=knee, axis=knee - top),
                   sphere(foot, 1.6, 'rubber', (1, 1, 0.7))]
    pieces.append(tube(quad_path((0, -3, -14), [((0, 0, -17), (0, 3, -14))]), 0.45, 'dark'))
    return part('support-bipod', pieces)


def front_rest():
    # A bench front rest: a sandbag on a cradle on a three-legged base.
    # The rifle's fore-end rides at about -10; the feet stand at -37.5.
    bag = box((0, 0, -14), (20, 20, 8), 'rest', 3.5, 3)
    ears = [box((0, s * 8.5, -10), (18, 5, 6), 'rest', 2.2, 3) for s in (-1, 1)]
    cradle = box((0, 0, -19), (21, 19, 2.4), 'metal', 0.8)
    column = rod((0, 0, -20), (0, 0, -31), 2.6, 'metal', 16)
    wheel = lathe([(0, 0), (0, 5), (1.8, 5), (1.8, 0)], 'dark', 20, at=(0, RIGHT * 2.8, -25), axis=(0, RIGHT, 0))
    pieces = [bag, cradle, column, wheel] + ears
    for k in range(3):
        t = k * 2 * math.pi / 3 + math.pi / 2
        foot = Vector((18 * math.cos(t), 18 * math.sin(t), -36))
        pieces += [rod((0, 0, -31), foot, 2, 'metal', 10, 1.5), sphere(foot + Vector((0, 0, -0.4)), 2, 'rubber', (1, 1, 0.7))]
    return part('support-front-rest', pieces)


def sling(name, start, ctrl, end):
    pts = quad_path(start, [(ctrl, end)], 28)
    s = strap(pts, 3, 0.5, 'strap')
    swivels = [lathe([(-0.4, 1.4), (0.4, 1.4), (0.4, 2.2), (-0.4, 2.2)], 'metal', 14, closed=True, at=p, axis=(0, 1, 0)) for p in (pts[0], pts[-1])]
    pieces = [s] + swivels
    if name == 'support-shooting-sling':
        mid = pts[len(pts) // 3]
        pieces.append(box(mid, (3.5, 1.3, 4.2), 'metal', 0.4))
        pieces.append(box(pts[len(pts) // 2], (6, 1.2, 4), 'strap', 0.5))
    return part(name, pieces)


def harness():
    a = strap(quad_path((30, 0, 9), [((60, 0, 44), (100, 0, 6))], 24), 3.2, 0.6, 'strap')
    b = strap(quad_path((E + 10, 0, 4), [((E + 40, 0, 40), (FORE + 20, 0, 3))], 24), 3.2, 0.6, 'strap')
    pad = box((65, 0, 25.5), (14, 1.6, 4.4), 'synthetic', 0.6)
    return part('support-harness', [a, b, pad])


def build():
    reset()
    # Seen up close, so round parts and outlines are cut finer than the range's.
    common.SEG = 2
    common.OUTLINE_ROUNDS = 4
    common.OUTLINE_BEVEL = 4
    mats()
    sporter('stock-hardwood', 'wood')
    sporter('stock-synthetic', 'synthetic')
    sporter('stock-thumbhole', 'wood', hole=True)
    walnut()
    benchrest()
    biathlon()
    chassis()
    laminated_target()
    adjustable()

    bolt_action('bolt-short', ACTION_LENGTH['bolt-short'])
    bolt_action('bolt-medium', ACTION_LENGTH['bolt-medium'])
    bolt_action('bolt-long', ACTION_LENGTH['bolt-long'])
    straight_pull()
    lever_action()
    falling_block()
    break_open()
    pump()
    semi_auto()
    benchrest_special()

    for name in BARREL:
        barrel(name)
    muzzles()

    iron()
    diopter('sights-aperture-rear')
    globe('sights-aperture-front')
    diopter('sights-biathlon-rear', flap=True)
    globe('sights-biathlon-front', hood=True)
    scope('sights-low-scope', 108, 4, 6, 'low')
    scope_ring('sights-low-scope-ring', 4)
    scope('sights-target-scope', 172, 4.5, 8, 'target')
    scope_ring('sights-target-scope-ring', 4.5)
    scope('sights-long-scope', 134, 5.5, 9, 'long')
    scope_ring('sights-long-scope-ring', 5.5)
    scope('sights-benchrest-scope', 190, 4, 7.5, 'bench')
    scope_ring('sights-benchrest-scope-ring', 4)

    bipod()
    front_rest()
    sling('support-carry-sling', (26, 0, -24), ((26 + FORE - 12) / 2, 0, -58), (FORE - 12, 0, -9))
    sling('support-shooting-sling', (A - 10, 0, -20), ((A + FORE - 12) / 2, 0, -44), (FORE - 12, 0, -9))
    harness()


if __name__ == '__main__':
    import bpy
    out = sys.argv[sys.argv.index('--') + 1]
    build()
    total = 0
    for ob in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        n = triangles(ob)
        total += n
        print(f'{ob.name:32s} {n:6d} triangles')
    print(f'{"total":32s} {total:6d} triangles')
    export(out)
