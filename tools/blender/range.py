# The range, modelled in Blender: the firing-line shelter, the shooting
# bench, the proof wall, paper target frames at 50 m, steel plates hung on
# their stands further out, the berms, wind flags, distance posts, the
# clubhouse behind the line, and the prairie beyond (fence, round bales,
# grain bins, shelterbelts, a power line). Saved as
# public/assets/models/range.glb. See tools/blender/README.md.
#
# Run:  blender -b -P tools/blender/range.py -- <out.glb>
#       blender -b -P tools/blender/range.py -- <out.glb> <club>
# The second makes one summer club's own landmarks (windrow, brickyard or
# railspur; see "the other clubs" below) for public/assets/models/club-<club>.glb.
#
# Sizes in metres. Blender is z-up: x across (right +), y downrange, z up.
# The game turns it to three.js's y-up with downrange at -z. The rifle on
# the bench sits at x = 0, y = 0, the bench top is 0.84 m up.
#
# Paper and steel targets only: plain rings, circles, squares and diamonds.
# The sky, clouds, the far ground and the grass tufts stay in code
# (src/three/range-scene.ts and src/three/scenery.ts).
#
# Texture positions: timber, concrete, sandbags and the ground pieces get
# them here (box_uvs / top_uvs in common.py), and the game lays its photos
# on by material name (`SCENERY` in src/three/scenery.ts). The scale is
# real: one unit of texture position is one metre.

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh  # noqa: E402
import bpy  # noqa: E402
import common  # noqa: E402
from common import bake, export, from_bm, lathe, material, part, reset, rod, srgb, top_uvs, triangles, tube  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402

rng = random.Random(28)


def box(*args, **kw):
    """common.box, with one cut on rounded edges unless asked: plenty at range distances."""
    if len(args) < 5:
        kw.setdefault('segs', 1)
    return common.box(*args, **kw)


def beam(*args, **kw):
    if len(args) < 7:
        kw.setdefault('segs', 1)
    return common.beam(*args, **kw)


def mats():
    material('concrete', '#b3aea3', 0.95)
    material('timber', '#86643f', 0.85)
    material('timber-light', '#a88660', 0.85)
    material('roof', '#9aa0a5', 0.4, 0.7)
    material('steel', '#ece9df', 0.55, 0.1)
    material('frame', '#3b3d40', 0.6, 0.5)
    material('bolt', '#5d6064', 0.45, 0.8)
    material('card', '#efe3c4', 1)          # the game paints target rings on this
    material('backer', '#b89a6b', 1)
    material('earth', '#ffffff', 1)         # coloured per point (grass on top, earth on the sides)
    material('flag', '#d2553a', 0.9)
    material('stripe', '#e08a2c', 0.8)
    material('white', '#f2efe6', 0.8)
    material('paint', '#e9e4d6', 0.9)       # the clubhouse's painted siding
    material('trim', '#7a3b46', 0.8)        # its trim and door
    material('glass', '#2b3338', 0.15, 0.3)
    material('dark', '#1d1e1f', 0.7)
    material('sandbag', '#9e8660', 1)
    material('bale', '#d2b46e', 1)
    material('bin', '#c7ccd0', 0.35, 0.7)
    material('pole', '#6b5640', 0.9)
    material('leaves', '#ffffff', 1)        # coloured per point (the shelterbelts)
    material('bark', '#5a4a3c', 1)


def bolt(at, axis, r=0.014, length=0.02):
    """A carriage bolt head, poking out of a timber along `axis`."""
    a = Vector(at)
    return lathe([(0, 0), (0, r), (length, r * 0.6), (length, 0)], 'bolt', 6, at=a, axis=axis, name='bolt', exact=True)


# ---------------------------------------------------------------- the firing line

def shelter():
    timber = []
    other = []
    # The pad, with saw-cut joints every 2.4 m.
    pad = box((0, -0.6, 0.06), (9, 5.2, 0.12), 'concrete', 0.03)
    other.append(pad)
    for x in (-2.4, 0, 2.4):
        other.append(box((x, -0.6, 0.121), (0.012, 5.18, 0.002), 'dark'))
    other.append(box((0, -0.6 - 0.2, 0.121), (8.98, 0.012, 0.002), 'dark'))
    posts = [(x, y) for x in (-3.6, 0, 3.6) for y in (1.6, -2.6)]
    for x, y in posts:
        if x == 0 and y > 0:
            continue  # no post in the middle of the front: it would sit in front of the bench
        top = 2.86 if y > 0 else 3.16
        timber.append(box((x, y, 0.12 + top / 2), (0.16, 0.16, top), 'timber', 0.015))
        # A galvanised post base bolted to the pad.
        other.append(box((x, y, 0.17), (0.2, 0.2, 0.1), 'roof', 0.005))
        for s in (-1, 1):
            other.append(bolt((x + s * 0.101, y, 0.18), (s, 0, 0)))
    # Beams along the front and back, doubled, bolted through the posts.
    for y in (1.6, -2.6):
        z = 2.92 if y > 0 else 3.22
        for side in (-1, 1):
            timber.append(box((0, y + side * 0.105, z), (7.9, 0.05, 0.25), 'timber', 0.01))
        for x in (-3.6, 0, 3.6):
            if x == 0 and y > 0:
                continue
            for dz in (-0.06, 0.06):
                other.append(bolt((x, y + 0.13, z + dz), (0, 1, 0)))
                other.append(bolt((x, y - 0.13, z + dz), (0, -1, 0)))
        # Knee braces from the posts up to the beam.
        for x, s in ((-3.6, 1), (3.6, -1), (0, 1), (0, -1)):
            if x == 0 and y > 0:
                continue
            timber.append(beam((x + s * 0.08, y, z - 0.85), (x + s * 0.75, y, z - 0.14), 0.09, 0.09, 'timber', 0.01))
    # Rafters, front to back, sloping up to the back beam.
    xs = [-3.9 + i * 0.65 for i in range(13)]
    for x in xs:
        timber.append(beam((x, 1.95, 3.09), (x, -2.95, 3.43), 0.05, 0.18, 'timber-light', 0.006))
    # Purlins across the rafters, under the roof sheets.
    for k in range(6):
        t = k / 5
        y = 1.85 - t * 4.7
        z = 3.18 + t * 0.33
        timber.append(box((0, y, z + 0.03), (8.3, 0.06, 0.04), 'timber-light', 0.005))
    # Corrugated metal roof, sloping down towards the targets.
    bm = bmesh.new()
    cols = []
    pitch = 0.076
    xs = [-4.2 + i * pitch / 3 for i in range(int(8.4 / (pitch / 3)) + 1)]
    for x in xs:
        bump = math.sin(x * 2 * math.pi / pitch) * 0.012
        cols.append([bm.verts.new((x, y, z + bump)) for y, z in ((2.05, 3.25), (-3.05, 3.6))])
    for c0, c1 in zip(cols, cols[1:]):
        bm.faces.new((c0[0], c1[0], c1[1], c0[1]))
    roof = from_bm(bm, 'roof', 'roof')
    solid = roof.modifiers.new('thick', 'SOLIDIFY')
    solid.thickness = 0.006
    other.append(bake(roof))
    # Fascia board and a gutter along the low edge.
    timber.append(box((0, 2.05, 3.17), (8.5, 0.035, 0.18), 'timber-light', 0.006))
    gutter = lathe([(0, 0), (0, 0.055), (8.5, 0.055), (8.5, 0)], 'roof', 12, at=(-4.25, 2.12, 3.12), axis=(1, 0, 0))
    other.append(gutter)
    other.append(rod((4.2, 2.12, 3.1), (4.2, 2.12, 0.15), 0.035, 'roof', 10))  # downspout
    # The range rules board on the back beam's post.
    other += rules_board((-3.6, -2.7, 1.6))
    return part('shelter', timber + other, smooth_angle=25, uvs=1.0)


def rules_board(at, facing=-1):
    """A painted board with the range rules on it, shown as plain lines (no
    words). facing=-1 faces back, away from the targets, to the people
    behind the line."""
    x, y, z = at
    f = facing
    out = [box((x, y, z), (0.9, 0.03, 0.66), 'white', 0.008)]
    out.append(box((x, y + f * 0.016, z + 0.26), (0.9, 0.005, 0.12), 'flag'))
    for k in range(6):
        w = 0.66 if k % 3 else 0.48
        out.append(box((x - 0.33 + w / 2, y + f * 0.017, z + 0.12 - k * 0.07), (w, 0.004, 0.02), 'dark'))
    return out


def bench():
    pieces = []
    # A heavy timber top of planks with small gaps, on braced legs.
    for i, x in enumerate((-0.6, -0.3, 0, 0.3, 0.6)):
        pieces.append(box((x, 0, 0.805), (0.29, 0.9, 0.07), 'timber' if i % 2 else 'timber-light', 0.012, 3))
    # Cleats under the top, across the planks.
    for y in (-0.34, 0.34):
        pieces.append(box((0, y, 0.75), (1.5, 0.07, 0.05), 'timber', 0.008))
    for x in (-0.66, 0.66):
        for y in (-0.36, 0.36):
            pieces.append(box((x, y, 0.385), (0.09, 0.09, 0.73), 'timber', 0.012, 3))
            pieces.append(bolt((x + (0.046 if x > 0 else -0.046), y, 0.7), (1 if x > 0 else -1, 0, 0), 0.01))
        pieces.append(box((x, 0, 0.2), (0.06, 0.72, 0.08), 'timber', 0.008))
        # A diagonal brace on each end.
        pieces.append(beam((x, -0.3, 0.24), (x, 0.3, 0.68), 0.04, 0.07, 'timber', 0.006))
    pieces.append(box((0, 0.36, 0.62), (1.3, 0.05, 0.1), 'timber', 0.008))
    # The stool behind it: a round seat on three splayed steel legs with a foot ring.
    seat = lathe([(0, 0), (0, 0.17), (0.035, 0.18), (0.05, 0.17), (0.055, 0)], 'timber-light', 24, at=(0.1, -0.72, 0.44), axis=(0, 0, 1))
    pieces.append(seat)
    for k in range(3):
        t = k * 2 * math.pi / 3 + 0.3
        pieces.append(rod((0.1 + 0.08 * math.cos(t), -0.72 + 0.08 * math.sin(t), 0.44), (0.1 + 0.22 * math.cos(t), -0.72 + 0.22 * math.sin(t), 0), 0.014, 'frame', 8))
    ring = []
    for k in range(25):
        t = k * 2 * math.pi / 24
        ring.append(Vector((0.1 + 0.15 * math.cos(t), -0.72 + 0.15 * math.sin(t), 0.15)))
    pieces.append(tube(ring, 0.009, 'frame', 6))
    return part('bench', pieces, smooth_angle=25, uvs=0.7)


def bag(centre, size, seed, ears=True):
    """A sandbag: a soft, lumpy pillow of hessian, tied off at the ends."""
    cx, cy, cz = centre
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=5, use_grid_fill=True)
    for v in bm.verts:
        x, y, z = v.co
        # Round the cube off towards a ball (a pillow), squeeze the ends a
        # little where they're tied, and add a few soft lumps of sand.
        r = Vector((x, y, z))
        ball = r.normalized() * 0.5 if r.length else r
        r = r.lerp(ball, 0.55)
        pinch = 1 - 0.22 * (abs(y) * 2) ** 4
        lump = 1 + noise.noise(Vector((x * 3 + seed, y * 3, z * 3))) * 0.05
        v.co = Vector((r.x * sx * pinch * lump, r.y * sy, r.z * sz * pinch * lump))
        v.co.z = max(v.co.z, -sz * 0.4)  # it sags flat on the bench
    bmesh.ops.translate(bm, vec=Vector(centre), verts=bm.verts)
    ob = from_bm(bm, 'bag', 'sandbag')
    out = [ob]
    if ears:
        for s in (-1, 1):
            out.append(lathe([(0, 0), (0, sx * 0.14), (0.02, sx * 0.09), (0.035, sx * 0.16), (0.05, 0)], 'sandbag', 10, at=(cx, cy + s * sy * 0.45, cz - sz * 0.05), axis=(0, s, 0)))
    return out


def sandbags():
    # A front bag under the fore-end (hidden when the rifle has a bipod or
    # front rest) and a spare rear bag at the end of the bench.
    part('sandbag-front', bag((0, 0.3, 0.875), (0.2, 0.24, 0.09), 1.0), smooth_angle=80, uvs=0.25)
    part('sandbag-rear', bag((-0.58, -0.25, 0.885), (0.17, 0.22, 0.1), 2.0), smooth_angle=80, uvs=0.25)


def proof_wall():
    # Thick board-formed concrete. Proof shots are fired remotely from behind it.
    pieces = [box((3.1, 0.9, 1.32), (0.35, 2.4, 2.4), 'concrete', 0.03)]
    pieces.append(box((3.1, 0.9 + 1.25, 1.32), (1.6, 0.3, 2.4), 'concrete', 0.03))
    # A steel cap along the top.
    pieces.append(box((3.1, 0.9, 2.53), (0.39, 2.42, 0.03), 'roof', 0.005))
    pieces.append(box((3.1, 2.15, 2.53), (1.64, 0.32, 0.03), 'roof', 0.005))
    # Form-tie holes in rows, as left by the forms.
    for row in range(3):
        for k in range(4):
            pieces.append(lathe([(0, 0), (0, 0.016), (0.01, 0.016), (0.01, 0)], 'dark', 8, at=(2.925, -0.1 + k * 0.65, 0.5 + row * 0.75), axis=(-1, 0, 0)))
    # A viewing slot of thick glass in a steel frame, and a band of safety stripes.
    pieces.append(box((2.925, 0.9, 1.7), (0.012, 0.68, 0.2), 'frame', 0.004))
    pieces.append(box((2.918, 0.9, 1.7), (0.006, 0.6, 0.12), 'glass'))
    for i in range(8):
        pieces.append(box((2.922, 0.9 - 1.05 + i * 0.3, 0.35), (0.005, 0.15, 0.12), 'stripe'))
    # The proof stand downrange of the wall: a steel cradle on a block.
    pieces.append(box((3.6, 2.6, 0.45), (0.6, 0.6, 0.9), 'concrete', 0.03))
    pieces.append(box((3.6, 2.6, 0.95), (0.18, 0.5, 0.1), 'frame', 0.01))
    for y in (2.42, 2.78):
        pieces.append(box((3.6, y, 1.03), (0.12, 0.06, 0.1), 'frame', 0.008))
        for s in (-1, 1):
            pieces.append(bolt((3.6 + s * 0.061, y, 1.05), (s, 0, 0), 0.008))
    # The firing cable, in a gentle sag to the wall.
    cable = [Vector((3.3, 2.5, 0.92)).lerp(Vector((3.1, 2.1, 0.2)), t / 8) + Vector((0, 0, -0.08 * math.sin(math.pi * t / 8))) for t in range(9)]
    pieces.append(tube(cable, 0.01, 'dark', 6))
    return part('proof-wall', pieces, smooth_angle=25, uvs=1.2)


# ---------------------------------------------------------------- downrange

def paper_frames():
    pieces = []
    for x in (-3, 0, 3):
        y = 50
        for sx in (-0.82, 0.82):
            pieces.append(box((x + sx, y, 1.2), (0.08, 0.08, 2.4), 'timber', 0.01))
        for z in (0.82, 2.38):
            pieces.append(box((x, y, z), (1.75, 0.05, 0.07), 'timber-light', 0.01))
        pieces.append(box((x, y + 0.04, 1.6), (1.62, 0.02, 1.62), 'backer'))
        # Spring clips holding the card's corners.
        for dx in (-0.72, 0.72):
            for dz in (-0.72, 0.72):
                pieces.append(box((x + dx, y - 0.04, 1.6 + dz), (0.05, 0.012, 0.05), 'frame', 0.004))
        # A plank to stand the frame on, with stakes, and a number board on top.
        pieces.append(box((x, y, 0.04), (2, 0.25, 0.08), 'timber', 0.01))
        for sx in (-0.9, 0.9):
            pieces.append(box((x + sx, y - 0.16, 0.12), (0.04, 0.04, 0.26), 'timber-light', 0.005))
        pieces.append(box((x, y, 2.58), (0.36, 0.03, 0.3), 'white', 0.006))
        # The lane number, as plain bars (one, two or three).
        n = int((x + 3) / 3) + 1
        for k in range(n):
            pieces.append(box((x + (k - (n - 1) / 2) * 0.08, y - 0.016, 2.58), (0.035, 0.004, 0.2), 'dark'))
    part('frames', pieces, smooth_angle=25, uvs=0.8)
    # The cards: flat squares with plain texture positions, painted in the game.
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    for x in (-3, 0, 3):
        vs = [bm.verts.new((x + dx, 49.97, 1.6 + dz)) for dx, dz in ((-0.75, -0.75), (0.75, -0.75), (0.75, 0.75), (-0.75, 0.75))]
        f = bm.faces.new(vs)
        for loop, (u, v) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
            loop[uv].uv = (u, v)
    ob = from_bm(bm, 'cards', 'card')
    ob.name = 'cards'


def plate_shape(kind, size):
    """The outline of a steel plate: a plain circle, square or diamond (in x, z)."""
    if kind == 'circle':
        return [(size * math.cos(t * math.pi / 24), size * math.sin(t * math.pi / 24)) for t in range(48)]
    if kind == 'square':
        return [(-size, -size), (size, -size), (size, size), (-size, size)]
    return [(0, -size * 1.3), (size * 1.3, 0), (0, size * 1.3), (-size * 1.3, 0)]


def chain(a, b, links=5, r=0.03, wire=0.006):
    """A short hanging chain of round links from a to b."""
    a, b = Vector(a), Vector(b)
    out = []
    d = b - a
    for k in range(links):
        c = a + d * ((k + 0.5) / links)
        pts = []
        for i in range(9):
            t = i * 2 * math.pi / 8
            pts.append(c + Vector((math.cos(t) * r * 0.55, 0, math.sin(t) * r)) if k % 2 == 0 else c + Vector((0, math.cos(t) * r * 0.55, math.sin(t) * r)))
        out.append(tube(pts, wire, 'frame', 3))
    return out


def steel():
    plates = [(-13, 110, 'circle'), (-8.5, 115, 'square'), (8.5, 112, 'diamond'), (13, 118, 'circle')]
    pieces = []
    for x, y, kind in plates:
        size = 0.55 if kind != 'circle' else 0.6
        # The plate, 2 cm thick with a softened edge, a little tilted forward so hits go into the ground.
        bm = bmesh.new()
        pts = plate_shape(kind, size)
        front = [bm.verts.new((x + px, y, 1.45 + pz)) for px, pz in pts]
        back = [bm.verts.new((x + px, y + 0.02, 1.45 + pz)) for px, pz in pts]
        bm.faces.new(front)
        bm.faces.new(list(reversed(back)))
        n = len(pts)
        for i in range(n):
            bm.faces.new((front[i], back[i], back[(i + 1) % n], front[(i + 1) % n]))
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(x, y, 1.45), matrix=Matrix.Rotation(math.radians(-8), 3, 'X'))
        pieces.append(from_bm(bm, 'plate', 'steel'))
        top = 1.45 + size * 1.3 + 0.35
        # An A-frame stand of square tube behind it, on flat feet.
        for sx in (-1, 1):
            for fy in (0.5, -0.2):
                foot = (x + sx * 0.9, y + fy, 0.02)
                pieces.append(beam(foot, (x + sx * 0.75, y + 0.15, top), 0.06, 0.06, 'frame'))
                pieces.append(box(foot, (0.16, 0.16, 0.02), 'frame'))
            pieces.append(beam((x + sx * 0.86, y + 0.4, 0.5), (x + sx * 0.86, y - 0.12, 0.5), 0.04, 0.04, 'frame'))
        pieces.append(beam((x - 0.85, y + 0.15, top), (x + 0.85, y + 0.15, top), 0.07, 0.07, 'frame'))
        # Two chains from the crossbar to tabs on the plate.
        for sx in (-0.25, 0.25):
            tab = (x + sx, y + 0.01, 1.45 + size * 0.85)
            pieces += chain((x + sx, y + 0.15, top - 0.04), tab)
            pieces.append(box(tab, (0.05, 0.03, 0.08), 'steel'))
        # Splash of white paint on the ground below, in a ragged patch.
        bm = bmesh.new()
        ring = []
        for i in range(18):
            t = i * 2 * math.pi / 18
            r = 0.55 * (1 + 0.35 * noise.noise(Vector((math.cos(t) * 2 + x, math.sin(t) * 2, y))))
            ring.append(bm.verts.new((x + math.cos(t) * r * 1.2, y - 0.4 + math.sin(t) * r * 0.6, 0.015)))
        bm.faces.new(ring)
        pieces.append(from_bm(bm, 'splash', 'white'))
    part('steel', pieces, smooth_angle=25)


def mound(name, cx, cy, width, depth, height, top, seed, colour_top='#b6a067', colour_side='#9b7f58', nx=36, ny=12, turn=False):
    """An earth berm: flat-topped, with sloping sides and rounded ends, a little lumpy.
    It runs across the range; turn=True runs it downrange instead."""
    bm = bmesh.new()
    grid = []
    for j in range(ny + 1):
        row = []
        v = j / ny
        for i in range(nx + 1):
            u = i / nx
            x = cx + (u - 0.5) * width
            y = cy + (v - 0.5) * depth
            # Height across the depth: up a slope, along the top, down the back.
            d = abs(v - 0.5) * 2
            flat = top / depth
            across = 1 if d < flat else max(0.0, 1 - (d - flat) / (1 - flat))
            along = min(1.0, (0.5 - abs(u - 0.5)) * width / (height * 1.6))
            h = height * smooth(across) * smooth(max(0.0, along))
            # Big gentle lumps, then smaller bumps on top: earth pushed up by a loader.
            h += noise.noise(Vector((x * 0.25 + seed, y * 0.25, 0))) * 0.12 * height * smooth(across)
            h += noise.noise(Vector((x * 1.3 + seed, y * 1.3, 4))) * 0.06 * smooth(across) * min(1.0, height / 3)
            row.append(bm.verts.new((x, y, max(0.0, h) - 0.02)))
        grid.append(row)
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    if turn:
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(cx, cy, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Z'))
    ob = from_bm(bm, name, 'earth')
    ob.data.shade_smooth()
    paint(ob, colour_top, colour_side)
    top_uvs(ob, 2.0)
    return ob


def smooth(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def paint(ob, top_hex, side_hex):
    """Colours each point: dry grass where it's flat, bare earth on slopes,
    in patches, with a darker band of scuffed earth at the foot."""
    me = ob.data
    attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = attr
    me.color_attributes.default_color_name = attr.name
    top, side = srgb(top_hex), srgb(side_hex)
    for v in me.vertices:
        patch = noise.noise(v.co * 0.35) * 0.25
        k = smooth((v.normal.z - 0.6 + patch) / 0.35)
        jitter = 1 + (noise.noise(v.co * 0.9) * 0.1)
        foot = 0.86 + 0.14 * smooth(v.co.z / 0.6)
        attr.data[v.index].color = tuple(min(1.0, (side[c] + (top[c] - side[c]) * k) * jitter * foot) for c in range(3)) + (1.0,)


def berms():
    pieces = [
        mound('berm-paper', 0, 57, 13, 6, 3.2, 1.6, 1.0, nx=48, ny=20),
        mound('berm-steel', 2, 128, 64, 12, 8.5, 3, 2.0, nx=90, ny=20),
    ]
    part('berms', pieces, smooth_angle=80)
    # Long, low side berms down both edges of the range (a piece of their
    # own, so an open club can leave them out).
    sides = [mound('berm-side', sx * 17, 64, 116, 5, 2.2, 1.2, 3.0 + sx, nx=80, ny=10, turn=True) for sx in (-1, 1)]
    part('sideberms', sides, smooth_angle=80)


def flags():
    pieces = []
    # Wind flags on tall poles down the lane: the shooter reads the wind from these.
    for x, y, lean in ((-10.5, 24, 0.4), (10.5, 52, 0.25), (-10.5, 80, 0.55), (10.5, 104, 0.35)):
        pieces.append(rod((x, y, 0), (x, y, 4.2), 0.035, 'pole', 6))
        pieces.append(lathe([(0, 0), (0, 0.05), (0.05, 0.05), (0.07, 0)], 'pole', 10, at=(x, y, 4.2), axis=(0, 0, 1)))
        # Guy wires down to stakes, so the pole stands in a strong wind.
        for t in (0.4, 2.5, 4.6):
            pieces.append(rod((x, y, 3.0), (x + 1.4 * math.cos(t), y + 1.4 * math.sin(t), 0), 0.005, 'dark', 4))
        pieces += pennant((x, y, 4.15), lean)
    # The red range flag by the shelter: the range is in use.
    pieces.append(rod((-5.2, 2.2, 0), (-5.2, 2.2, 5.5), 0.045, 'white', 12))
    pieces.append(lathe([(0, 0), (0, 0.06), (0.06, 0.06), (0.09, 0)], 'white', 12, at=(-5.2, 2.2, 5.5), axis=(0, 0, 1)))
    pieces += pennant((-5.2, 2.2, 5.45), 0.3, length=1.2, height=0.75, shape='square')
    # Distance posts every 25 m, white with dark bands (one band per 25 m).
    for k in range(1, 5):
        for x in (-12.5, 12.5):
            pieces.append(box((x, 25 * k, 0.6), (0.14, 0.14, 1.2), 'white', 0.02))
            for b in range(k):
                pieces.append(box((x, 25 * k, 1.05 - b * 0.18), (0.15, 0.15, 0.08), 'dark', 0.004))
    return part('flags', pieces, smooth_angle=30)


def pennant(at, lean, length=1.0, height=0.5, shape='tri'):
    """A cloth flag blowing to the left, with a gentle ripple."""
    x0, y0, z0 = at
    bm = bmesh.new()
    cols = 14
    rows = []
    for i in range(cols + 1):
        u = i / cols
        h = height * (1 - u) if shape == 'tri' else height
        ripple = math.sin(u * math.pi * 2.2) * 0.06 * u
        x = x0 - u * length * math.cos(lean)
        y = y0 + ripple
        z_top = z0 - u * length * math.sin(lean) * 0.4
        rows.append([bm.verts.new((x, y, z_top)), bm.verts.new((x, y, z_top - max(h, 0.01)))])
    for r0, r1 in zip(rows, rows[1:]):
        bm.faces.new((r0[0], r1[0], r1[1], r0[1]))
    ob = from_bm(bm, 'flag', 'flag')
    solid = ob.modifiers.new('thick', 'SOLIDIFY')
    solid.thickness = 0.01
    return [bake(ob)]


def lane():
    """The mown lane from the firing line to the steel, in stripes like a cut field."""
    bm = bmesh.new()
    col = bm.verts.layers.float_color.new('Col')
    for i in range(13):
        x0 = -13 + i * 2
        shade = srgb('#d9c48e' if i % 2 else '#cdb67f')
        for y0, y1, tint in ((-1, 46, 1.0), (46, 54, 0.88), (54, 128, 1.0)):
            vs = [bm.verts.new(v) for v in ((x0, y0, 0.012), (x0 + 2, y0, 0.012), (x0 + 2, y1, 0.012), (x0, y1, 0.012))]
            for v in vs:
                v[col] = tuple(c * tint for c in shade[:3]) + (1.0,)
            bm.faces.new(vs)
    # Worn paths: a trodden track down the middle to the frames, and the walk to the steel.
    for (x0, x1, y0, y1) in ((-0.5, 0.5, 2.6, 46), (-11.5, -10.5, 54, 106)):
        vs = [bm.verts.new(v) for v in ((x0, y0, 0.016), (x1, y0, 0.016), (x1, y1, 0.016), (x0, y1, 0.016))]
        for v in vs:
            v[col] = srgb('#b9a073')[:3] + (1.0,)
        bm.faces.new(vs)
    ob = from_bm(bm, 'lane', 'earth')
    attrs = ob.data.color_attributes
    attrs.active_color = attrs['Col']
    attrs.default_color_name = 'Col'
    top_uvs(ob, 2.0)
    return ob


# ---------------------------------------------------------------- behind the line

def clubhouse():
    """The club's little hall behind the line, off to the right: painted board
    and batten siding, a shingled gable roof, a door, windows and a stovepipe."""
    timber = []
    other = []
    cx, cy = 14.5, -10.5
    w, d, h = 7.0, 4.6, 2.7
    # The walls: a painted box, with battens down it every 30 cm.
    other.append(box((cx, cy, h / 2 + 0.25), (w, d, h), 'paint', 0.02))
    for k in range(int(w / 0.3) + 1):
        x = cx - w / 2 + k * 0.3
        for y in (cy - d / 2 - 0.012, cy + d / 2 + 0.012):
            other.append(box((x, y, h / 2 + 0.25), (0.05, 0.025, h), 'paint'))
    for k in range(int(d / 0.3) + 1):
        y = cy - d / 2 + k * 0.3
        for x in (cx - w / 2 - 0.012, cx + w / 2 + 0.012):
            other.append(box((x, y, h / 2 + 0.25), (0.025, 0.05, h), 'paint'))
    # A low concrete footing and trim at the corners.
    other.append(box((cx, cy, 0.13), (w + 0.1, d + 0.1, 0.26), 'concrete', 0.01))
    for sx in (-1, 1):
        for sy in (-1, 1):
            other.append(box((cx + sx * (w / 2 + 0.02), cy + sy * (d / 2 + 0.02), h / 2 + 0.25), (0.1, 0.1, h), 'trim', 0.006))
    # The gable roof, ridge running across (x), with eaves.
    ridge = h + 0.25 + 1.5
    eave = h + 0.25
    for s in (-1, 1):
        a = Vector((cx - w / 2 - 0.35, cy + s * (d / 2 + 0.4), eave - 0.15))
        b = Vector((cx + w / 2 + 0.35, cy, ridge))
        bm = bmesh.new()
        rows = 9
        for r in range(rows):
            # Shingles in overlapping rows, each a little stepped.
            t0, t1 = r / rows, (r + 1) / rows
            y0 = cy + s * (d / 2 + 0.4) * (1 - t0)
            y1 = cy + s * (d / 2 + 0.4) * (1 - t1)
            z0 = (eave - 0.15) + (ridge - eave + 0.15) * t0
            z1 = (eave - 0.15) + (ridge - eave + 0.15) * t1
            vs = [bm.verts.new(p) for p in ((a.x, y0, z0), (b.x, y0, z0), (b.x, y1, z1 + 0.03), (a.x, y1, z1 + 0.03))]
            bm.faces.new(vs if s < 0 else list(reversed(vs)))
        sh = from_bm(bm, 'roof', 'dark')
        solid = sh.modifiers.new('thick', 'SOLIDIFY')
        solid.thickness = 0.04
        other.append(bake(sh))
    # The gable ends, filled in.
    for x in (cx - w / 2, cx + w / 2):
        bm = bmesh.new()
        vs = [bm.verts.new(p) for p in ((x, cy - d / 2, eave), (x, cy + d / 2, eave), (x, cy, ridge - 0.05))]
        bm.faces.new(vs)
        g = from_bm(bm, 'gable', 'paint')
        solid = g.modifiers.new('thick', 'SOLIDIFY')
        solid.thickness = 0.08
        other.append(bake(g))
    # Facing the line (Blender +y): a door, two windows, and a little porch.
    fy = cy + d / 2 + 0.03
    other.append(box((cx - 1.6, fy, 1.3), (0.95, 0.06, 2.05), 'trim', 0.01))
    other.append(box((cx - 1.6, fy + 0.035, 1.35), (0.7, 0.02, 0.5), 'glass'))
    other.append(lathe([(0, 0), (0, 0.03), (0.05, 0.03), (0.05, 0)], 'bolt', 8, at=(cx - 1.25, fy + 0.03, 1.2), axis=(0, 1, 0)))
    for x in (cx + 0.4, cx + 2.2):
        other.append(box((x, fy, 1.7), (1.2, 0.06, 0.9), 'trim', 0.01))
        other.append(box((x, fy + 0.02, 1.7), (1.06, 0.05, 0.76), 'glass'))
        other.append(box((x, fy + 0.05, 1.7), (0.03, 0.02, 0.76), 'trim'))
        other.append(box((x, fy + 0.08, 1.2), (1.3, 0.16, 0.05), 'trim', 0.006))
    # Porch deck and steps.
    for k in range(9):
        timber.append(box((cx - 1.6 + (k - 4) * 0.16, fy + 0.7, 0.3), (0.15, 1.3, 0.05), 'timber-light', 0.006))
    timber.append(box((cx - 1.6, fy + 1.5, 0.14), (1.4, 0.3, 0.05), 'timber-light', 0.006))
    for sx in (-0.7, 0.7):
        timber.append(box((cx - 1.6 + sx, fy + 1.3, 1.3), (0.1, 0.1, 2.0), 'timber', 0.01))
    timber.append(box((cx - 1.6, fy + 0.7, 2.35), (1.6, 1.4, 0.06), 'timber-light', 0.01))
    # A stovepipe through the roof.
    other.append(rod((cx + 1.8, cy - 0.6, eave + 0.4), (cx + 1.8, cy - 0.6, ridge + 0.6), 0.08, 'bolt', 12))
    other.append(lathe([(0, 0), (0, 0.16), (0.1, 0.1), (0.12, 0)], 'bolt', 12, at=(cx + 1.8, cy - 0.6, ridge + 0.62), axis=(0, 0, 1)))
    # A picnic table beside it, and an oil drum for spent targets.
    tx, ty = cx - 5.5, cy + 2.5
    for k in range(5):
        timber.append(box((tx, ty + (k - 2) * 0.15, 0.75), (1.9, 0.14, 0.04), 'timber-light', 0.006))
    for s in (-1, 1):
        for k in range(2):
            timber.append(box((tx, ty + s * (0.55 + k * 0.15), 0.45), (1.9, 0.14, 0.04), 'timber-light', 0.006))
        for lx in (-0.75, 0.75):
            timber.append(beam((tx + lx, ty + s * 0.75, 0.0), (tx + lx, ty - s * 0.25, 0.75), 0.05, 0.1, 'timber', 0.006))
        timber.append(box((tx + s * 0.75, ty, 0.42), (0.05, 1.6, 0.1), 'timber', 0.006))
    drum = lathe([(0, 0), (0, 0.29), (0.02, 0.3), (0.3, 0.3), (0.32, 0.29), (0.34, 0.3), (0.56, 0.3), (0.58, 0.29), (0.6, 0.3), (0.86, 0.3), (0.88, 0.29), (0.88, 0)], 'trim', 20, at=(tx + 1.6, ty - 1.0, 0), axis=(0, 0, 1))
    other.append(drum)
    return part('clubhouse', timber + other, smooth_angle=30, uvs=1.0)


# ---------------------------------------------------------------- the prairie beyond

def tree(cx, cy, height, spread, seed, kind='poplar'):
    """A shelterbelt tree: a trunk and a lumpy crown of a few soft blobs,
    coloured per point (sunlit tips light, the inside dark)."""
    a, b = Vector((cx, cy, 0)), Vector((cx, cy, height * 0.45))
    trunk = lathe([(0, 0), (0, spread * 0.07), ((b - a).length, spread * 0.04), ((b - a).length, 0)], 'bark', 4, at=a, axis=b - a, exact=True)
    bm = bmesh.new()
    # The crown: a cluster of small leafy clumps in a tall egg (a poplar) or
    # a low dome (a shrub), each clump pushed about a little, so the outline
    # is ragged like leaves and not a smooth ball.
    blobs = 11 if kind == 'poplar' else 6
    for k in range(blobs):
        t = rng.random()
        if kind == 'poplar':
            z = height * (0.38 + 0.55 * t)
            reach = spread * 0.3 * math.sin(math.pi * (0.15 + 0.8 * t))
            r = spread * rng.uniform(0.3, 0.42)
        else:
            z = height * (0.3 + 0.45 * t)
            reach = spread * 0.4 * (1 - t * 0.5)
            r = spread * rng.uniform(0.34, 0.44)
        a = rng.random() * 2 * math.pi
        m = Matrix.Translation((cx + math.cos(a) * reach, cy + math.sin(a) * reach, z)) @ Matrix.Diagonal((r, r, r * (1.3 if kind == 'poplar' else 0.9), 1))
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0, matrix=m)
    for v in bm.verts:
        n = noise.noise(v.co * 0.9 + Vector((seed, 0, 0)))
        v.co += (v.co - Vector((cx, cy, v.co.z))).normalized() * n * spread * 0.12
    crown = from_bm(bm, 'crown', 'leaves')
    me = crown.data
    # Light it as one soft round mass, not as many little balls: every
    # point's normal leans out from the middle of the crown. Then colour it,
    # sunlit and pale at the top and outside, dark and deep underneath.
    mid_z = height * (0.65 if kind == 'poplar' else 0.5)
    squash = 1.6 if kind == 'poplar' else 0.8
    normals = []
    attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = attr
    me.color_attributes.default_color_name = attr.name
    dark, light = srgb('#3f4a2c'), srgb('#a3a06a')
    tint = rng.uniform(-0.06, 0.06)
    for v in me.vertices:
        out = Vector((v.co.x - cx, v.co.y - cy, (v.co.z - mid_z) / squash))
        out = out.normalized() if out.length > 1e-6 else Vector((0, 0, 1))
        n = (out * 0.8 + v.normal * 0.2).normalized()
        normals.append(n)
        k = smooth(0.4 + n.z * 0.35 + noise.noise(v.co * 0.5) * 0.3)
        attr.data[v.index].color = tuple(max(0.0, dark[c] + (light[c] - dark[c]) * k + tint * (1 if c == 0 else 0.5)) for c in range(3)) + (1.0,)
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices(normals)
    return trunk, crown


def shelterbelts():
    """Rows of trees planted against the wind, the way prairie farmyards and
    fields are: tall poplars and lower shrubs, far beyond the steel berm and
    off to both sides. Painted per point, so they're a piece of their own."""
    trunks, crowns = [], []
    rows = [
        # (x0, x1, y, spacing, height, spread, kind)
        (-200, 200, 300, 6.5, 12, 4.0, 'poplar'),
        (-190, 190, 307, 5.0, 5, 3.4, 'shrub'),
    ]
    for x0, x1, y, step, h, s, kind in rows:
        x = x0
        while x <= x1:
            hh = h * rng.uniform(0.8, 1.15)
            # Gaps where a tree has died or a field road goes through.
            if noise.noise(Vector((x * 0.03, y, 0))) > -0.25:
                t, c = tree(x + rng.uniform(-1, 1), y + rng.uniform(-1.5, 1.5), hh, s * rng.uniform(0.85, 1.15), x * 0.13, kind)
                trunks.append(t)
                crowns.append(c)
            x += step * rng.uniform(0.8, 1.2)
    part('shelterbelts', crowns, smooth_angle=180)
    part('trunks', trunks, smooth_angle=40)
    # Two belts running downrange along the far sides, past the fence. A
    # piece of their own, so a club on open ground can leave them out.
    trunks, crowns = [], []
    for bx in (-85, 88):
        y = 25
        while y < 220:
            t, c = tree(bx + rng.uniform(-1.5, 1.5), y, 13 * rng.uniform(0.8, 1.15), 4 * rng.uniform(0.85, 1.15), y * 0.21 + bx, 'poplar')
            trunks.append(t)
            crowns.append(c)
            y += 7 * rng.uniform(0.8, 1.2)
    part('sidebelts', crowns, smooth_angle=180)
    part('sidetrunks', trunks, smooth_angle=40)


def prairie():
    pieces = []
    # A barbed-wire fence down both sides: round posts, and the wire strands.
    for x in (-42, 42):
        for k in range(0, 30):
            y = -10 + k * 10
            pieces.append(rod((x, y, 0), (x, y, 1.25), 0.06, 'pole', 4, r2=0.055))
        for z in (0.55, 0.85, 1.12):
            pieces.append(rod((x, -10, z), (x, 285, z), 0.006, 'dark', 3))
    # Round bales in the stubble, with the twine wrapped round them.
    spots = [(-60, 170), (-48, 185), (-75, 215), (55, 160), (70, 190), (90, 240), (-30, 260), (35, 300), (-110, 280), (120, 330), (-52, 120), (60, 105)]
    for x, y in spots:
        ax = (1, 0.3 * rng.uniform(-1, 1), 0)
        bale = lathe([(-0.6, 0), (-0.6, 0.62), (-0.57, 0.74), (0.57, 0.74), (0.6, 0.62), (0.6, 0)], 'bale', 10, at=(x, y, 0.74), axis=ax)
        pieces.append(bale)
        for t in (-0.3, 0.0, 0.3):
            pieces.append(lathe([(t - 0.015, 0.745), (t + 0.015, 0.745)], 'white', 10, at=(x, y, 0.74), axis=ax))
    # A farmyard's grain bins far off to the left: corrugated, with a ladder and a fan.
    for i, (x, y, r, h) in enumerate(((-170, 420, 4.5, 7), (-160, 430, 4.5, 7), (-180, 432, 3.5, 6), (-150, 418, 3.5, 6))):
        pieces.append(lathe([(0, 0), (0, r), (h, r)], 'bin', 32, at=(x, y, 0), axis=(0, 0, 1), ridges=(32, 0.05, 0.2, h - 0.2)))
        pieces.append(lathe([(h, r + 0.05), (h + r * 0.55, 0.5), (h + r * 0.62, 0.45), (h + r * 0.62, 0)], 'bin', 32, at=(x, y, 0), axis=(0, 0, 1)))
        for s in (-0.2, 0.2):
            pieces.append(rod((x + r + 0.15, y + s, 0), (x + r + 0.15, y + s, h + 0.3), 0.03, 'bin', 4))
        pieces.append(box((x, y - r - 0.35, 0.6), (0.8, 0.7, 0.9), 'bin', 0.04))
    # A power line along the grid road, with its cross-arms and insulators.
    for k in range(-6, 7):
        x = k * 45
        y = 360
        pieces.append(rod((x, y, 0), (x, y, 10), 0.14, 'pole', 8, r2=0.11))
        pieces.append(box((x, y, 9.4), (2.4, 0.14, 0.14), 'pole'))
        for s in (-1, 0, 1):
            pieces.append(rod((x + s * 1.0, y, 9.47), (x + s * 1.0, y, 9.7), 0.05, 'white', 6))
    return part('prairie', pieces, smooth_angle=30)


# ---------------------------------------------------------------- the other clubs
#
# Sightline is the home club: the range above, as it is. The other summer
# clubs share it (the same shelter, bench and flags), and each adds its own
# landmarks, saved to their own small file (club-<name>.glb) that only
# loads on that club's match days. Which shared pieces a club leaves out,
# and its colours, are in src/data/clubs.ts. Everything here is made up:
# no real places, no names or signs on anything.

def club_mats():
    material('hay', '#ffffff', 1)           # coloured per point (the windrows)
    material('clay', '#ffffff', 1)          # coloured per point (the brickyard pit)
    material('brick', '#9a5340', 0.95)
    material('mast', '#c9ced2', 0.4, 0.6)
    material('windsock', '#e0662c', 0.9)
    material('turbine', '#e9ebec', 0.45)
    material('elevator', '#8e3b2c', 0.85)   # the grain elevator's painted siding
    material('ballast', '#8d877c', 1)
    material('tie', '#4b3c30', 1)
    material('rail', '#5a524b', 0.5, 0.7)
    material('car-grey', '#a3a7a8', 0.6, 0.3)
    material('car-tan', '#b29a7c', 0.65, 0.3)
    material('car-rust', '#7d3d2a', 0.7, 0.2)


def heights(name, mat, x0, x1, y0, y1, step, height, colour, tile=2.0):
    """A patch of shaped ground: height(x, y) gives each point's height and
    colour(position, normal) its colour. Squares wholly under the ground are
    left out."""
    nx, ny = int(round((x1 - x0) / step)), int(round((y1 - y0) / step))
    bm = bmesh.new()
    grid = []
    for j in range(ny + 1):
        y = y0 + (y1 - y0) * j / ny
        grid.append([bm.verts.new((x0 + (x1 - x0) * i / nx, y, height(x0 + (x1 - x0) * i / nx, y))) for i in range(nx + 1)])
    for j in range(ny):
        for i in range(nx):
            quad = (grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])
            if max(v.co.z for v in quad) > -0.02:
                bm.faces.new(quad)
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    ob = from_bm(bm, name, mat)
    me = ob.data
    me.shade_smooth()
    attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = attr
    me.color_attributes.default_color_name = attr.name
    for v in me.vertices:
        attr.data[v.index].color = tuple(min(1.0, max(0.0, c)) for c in colour(v.co, v.normal)) + (1.0,)
    top_uvs(ob, tile)
    return ob


def mix(a, b, t):
    t = min(1.0, max(0.0, t))
    return tuple(a[c] + (b[c] - a[c]) * t for c in range(3))


# ----- Windrow Range: long, open and windy

def windrows():
    """Cut hay raked into long rows across the fields either side, waiting to
    be baled: low, lumpy ridges, sun-bleached on top."""
    bm = bmesh.new()
    fields = [
        # (x0, x1, y0, y1, spacing): the rows run downrange (y).
        (-150, -45, 20, 270, 6.5),
        (24, 140, -110, -14, 6.0),
    ]
    for x0, x1, y0, y1, gap in fields:
        x = x0
        while x <= x1:
            n = int((y1 - y0) / 3)
            rings = []
            for k in range(n + 1):
                y = y0 + (y1 - y0) * k / n
                # A gentle wander where the rake swung, and lumps along it.
                cx = x + math.sin(y * 0.03 + x) * 0.8
                lump = 1 + noise.noise(Vector((x * 0.7, y * 0.25, 1))) * 0.45
                ends = smooth(min(k, n - k) / 2)
                w, h = 1.0 * lump, 0.75 * lump * ends
                # Ragged: each point pushed about a little, like loose hay.
                rings.append([
                    bm.verts.new((cx + math.cos(a) * w * (1 + noise.noise(Vector((x + a * 3, y * 0.9, 2))) * 0.25), y, max(0.0, math.sin(a) * h * (1 + noise.noise(Vector((x, y * 1.3, a * 5))) * 0.3)) - 0.03))
                    for a in (0, math.pi * 0.3, math.pi * 0.5, math.pi * 0.7, math.pi)
                ])
            for r0, r1 in zip(rings, rings[1:]):
                for i in range(4):
                    bm.faces.new((r0[i], r0[i + 1], r1[i + 1], r1[i]))
            x += gap
    ob = from_bm(bm, 'windrows', 'hay')
    me = ob.data
    me.shade_smooth()
    attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = attr
    me.color_attributes.default_color_name = attr.name
    # Fresh-cut hay: greener and darker than the pale stubble round it.
    pale, deep = srgb('#b9a35c'), srgb('#5f5630')
    for v in me.vertices:
        k = smooth(v.co.z / 0.4) * 0.8 + noise.noise(v.co * 0.6) * 0.2
        attr.data[v.index].color = mix(deep, pale, k) + (1.0,)
    top_uvs(ob, 1.0)
    return part('windrows', [ob], smooth_angle=80)


def windsock(at=(33, -12)):
    """The club's windsock on a tall mast behind the line, standing straight
    out in the wind: orange and white bands."""
    x, y = at
    top = 6.5
    pieces = [
        box((x, y, 0.1), (0.7, 0.7, 0.2), 'concrete', 0.02),
        rod((x, y, 0.2), (x, y, top), 0.07, 'mast', 10, r2=0.05),
        lathe([(0, 0), (0, 0.09), (0.12, 0.09), (0.14, 0)], 'mast', 10, at=(x, y, top), axis=(0, 0, 1)),
    ]
    # The swivel arm and the hoop the sock hangs from.
    # (The wind comes from behind the line on the right, so the sock
    # stands out downrange and to the left, side-on to the crowd.)
    flat = Vector((-0.5, 0.85, 0)).normalized()
    start = Vector((x, y, top - 0.1)) + flat * 0.5
    pieces.append(rod((x, y, top - 0.1), start, 0.025, 'mast', 6))
    axis = (flat + Vector((0, 0, -0.2))).normalized()
    pieces.append(lathe([(0, 0.46), (0.04, 0.46), (0.04, 0.42), (0, 0.42)], 'mast', 16, at=start, axis=axis, closed=True))
    # The sock: five bands, narrowing, drooping a little at the tail.
    length = 3.4
    for k in range(5):
        t0, t1 = k / 5, (k + 1) / 5
        r0, r1 = 0.44 - 0.24 * t0, 0.44 - 0.24 * t1
        prof = [(t0 * length, r0), (t1 * length, r1), (t1 * length, r1 - 0.015), (t0 * length, r0 - 0.015)]
        pieces.append(lathe(prof, 'windsock' if k % 2 == 0 else 'white', 16, at=start, axis=axis, closed=True))
    # Guy wires down to three stakes.
    for t in (0.3, 2.4, 4.5):
        pieces.append(rod((x, y, top * 0.7), (x + 2.6 * math.cos(t), y + 2.6 * math.sin(t), 0), 0.006, 'dark', 4))
    return part('windsock', pieces, smooth_angle=40)


def turbines():
    """A wind farm far out on the horizon, the blades still: tall white
    towers, plain, with no names or marks."""
    pieces = []
    spots = [(-250, 400, 0.2), (-135, 445, 1.1), (-30, 470, 0.6), (330, -130, 0.9), (360, 70, 0.4), (250, 430, 1.4)]
    for x, y, turn in spots:
        hub = 50
        pieces.append(lathe([(0, 0), (0, 2.0), (hub, 1.15), (hub, 0)], 'turbine', 16, at=(x, y, 0), axis=(0, 0, 1)))
        # Facing the wind (from the right, +x), so the rotor is on that side.
        pieces.append(box((x - 0.8, y, hub + 1), (6, 2.3, 2.3), 'turbine', 0.6))
        pieces.append(lathe([(0, 0), (0, 1.1), (1.2, 0.9), (2.4, 0)], 'turbine', 12, at=(x + 2.2, y, hub + 1), axis=(1, 0, 0)))
        for b in range(3):
            a = turn + b * 2 * math.pi / 3
            d = Vector((0, math.cos(a), math.sin(a)))
            root = Vector((x + 2.8, y, hub + 1))
            pieces.append(beam(root + d * 0.8, root + d * 7, 0.35, 2.1, 'turbine'))
            pieces.append(beam(root + d * 7, root + d * 25, 0.25, 1.1, 'turbine'))
    return part('turbines', pieces, smooth_angle=40)


def windrow():
    windrows()
    windsock()
    turbines()


# ----- Old Brickyard Range: steel in the old clay pit

PIT_DEPTH = 4.5


def pit_reach(x, y):
    """How far a point is outside the pit's floor (m; less than 0 inside it)."""
    hx, back, r = 13.0, 62.0, 8.0
    qx, qy = abs(x) - (hx - r), y - (back - r)
    return math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r


def pit_height(x, y):
    """The old clay pit: the lane and the targets sit on its floor, with cut
    clay banks round three sides (low near the firing line) and the old
    ground level above them."""
    d = pit_reach(x, y)
    if d < 0:
        return -0.08
    deep = PIT_DEPTH * smooth((y - 2) / 22)
    # Two lifts with a narrow bench between, as the clay was dug.
    wall = smooth(d / 2.4) * 0.55 + smooth((d - 3.4) / 2.2) * 0.45
    # Gullies washed down the faces, and lumps on top.
    rough = noise.noise(Vector((x * 0.35, y * 0.35, 7))) * 0.35 + noise.noise(Vector((x * 1.4, y * 1.4, 3))) * 0.12
    edge = smooth((74 - abs(x)) / 18) * smooth((176 - y) / 22)
    return (deep * wall + rough * min(1.0, d / 3)) * edge - 0.05


def pit_colour(co, n):
    flat = smooth((n.z - 0.65) / 0.25)
    # Layers in the cut clay: red, orange, a pale sandy band, dark red.
    band = math.sin(co.z * 2.6 + noise.noise(co * 0.15) * 2.0)
    layers = mix(srgb('#9b4c33'), srgb('#bd7650'), band * 0.5 + 0.5)
    layers = mix(layers, srgb('#cfa27a'), smooth((band - 0.75) / 0.2))
    grass = mix(srgb('#a2925c'), srgb('#bfa86c'), noise.noise(co * 0.3) * 0.5 + 0.5)
    floor = srgb('#a8694b')
    # Grass on the old ground level, the cut clay down the faces, and the
    # worn red floor of the pit.
    c = mix(layers, grass, flat * smooth((co.z - 0.4) / 1.0) + smooth(1 - co.z / 0.5) * smooth((pit_reach(co.x, co.y) - 0.5) / 1.5))
    c = mix(floor, c, smooth(pit_reach(co.x, co.y) / 0.8))
    j = 1 + noise.noise(co * 0.8) * 0.08
    return tuple(v * j for v in c)


def pit():
    ob = heights('pit', 'clay', -74, 74, 4, 178, 1.6, pit_height, pit_colour, tile=3.0)
    return part('brickyard-pit', [ob], smooth_angle=80)


def brick_chimney(x, y, height, base=3.2, top_r=0.9, square=False):
    """A brickworks chimney: a plinth, a tapering shaft, iron bands and a corbelled cap."""
    pieces = [box((x, y, 2.2), (base, base, 4.4), 'brick', 0.05)]
    pieces.append(box((x, y, 4.5), (base + 0.3, base + 0.3, 0.3), 'brick', 0.04))
    shaft = height - 4.6
    if square:
        bm = bmesh.new()
        lo, hi = base * 0.36, top_r
        vs = [bm.verts.new((x + sx * r, y + sy * r, z)) for z, r in ((4.6, lo), (height, hi)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((vs[i], vs[j], vs[j + 4], vs[i + 4]))
        pieces.append(from_bm(bm, 'shaft', 'brick'))
        pieces.append(box((x, y, height + 0.25), (hi * 2 + 0.35, hi * 2 + 0.35, 0.5), 'brick', 0.03))
    else:
        pieces.append(lathe([(0, 0), (0, base * 0.42), (shaft, top_r), (shaft, 0)], 'brick', 20, at=(x, y, 4.6), axis=(0, 0, 1)))
        pieces.append(lathe([(0, 0), (0, top_r + 0.2), (0.7, top_r + 0.25), (0.7, top_r - 0.1), (0.4, 0)], 'brick', 20, at=(x, y, height), axis=(0, 0, 1)))
        for k in range(1, 6):
            z = 4.6 + shaft * k / 6
            r = base * 0.42 + (top_r - base * 0.42) * k / 6
            pieces.append(lathe([(0, r + 0.03), (0.12, r + 0.03), (0.12, r - 0.02), (0, r - 0.02)], 'dark', 20, at=(x, y, z), axis=(0, 0, 1), closed=True))
    return pieces


def kilns():
    """The old beehive kilns by the club's gate: brick domes on round walls,
    each with its arched doorway, and a short square stack beside them."""
    pieces = []
    for x, y in ((29, -21), (29, -12.5), (29, -4)):
        pieces.append(lathe([(0, 0), (0, 3.3), (1.8, 3.3)] + [(1.8 + 2.6 * math.sin(t * math.pi / 2), 3.3 * math.cos(t * math.pi / 2) + 0.001) for t in (0.25, 0.5, 0.75, 1.0)], 'brick', 24, at=(x, y, 0), axis=(0, 0, 1)))
        # The doorway, facing the club (towards -x): a dark opening with an arch.
        pieces.append(box((x - 3.15, y, 1.0), (0.4, 1.3, 2.0), 'dark'))
        pieces.append(lathe([(0, 0), (0, 0.66), (0.42, 0.66), (0.42, 0)], 'dark', 12, at=(x - 3.36, y, 2.0), axis=(1, 0, 0)))
        # A brick band round the foot, and the iron hoops that hold the dome.
        pieces.append(lathe([(0, 3.45), (0.5, 3.45), (0.5, 3.25), (0, 3.25)], 'brick', 24, at=(x, y, 0), axis=(0, 0, 1), closed=True))
        for z, r in ((2.6, 3.06), (3.4, 2.48)):
            pieces.append(lathe([(0, r + 0.04), (0.1, r + 0.04), (0.1, r - 0.05), (0, r - 0.05)], 'dark', 24, at=(x, y, z), axis=(0, 0, 1), closed=True))
    pieces += brick_chimney(33.5, -8, 15, base=2.4, top_r=0.55, square=True)
    return part('brickyard-kilns', pieces, smooth_angle=35, uvs=1.0)


def brick_stacks():
    """Pallets of old bricks, stacked where the yard left them."""
    pieces = []
    for x, y, turn, tall in ((20, 3, 0.1, 1.0), (21.6, 5.2, -0.2, 0.7), (-15, 7, 0.3, 0.9), (-16.4, 9.4, 0.0, 1.1), (-12.2, 30, 0.5, 0.8), (12.6, 40, -0.4, 0.6), (24, -15, 0.2, 1.0), (24.4, -17.2, 0.0, 0.8)):
        bits = [
            box((0, 0, 0.07), (1.2, 1.2, 0.14), 'timber', 0.01),
            box((0, 0, 0.14 + tall / 2), (1.1, 1.1, tall), 'brick', 0.015),
        ]
        for b in bits:
            b.data.transform(Matrix.Translation((x, y, 0)) @ Matrix.Rotation(turn, 4, 'Z'))
        pieces += bits
    return part('brickyard-stacks', pieces, smooth_angle=30, uvs=1.0)


def brickyard():
    pit()
    pieces = brick_chimney(-42, 160, 24)
    part('brickyard-chimney', pieces, smooth_angle=35, uvs=1.0)
    kilns()
    brick_stacks()


# ----- Rail Spur Rifle Club: the grain elevator and the rail line

def gable_roof(x, y, z, w, d, rise, mat, over=0.3, along='x'):
    """A plain gable roof on a w (x) by d (y) building whose walls stop at
    height z; the ridge runs along x (or y), `rise` above the eaves."""
    bm = bmesh.new()
    if along == 'x':
        a = [(x - w / 2 - over, y - d / 2 - over, z - over * rise / (d / 2)), (x + w / 2 + over, y - d / 2 - over, z - over * rise / (d / 2))]
        b = [(x - w / 2 - over, y + d / 2 + over, z - over * rise / (d / 2)), (x + w / 2 + over, y + d / 2 + over, z - over * rise / (d / 2))]
        r = [(x - w / 2 - over, y, z + rise), (x + w / 2 + over, y, z + rise)]
    else:
        a = [(x - w / 2 - over, y - d / 2 - over, z - over * rise / (w / 2)), (x - w / 2 - over, y + d / 2 + over, z - over * rise / (w / 2))]
        b = [(x + w / 2 + over, y - d / 2 - over, z - over * rise / (w / 2)), (x + w / 2 + over, y + d / 2 + over, z - over * rise / (w / 2))]
        r = [(x, y - d / 2 - over, z + rise), (x, y + d / 2 + over, z + rise)]
    va = [bm.verts.new(p) for p in a]
    vb = [bm.verts.new(p) for p in b]
    vr = [bm.verts.new(p) for p in r]
    bm.faces.new((va[0], va[1], vr[1], vr[0]))
    bm.faces.new((vb[1], vb[0], vr[0], vr[1]))
    ob = from_bm(bm, 'roof', mat)
    solid = ob.modifiers.new('thick', 'SOLIDIFY')
    solid.thickness = 0.15
    out = [bake(ob)]
    # The gable ends, filled in.
    for k in (0, 1):
        bm = bmesh.new()
        if along == 'x':
            ex = x - w / 2 if k == 0 else x + w / 2
            vs = [bm.verts.new(p) for p in ((ex, y - d / 2, z), (ex, y + d / 2, z), (ex, y, z + rise))]
        else:
            ey = y - d / 2 if k == 0 else y + d / 2
            vs = [bm.verts.new(p) for p in ((x - w / 2, ey, z), (x + w / 2, ey, z), (x, ey, z + rise))]
        bm.faces.new(vs)
        g = from_bm(bm, 'gable', 'elevator')
        solid = g.modifiers.new('thick', 'SOLIDIFY')
        solid.thickness = 0.2
        out.append(bake(g))
    return out


def building(x, y, z0, w, d, h, rise, along='x', corners=True):
    """A painted timber building: walls, white corner boards and a gable roof."""
    pieces = [box((x, y, z0 + h / 2), (w, d, h), 'elevator', 0.03)]
    if corners:
        for sx in (-1, 1):
            for sy in (-1, 1):
                pieces.append(box((x + sx * w / 2, y + sy * d / 2, z0 + h / 2), (0.22, 0.22, h), 'white', 0.01))
    pieces += gable_roof(x, y, z0 + h, w, d, rise, 'roof', along=along)
    return pieces


def elevator(ex=-44, ey=175, name='railspur-elevator'):
    """A plain wooden country grain elevator beside the line, the prairie's
    tallest building: the tall house, the cupola on its ridge, the
    driveway shed, an annex, the little office, and the spout down to the
    track. No name on it."""
    pieces = [box((ex - 1, ey, 0.3), (24, 12, 0.6), 'concrete', 0.03)]
    pieces += building(ex, ey, 0.6, 9.5, 9.5, 20.5, 3.2, along='x')
    pieces += building(ex, ey, 21.1 + 1.6, 3.4, 4.2, 3.4, 1.4, along='y')
    # The driveway shed on its right, where trucks drive through to tip.
    pieces += building(ex + 7.0, ey, 0.6, 4.5, 9.5, 6.5, 1.6, along='x', corners=False)
    pieces.append(box((ex + 7.0, ey - 4.77, 2.8), (3.4, 0.06, 4.0), 'dark'))
    # The annex on its left, joined by a gallery up top.
    pieces += building(ex - 10.5, ey + 0.5, 0.6, 6.5, 8, 15, 1.8, along='y')
    pieces.append(box((ex - 6.0, ey, 17.6), (3.0, 1.6, 1.8), 'elevator', 0.02))
    # The office by the track, with its door and window, and its stovepipe.
    pieces += building(ex + 9.5, ey - 7, 0.0, 3.6, 3.0, 2.8, 1.0, along='x')
    pieces.append(box((ex + 9.0, ey - 8.52, 1.1), (0.9, 0.05, 2.0), 'white'))
    pieces.append(box((ex + 10.4, ey - 8.52, 1.6), (0.8, 0.05, 0.8), 'glass'))
    pieces.append(rod((ex + 10.6, ey - 6.6, 2.8), (ex + 10.6, ey - 6.6, 4.6), 0.08, 'bolt', 8))
    # Small windows high on the house and the cupola.
    for z in (6, 13, 19):
        pieces.append(box((ex + 2.4, ey - 4.77, z), (0.9, 0.06, 0.9), 'white'))
        pieces.append(box((ex + 2.4, ey - 4.81, z), (0.7, 0.04, 0.7), 'glass'))
    pieces.append(box((ex, ey - 2.12, 24.0), (0.9, 0.06, 0.9), 'glass'))
    # The loading spout, from high on the house down over the track.
    pieces.append(rod((ex - 2.5, ey - 4.8, 15), (ex - 2.5, ey - 11.0, 5.2), 0.22, 'roof', 8))
    pieces.append(rod((ex - 2.5, ey - 4.8, 15), (ex - 2.5, ey - 5.6, 16.2), 0.05, 'dark', 4))
    return part(name, pieces, smooth_angle=35, uvs=1.0)


def track(y0, x0, x1, ties_from, ties_to, name):
    """Track on a ballast bank, running across (x): ties where you can see them."""
    pieces = []
    bm = bmesh.new()
    prof = [(-2.6, -0.05), (-1.5, 0.6), (1.5, 0.6), (2.6, -0.05)]
    ends = [[bm.verts.new((x, y0 + py, pz)) for py, pz in prof] for x in (x0, x1)]
    for i in range(3):
        bm.faces.new((ends[0][i], ends[0][i + 1], ends[1][i + 1], ends[1][i]))
    pieces.append(from_bm(bm, 'ballast', 'ballast'))
    for s in (-0.72, 0.72):
        pieces.append(box(((x0 + x1) / 2, y0 + s, 0.83), (x1 - x0, 0.07, 0.15), 'rail'))
    x = ties_from
    while x < ties_to:
        pieces.append(box((x, y0, 0.68), (0.22, 2.6, 0.16), 'tie'))
        x += 0.65
    for p in pieces:
        top_uvs(p, 1.0)
    return part(name, pieces, smooth_angle=30)


def truck(x, y, z=0.9):
    """A pair of wheel sets under a car."""
    pieces = [box((x, y, z + 0.15), (2.6, 2.4, 0.4), 'dark', 0.04)]
    for dx in (-0.9, 0.9):
        pieces.append(rod((x + dx, y - 0.85, z - 0.0), (x + dx, y + 0.85, z), 0.45, 'dark', 12))
    return pieces


def hopper(x, y, mat, z=0.9):
    """A covered hopper car: a long round-shouldered body, three hopper
    bays underneath, the roof walk, ladders at the ends and two trucks."""
    pieces = [box((x, y, z + 2.7), (15.5, 3.1, 3.2), mat, 0.6, 3)]
    for k in (-1, 0, 1):
        bm = bmesh.new()
        cx = x + k * 4.6
        top = [(cx - 2.0, y - 1.4, z + 1.2), (cx + 2.0, y - 1.4, z + 1.2), (cx + 2.0, y + 1.4, z + 1.2), (cx - 2.0, y + 1.4, z + 1.2)]
        low = [(cx - 0.6, y - 0.7, z + 0.35), (cx + 0.6, y - 0.7, z + 0.35), (cx + 0.6, y + 0.7, z + 0.35), (cx - 0.6, y + 0.7, z + 0.35)]
        vt = [bm.verts.new(p) for p in top]
        vl = [bm.verts.new(p) for p in low]
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((vt[j], vt[i], vl[i], vl[j]))
        bm.faces.new(list(reversed(vl)))
        pieces.append(from_bm(bm, 'bay', mat))
    pieces.append(box((x, y, z + 4.33), (14.5, 0.6, 0.05), 'dark'))
    for sx in (-1, 1):
        pieces.append(box((x + sx * 7.9, y, z + 1.25), (0.6, 2.9, 0.15), 'dark'))
        pieces.append(box((x + sx * 8.4, y, z + 0.95), (0.6, 0.3, 0.25), 'dark'))
        pieces += truck(x + sx * 5.6, y, z)
    return pieces


def boxcar(x, y, z=0.9):
    """An old boxcar on a short length of track by the clubhouse: the club's
    storage shed. Ribbed sides, a sliding door, the roof walk."""
    pieces = [box((x, y, z + 2.55), (12.5, 3.0, 3.1), 'car-rust', 0.05)]
    for k in range(-10, 11):
        for sy in (-1, 1):
            pieces.append(box((x + k * 0.6, y + sy * 1.52, z + 2.55), (0.08, 0.06, 3.1), 'car-rust'))
    pieces.append(box((x, y - 1.56, z + 2.4), (2.6, 0.06, 2.8), 'car-rust', 0.02))
    pieces.append(box((x, y - 1.6, z + 3.85), (6.0, 0.06, 0.1), 'dark'))
    pieces.append(box((x, y, z + 4.13), (12.5, 0.6, 0.06), 'dark'))
    for sx in (-1, 1):
        pieces.append(box((x + sx * 6.5, y, z + 1.05), (0.6, 2.8, 0.15), 'dark'))
        pieces += truck(x + sx * 4.4, y, z)
    return pieces


def lever_stage(x=16, y=-16):
    """The lever-match stage: a dusty plank deck with a rail to lean on, a
    plain window barricade, a barrel and a square bale."""
    timber = []
    for k in range(9):
        timber.append(box((x - 2.4 + k * 0.6, y, 0.2), (0.56, 3.2, 0.06), 'timber-light', 0.006))
    for dx in (-2.6, 2.6):
        for dy in (-1.4, 1.4):
            timber.append(box((x + dx, y + dy, 0.09), (0.15, 0.15, 0.18), 'timber', 0.01))
    # The rail along the front (facing downrange, +y).
    for dx in (-2.0, 0.0, 2.0):
        timber.append(box((x + dx, y + 1.5, 0.75), (0.12, 0.12, 1.1), 'timber', 0.01))
    timber.append(box((x, y + 1.5, 1.25), (4.6, 0.12, 0.12), 'timber-light', 0.01))
    # A window barricade at the left end: two posts and two crossbars.
    for dx in (-0.6, 0.6):
        timber.append(box((x - 3.6 + dx, y + 1.2, 1.0), (0.12, 0.12, 2.0), 'timber', 0.01))
    for z in (0.9, 1.6):
        timber.append(box((x - 3.6, y + 1.2, z), (1.4, 0.08, 0.14), 'timber-light', 0.01))
    other = [lathe([(0, 0), (0, 0.29), (0.1, 0.31), (0.45, 0.33), (0.8, 0.31), (0.9, 0.29), (0.9, 0)], 'timber', 16, at=(x + 3.4, y - 0.5, 0), axis=(0, 0, 1))]
    for z in (0.15, 0.75):
        other.append(lathe([(0, 0.315), (0.05, 0.315), (0.05, 0.29), (0, 0.29)], 'dark', 16, at=(x + 3.4, y - 0.5, z), axis=(0, 0, 1), closed=True))
    other.append(box((x + 3.4, y + 0.6, 0.22), (1.0, 0.5, 0.44), 'bale', 0.04))
    return part('railspur-stage', timber + other, smooth_angle=30, uvs=1.0)


def railspur():
    elevator()
    # The main line across, beyond the steel, and a short siding of its own
    # by the clubhouse for the club's old boxcar.
    track(164, -420, 420, -170, -28, 'railspur-track')
    cars = []
    for k, mat in enumerate(('car-grey', 'car-tan', 'car-grey', 'car-rust', 'car-grey', 'car-tan')):
        cars += hopper(-64 - k * 17.4, 164, mat)
    part('railspur-cars', cars, smooth_angle=35)
    track(-4, 23, 42, 23.3, 42, 'railspur-siding')
    part('railspur-boxcar', boxcar(32, -4), smooth_angle=30, uvs=1.0)
    # An older elevator down the line behind the club, seen from the crowd.
    elevator(190, -62, 'railspur-old-elevator')
    lever_stage()


CLUBS = {'windrow': windrow, 'brickyard': brickyard, 'railspur': railspur}


def build():
    reset()
    common.SEG = 1.5
    mats()
    shelter()
    bench()
    sandbags()
    proof_wall()
    paper_frames()
    steel()
    berms()
    lane()
    flags()
    clubhouse()
    prairie()
    shelterbelts()


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    out = args[0]
    if len(args) > 1:
        # One club's own landmarks: blender -b -P range.py -- club-windrow.glb windrow
        reset()
        common.SEG = 1.5
        mats()
        club_mats()
        CLUBS[args[1]]()
    else:
        build()
    total = 0
    for ob in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        n = triangles(ob)
        total += n
        print(f'{ob.name:24s} {n:6d} triangles')
    print(f'{"total":24s} {total:6d} triangles')
    export(out, colours=True)
