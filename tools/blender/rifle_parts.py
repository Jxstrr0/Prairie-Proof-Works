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

from common import (box, cut, export, lathe, material, outline, part, quad_path, reset, rod,  # noqa: E402
                    sphere, strap, triangles, tube)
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
    'barrel-shop-made': (166, 8.5, 0.85),
}


def mats():
    # Names matter: the game swaps in the theme's colours by material name.
    material('wood', '#a8743f', 0.6)
    material('walnut', '#6e4529', 0.5)
    material('synthetic', '#4b4d4a', 0.85)
    material('metal', '#2a2b2d', 0.35, 0.6)
    material('dark', '#151516', 0.5, 0.4)
    material('rubber', '#1c1c1b', 0.95)
    material('glass', '#1d3347', 0.08, 0.2)
    material('strap', '#8a5a2b', 0.9)
    material('rest', '#8d8a80', 0.85)
    material('paster', '#ffc629', 0.8)


# ---------------------------------------------------------------- stocks

def butt_pad(x0, top, bottom, depth):
    return outline('pad', [[(x0 - 3.5, top, True), (x0 + 1, top, True), (x0 + 1, bottom, True), (x0 - 3.5, bottom, True)]], depth + 0.6, 1.4, 'rubber')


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
    pieces = [body, butt_pad(10, comb + 2.6, -29, depth), stud(40, -26), stud(205, -9.5)]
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
    return part('stock-walnut', [body, tip, butt_pad(10, 8.6, -25, depth), stud(42, -22.5), stud(194, -9)])


def benchrest():
    butt = [(12.5, 7, True), (70, 7), (98, 3.5), (108, -2), (116, -3), (112, -13), (107, -23), (98, -26), (91, -22),
            (80, -24.5), (14.5, -25.5, True), (12.5, -21, True)]
    body = outline('stock-benchrest', [butt], 12, R, 'wood', smooth=True)
    # The wide, flat fore-end that rides the front bag.
    fore = outline('fore', [[(108, -2, True), (243, -2, True), (244, -15.5, True), (120, -15.5, True), (110, -8)]], 20, R, 'wood', smooth=True)
    return part('stock-benchrest', [body, fore, butt_pad(10, 9.6, -28, 12), stud(232, -18)])


def biathlon():
    pts = [(10.5, 11, True), (60, 10), (92, 6), (102, 1), (110, -2), (180, -2), (219, -2, True), (221, -5), (218, -8.5, True),
           (147, -8.5, True), (145, -18, True), (135, -19.5, True), (129, -8), (119, -8.5), (115, -12),
           (110, -27), (102, -30), (95, -27.5), (93, -14), (70, -15.5), (36, -20.5), (12.5, -21.5, True), (10.5, -18, True)]
    body = outline('stock-biathlon', [pts], 12, R, 'wood', smooth=True)
    cheek = outline('cheek', [[(26, 17), (76, 16), (80, 13.5), (26, 13.5)]], 9, 2, 'wood', smooth=True)
    posts = [rod((x, 0, 12), (x, 0, 15), 1, 'metal', 8) for x in (36, 66)]
    # A deep curved butt plate that hooks under the shoulder.
    plate = outline('plate', [[(5, 14.5, True), (10, 14.5, True), (10, -24, True), (8, -26.5), (2.5, -30), (4.5, -23)]], 12.6, 1.4, 'rubber', smooth=True)
    return part('stock-biathlon', [body, cheek, plate, stud(200, -9)] + posts)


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
    pad = butt_pad(9, 11.5, -24.5, 8)
    return part('stock-chassis', [fore, skeleton, riser, grip, well, pad] + risers)


# ---------------------------------------------------------------- actions

def guard(a):
    """Trigger blade and guard bow, with the bottom metal along the stock."""
    blade = tube(quad_path((a + 10, 0, -7), [((a + 11.5, 0, -13), (a + 8, 0, -17.5))]), 0.9, 'metal')
    bow = tube(quad_path((a + 1, 0, -9), [((a + 12, 0, -26), (a + 26, 0, -9))]), 1.1, 'metal')
    plate = box((a + 13, 0, -9.6), (36, 3.4, 1.4), 'metal', 0.5)
    return [blade, bow, plate]


def rail(a, e, top):
    """A slotted scope rail on top of the action."""
    r = box(((a + e) / 2, 0, top - 1.1), (e - a - 4, 6, 2.6), 'metal', 0.5)
    cut(r, [box((x, 0, top + 0.2), (1.6, 8, 1.4), 'metal') for x in range(int(a + 6), int(e - 4), 5)])
    return r


def bolt_action(name, L):
    a, e = A, A + L
    rec = lathe([(a, 0), (a, 6.3), (a + 1.2, 7), (e - 1.5, 7), (e, 6.4), (e, 0)], 'metal', 28)
    # Ejection port on the right, with the bolt showing through it.
    cut(rec, [box((a + L * 0.55, RIGHT * 6, 3.8), (L * 0.34, 6, 5), 'metal', 1)])
    bolt = lathe([(a - 2, 0), (a - 2, 5), (e - 4, 5), (e - 4, 0)], 'dark', 20)
    shroud = lathe([(a - 15, 0), (a - 15, 3.2), (a - 11, 4.6), (a - 2, 5.4), (a, 5.4), (a, 0)], 'metal', 20)
    lug = lathe([(e - 6, 0), (e - 6, 7.4), (e, 7.4), (e, 0)], 'metal', 28)
    handle = rod((a + 7, RIGHT * 4, 1.5), (a + 1, RIGHT * 11.5, -9), 1.3, 'metal', 10, 1.0)
    knob = sphere((a + 0.5, RIGHT * 12, -10.5), 3.2, 'metal', (1, 1, 1.25))
    return part('layout-' + name, [rec, bolt, shroud, lug, handle, knob, rail(a, e, 9.2)] + guard(a))


def straight_pull():
    L = ACTION_LENGTH['straight-pull']
    a, e = A, A + L
    rec = lathe([(a, 0), (a, 6.3), (a + 1.2, 7), (e - 1.5, 7), (e, 6.4), (e, 0)], 'metal', 28)
    cut(rec, [box((a + L * 0.55, RIGHT * 6, 3.8), (L * 0.36, 6, 5), 'metal', 1)])
    bolt = lathe([(a - 2, 0), (a - 2, 5), (e - 4, 5), (e - 4, 0)], 'dark', 20)
    carrier = box((a + 16, RIGHT * 7.4, 1.5), (26, 1.6, 4.5), 'metal', 0.6)
    lever = rod((a + 6, RIGHT * 8, 1.5), (a - 4, RIGHT * 11, 1.5), 1.2, 'metal', 10)
    knob = sphere((a - 5.5, RIGHT * 11.5, 1.5), 3, 'metal')
    shroud = lathe([(a - 8, 0), (a - 8, 4), (a, 5.4), (a, 0)], 'metal', 20)
    return part('layout-straight-pull', [rec, bolt, carrier, lever, knob, shroud, rail(a, e, 9.2)] + guard(a))


def hammer(x, top):
    """A hammer spur at the back of the action."""
    return outline('hammer', [[(x + 3, top - 4, True), (x + 4, top + 1), (x - 1, top + 5), (x - 4.5, top + 5.5), (x - 3, top + 3.5), (x - 1, top - 4, True)]], 3, 0.8, 'metal')


def box_receiver(a, e, low, mat='metal', width=13.4):
    return box(((a + e) / 2, 0, (7 + low) / 2), (e - a, width, 7 - low), mat, 1.8, 3)


def lever_action():
    L = ACTION_LENGTH['lever']
    a, e = A, A + L
    rec = box_receiver(a, e, -9)
    gate = box((a + L * 0.62, RIGHT * 6.75, -3.5), (14, 0.5, 4.5), 'dark', 0.2)
    lever = tube(quad_path((a + 4, 0, -9), [((a + 1, 0, -24), (a + 14, 0, -25)), ((a + 30, 0, -26), (a + 36, 0, -9))]), 1.6, 'metal')
    blade = tube(quad_path((a + 12, 0, -8), [((a + 13, 0, -13), (a + 10, 0, -17))]), 0.9, 'metal')
    # The tube magazine under the barrel, held by a band.
    mag = lathe([(e, 0), (e, 2.6), (e + 92, 2.6), (e + 93, 2.2), (e + 93, 0)], 'metal', 18, at=(0, 0, -7.2))
    band = box((e + 86, 0, -4.5), (4, 7.5, 9.5), 'metal', 1.2)
    return part('layout-lever', [rec, gate, lever, blade, mag, band, hammer(a, 7)])


def falling_block():
    L = ACTION_LENGTH['falling-block']
    a, e = A, A + L
    rec = box(((a + e) / 2, 0, -3), (L, 13.6, 20), 'metal', 2, 3)
    pin = rod((a + L * 0.7, -7, -5), (a + L * 0.7, 7, -5), 1.8, 'metal', 14)
    block = box((a + 6, 0, 2), (6, 13.9, 9), 'dark', 0.8)
    lever = tube(quad_path((a + 32, 0, -13), [((a + 30, 0, -22), (a + 16, 0, -25)), ((a + 2, 0, -27), (a - 2, 0, -21))]), 1.7, 'metal')
    blade = tube(quad_path((a + 14, 0, -12), [((a + 15, 0, -16), (a + 12, 0, -19))]), 0.9, 'metal')
    return part('layout-falling-block', [rec, pin, block, lever, blade, hammer(a + 4, 7)])


def break_open():
    L = ACTION_LENGTH['break-open']
    a, e = A, A + L
    rec = box_receiver(a, e, -8, width=13.8)
    hinge = rod((e - 4, -7.5, -5), (e - 4, 7.5, -5), 3.6, 'metal', 20)
    pin = rod((e - 4, -7.9, -5), (e - 4, 7.9, -5), 1.2, 'dark', 10)
    lever = outline('top-lever', [[(a + 2, 9, True), (a + 14, 9.5), (a + 16, 8, True), (a + 2, 7, True)]], 4, 0.9, 'metal')
    # The barrel's lump under the hinge.
    lump = box((e + 6, 0, -4), (12, 7, 6), 'metal', 1.5)
    return part('layout-break-open', [rec, hinge, pin, lever, lump, hammer(a + 2, 7)] + guard(a))


def pump():
    L = ACTION_LENGTH['pump']
    a, e = A, A + L
    rec = box_receiver(a, e, -9)
    cut(rec, [box((a + L * 0.5, RIGHT * 6.7, 2), (L * 0.32, 4, 5), 'metal', 1)])
    port = box((a + L * 0.5, RIGHT * 5.5, 2), (L * 0.32, 1, 5), 'dark')
    # The ribbed slide under the barrel.
    slide = [box((e + 52, 0, -7.5), (44, 13, 10.5), 'synthetic', 3, 3)]
    slide += [box((x, 0, -7.5), (1.8, 13.8, 11.2), 'synthetic', 0.8) for x in range(int(e + 34), int(e + 72), 5)]
    bars = [rod((e + 32, s * 4.5, -6), (e - 4, s * 4.5, -6), 0.8, 'metal', 8) for s in (-1, 1)]
    mag = lathe([(e, 0), (e, 2.6), (e + 98, 2.6), (e + 99, 2.2), (e + 99, 0)], 'metal', 18, at=(0, 0, -7.2))
    return part('layout-pump', [rec, port, mag] + slide + bars + guard(a))


def semi_auto():
    L = ACTION_LENGTH['semi-auto']
    a, e = A, A + L
    upper = box(((a + e) / 2, 0, 3.5), (L, 11, 7.5), 'metal', 1.5, 3)
    cut(upper, [box((a + L * 0.5, RIGHT * 5.5, 3.5), (L * 0.3, 3, 4), 'metal', 0.8)])
    lower = box(((a + e) / 2 - 2, 0, -4.5), (L - 4, 13, 9), 'metal', 1.5, 3)
    mag = outline('mag', [[(a + 30, -9, True), (a + 46, -9, True), (a + 48, -28), (a + 33, -29.5, True)]], 7.5, 1, 'dark')
    base = box((a + 40.5, 0, -30), (17, 8.5, 2), 'metal', 0.6)
    handle = rod((e - 10, RIGHT * 5.5, 4), (e - 10, RIGHT * 10, 4), 1, 'metal', 8)
    knob = sphere((e - 10, RIGHT * 10.5, 4), 2, 'metal', (1.4, 1, 1))
    return part('layout-semi-auto', [upper, lower, mag, base, handle, knob, rail(a, e, 9.2)] + guard(a))


def benchrest_special():
    L = ACTION_LENGTH['benchrest-special']
    a, e = A, A + L
    rec = lathe([(a, 0), (a, 8), (a + 1.5, 9), (e - 1.5, 9), (e, 8.2), (e, 0)], 'metal', 32)
    flat = box(((a + e) / 2, 0, -5), (L, 14, 8), 'metal', 1.2)
    cut(rec, [box((a + L * 0.45, RIGHT * 8, 3), (L * 0.32, 6, 7), 'metal', 1.2)])
    bolt = lathe([(a - 2, 0), (a - 2, 6), (e - 4, 6), (e - 4, 0)], 'dark', 20)
    shroud = lathe([(a - 10, 0), (a - 10, 4), (a, 6), (a, 0)], 'metal', 20)
    handle = rod((a + 6, RIGHT * 5, 2), (a + 2, RIGHT * 13, -2), 1.3, 'metal', 10)
    knob = sphere((a + 1.5, RIGHT * 14, -2.5), 3, 'metal')
    return part('layout-benchrest-special', [rec, flat, bolt, shroud, handle, knob, rail(a, e, 11)] + guard(a))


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
    pieces = [lathe(prof, 'metal', 24)]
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
    prof = [(0, 0), (0, eye - 0.6), (0.6, eye), (12, eye), (16, tube_r + 1.1), (20, tube_r + 1.1), (21, tube_r), (length - 26, tube_r),
            (length - 14, obj_r), (length - 0.6, obj_r), (length, obj_r - 0.6), (length, 0)]
    body = lathe(prof, 'metal', 32, at=(0, 0, up))
    # A knurled power ring just ahead of the eyepiece.
    ribs = [lathe([(x, tube_r + 1.1), (x + 0.6, tube_r + 1.1), (x + 0.6, tube_r + 1.5), (x, tube_r + 1.5)], 'dark', 32, closed=True, at=(0, 0, up))
            for x in (15.5, 17, 18.5)]
    lens_rear = lathe([(-0.1, 0), (-0.1, eye - 1.4), (0.2, eye - 1.4), (0.2, 0)], 'glass', 24, at=(0, 0, up))
    lens_front = lathe([(length - 1.2, 0), (length - 1.2, obj_r - 1.2), (length + 0.1, obj_r - 1.2), (length + 0.1, 0)], 'glass', 32, at=(0, 0, up))
    mid = length * (0.42 if kind != 'target' else 0.36)
    saddle = box((mid, 0, up), (14, tube_r * 2 + 2, tube_r * 2 + 2), 'metal', 2)
    t_r, t_h = {'low': (2.6, 3.5), 'target': (3.6, 7), 'long': (4.2, 7.5)}[kind]
    top = lathe([(0, 0), (0, t_r), (t_h, t_r), (t_h + 0.6, t_r - 0.6), (t_h + 0.6, 0)], 'metal', 20, at=(mid, 0, up + tube_r + 0.6), axis=(0, 0, 1))
    side = lathe([(0, 0), (0, t_r * 0.9), (t_h * 0.8, t_r * 0.9), (t_h * 0.8 + 0.5, t_r * 0.9 - 0.5), (t_h * 0.8 + 0.5, 0)], 'metal', 20,
                 at=(mid, RIGHT * (tube_r + 0.6), up), axis=(0, RIGHT, 0))
    marks = [box((mid + t_r * math.cos(k * math.pi / 5), t_r * math.sin(k * math.pi / 5), up + tube_r + t_h * 0.6), (0.3, 0.3, t_h * 0.5), 'paster')
             for k in range(10)] if kind != 'low' else []
    pieces = [body, lens_rear, lens_front, saddle, top, side] + ribs + marks
    if kind == 'long':
        pieces.append(lathe([(0, 0), (0, 4.8), (2.5, 4.8), (2.5, 0)], 'metal', 24, at=(mid, -RIGHT * (tube_r + 0.6), up), axis=(0, -RIGHT, 0)))
    if kind == 'target':
        # A sunshade on the front.
        pieces.append(lathe([(length - 0.5, obj_r - 0.2), (length + 18, obj_r - 0.2), (length + 18, obj_r - 0.9), (length - 0.5, obj_r - 0.9)], 'metal', 32,
                            closed=True, at=(0, 0, up)))
    return part(name, pieces)


def scope_ring(name, tube_r):
    up = 20
    ring = lathe([(-2.2, tube_r), (2.2, tube_r), (2.2, tube_r + 1.6), (-2.2, tube_r + 1.6)], 'metal', 28, closed=True, at=(0, 0, up))
    leg = box((0, 0, (6 + up - tube_r) / 2), (4.4, 5, up - tube_r - 6 + 0.8), 'metal', 0.6)
    clamp = box((0, 0, 6.8), (5, 8.5, 2.4), 'metal', 0.6)
    screw = rod((0, -4.8, 6.8), (0, -6.2, 6.8), 1.1, 'dark', 8)
    return part(name, [ring, leg, clamp, screw])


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
    mats()
    sporter('stock-hardwood', 'wood')
    sporter('stock-synthetic', 'synthetic')
    sporter('stock-thumbhole', 'wood', hole=True)
    walnut()
    benchrest()
    biathlon()
    chassis()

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
