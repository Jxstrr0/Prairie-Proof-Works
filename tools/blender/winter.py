# The Snowfence Nordic Centre, modelled in Blender: the winter venue for
# the Snowfence Biathlon and the season-ending championship. Shooting mats
# on a snowy firing line, five-plate knock-down target boards at 50 m, a
# snow backstop, the slatted snow fences the place is named for, the ski
# trail and penalty loop, a timing hut and scoreboard, a small stand,
# floodlight towers, wind flags and spruce trees. Saved as
# public/assets/models/winter.glb. See tools/blender/README.md.
#
# Run:  blender -b -P tools/blender/winter.py -- <out.glb>
#
# Same axes as range.py: Blender is z-up, x across (right +), y downrange.
# The game turns it to three.js's y-up with downrange at -z. The firing
# line is at y = 0; lane 4 (the middle one) is at x = 0, and lanes are
# 2.5 m apart.
#
# Targets are plain circles on a white board, never anything else. The
# sky and the flat snow underfoot stay in code (src/three/winter-scene.ts).

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh  # noqa: E402
import bpy  # noqa: E402
import common  # noqa: E402
from common import bake, box, export, from_bm, lathe, material, part, reset, rod, srgb, top_uvs, triangles  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402

rng = random.Random(122)

LANES = [k * 2.5 for k in range(-3, 4)]  # seven lanes, the middle one at x = 0
TARGET_Y = 50


def mats():
    material('snow', '#ffffff', 1)           # coloured per point (white on top, blue-grey in the shade)
    material('mat', '#3c4654', 0.95)         # the rubber shooting mats
    material('timber', '#86643f', 0.85)
    material('timber-light', '#a88660', 0.85)
    material('lath', '#9b6a4c', 0.95)        # snow-fence slats, weathered
    material('board', '#f2f0ea', 0.7)        # the white target boards
    material('dark', '#1d1e1f', 0.7)         # the black target circles
    material('frame', '#3b3d40', 0.6, 0.5)
    material('roof', '#7d8287', 0.45, 0.6)
    material('flag', '#d2553a', 0.9)
    material('stripe', '#e08a2c', 0.8)
    material('white', '#f2efe6', 0.8)
    material('lamp', '#fff4d6', 0.3)         # floodlight faces (the game lights them up after dark)
    material('glass', '#26313b', 0.2, 0.3)
    material('pole', '#6b5640', 0.9)
    material('wire', '#5e6266', 0.5, 0.7)


def smooth(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def paint(ob, top_hex, side_hex, sharp=0.55):
    """Colours each point: bright snow where it's flat, cool shade on slopes."""
    me = ob.data
    attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = attr
    me.color_attributes.default_color_name = attr.name
    top, side = srgb(top_hex), srgb(side_hex)
    for v in me.vertices:
        k = smooth((v.normal.z - sharp) / 0.4)
        jitter = 1 + (noise.noise(v.co * 0.7) * 0.03)
        attr.data[v.index].color = tuple(min(1.0, (side[c] + (top[c] - side[c]) * k) * jitter) for c in range(3)) + (1.0,)


def drift(name, cx, cy, width, depth, height, top, seed, nx=28, ny=10, turn=False):
    """A snow bank: flat-topped, soft sloping sides and rounded ends, a little wind-shaped."""
    bm = bmesh.new()
    grid = []
    for j in range(ny + 1):
        row = []
        v = j / ny
        for i in range(nx + 1):
            u = i / nx
            x = cx + (u - 0.5) * width
            y = cy + (v - 0.5) * depth
            d = abs(v - 0.5) * 2
            flat = top / depth
            across = 1 if d < flat else max(0.0, 1 - (d - flat) / (1 - flat))
            along = min(1.0, (0.5 - abs(u - 0.5)) * width / (height * 2.2))
            h = height * smooth(across) * smooth(max(0.0, along))
            h += noise.noise(Vector((x * 0.18 + seed, y * 0.18, 0))) * 0.1 * height * smooth(across)
            row.append(bm.verts.new((x, y, max(0.0, h) - 0.03)))
        grid.append(row)
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    if turn:
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(cx, cy, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Z'))
    ob = from_bm(bm, name, 'snow')
    ob.data.shade_smooth()
    paint(ob, '#f7f9fb', '#c9d3df')
    top_uvs(ob)
    return ob


# ---------------------------------------------------------------- the firing line

def firing_line():
    pieces = []
    for x in LANES:
        # A rubber mat on a timber pallet, so it sits above the snow.
        pieces.append(box((x, -0.3, 0.05), (1.5, 2.2, 0.1), 'timber'))
        pieces.append(box((x, -0.3, 0.115), (1.36, 2.06, 0.03), 'mat'))
        # The lane board at the front: a white sign on a post, banded once per lane number.
        pieces.append(box((x + 0.62, 0.95, 0.45), (0.06, 0.06, 0.9), 'timber'))
        pieces.append(box((x + 0.62, 0.92, 0.9), (0.34, 0.03, 0.24), 'white'))
    # Low timber rails between the lanes.
    for x in [x0 + 1.25 for x0 in LANES[:-1]]:
        for y in (-1.2, 0.6):
            pieces.append(box((x, y, 0.22), (0.07, 0.07, 0.44), 'timber'))
        pieces.append(box((x, -0.3, 0.42), (0.05, 1.9, 0.05), 'timber-light'))
    # The firing-line edge: a long timber kerb with orange safety stripes.
    pieces.append(box((0, 1.1, 0.08), (19.5, 0.14, 0.16), 'timber'))
    for k in range(13):
        pieces.append(box((-9 + k * 1.5, 1.175, 0.08), (0.5, 0.01, 0.1), 'stripe'))
    # A rifle rack behind the line, where skiers leave their rifles between laps.
    for x in (-10.4, -11.6):
        pieces.append(box((x, -3.4, 0.6), (0.08, 0.08, 1.2), 'timber'))
    pieces.append(box((-11, -3.4, 1.15), (1.5, 0.1, 0.08), 'timber-light'))
    pieces.append(box((-11, -3.4, 0.3), (1.5, 0.3, 0.06), 'timber-light'))
    return part('firing-line', pieces, smooth_angle=25, uvs=1.0)


# ---------------------------------------------------------------- downrange

def targets():
    """One five-plate board per lane at 50 m: five black circles on white. Plain circles only."""
    pieces = []
    for x in LANES:
        y = TARGET_Y
        # The stand: a dark steel box on legs, the white face board on top.
        pieces.append(box((x, y + 0.1, 0.42), (1.5, 0.35, 0.5), 'frame'))
        for sx in (-0.65, 0.65):
            pieces.append(box((x + sx, y + 0.1, 0.12), (0.08, 0.3, 0.24), 'frame'))
        pieces.append(box((x, y - 0.08, 0.86), (1.46, 0.04, 0.42), 'board'))
        # Five circles, a little bigger than life so they read on a phone.
        for k in range(5):
            cx = x + (k - 2) * 0.26
            pieces.append(lathe([(0, 0), (0, 0.1), (0.012, 0.1), (0.012, 0)], 'dark', 12, at=(cx, y - 0.1, 0.86), axis=(0, -1, 0)))
        # The number board above.
        pieces.append(box((x, y - 0.06, 1.24), (0.3, 0.03, 0.22), 'white'))
        pieces.append(box((x, y - 0.04, 1.1), (0.04, 0.03, 0.12), 'frame'))
    return part('targets', pieces, smooth_angle=25)


def backstop():
    # (Painted snow only: a piece mixing painted and plain shapes would turn the plain ones black.)
    pieces = [
        drift('berm-back', 0, TARGET_Y + 6, 34, 7, 3.6, 2, 1.0, nx=30),
    ]
    # Long snow banks down both sides, where the plough piled it.
    for sx in (-1, 1):
        pieces.append(drift('berm-side', sx * 13.5, 26, 56, 3.4, 1.4, 0.8, 3.0 + sx, nx=30, ny=6, turn=True))
    return part('backstop', pieces, smooth_angle=80)


def backboard():
    """A timber wall behind the target boards."""
    pieces = []
    for k in range(9):
        pieces.append(box((-10 + k * 2.5, TARGET_Y + 2.4, 1.3), (0.16, 0.16, 2.6), 'timber'))
    for z in (0.5, 1.2, 1.9, 2.5):
        pieces.append(box((0, TARGET_Y + 2.32, z), (20.4, 0.06, 0.55), 'timber-light' if z in (0.5, 1.9) else 'timber'))
    return part('backboard', pieces, smooth_angle=25, uvs=1.0)


def snow_fence(start, end, height=1.2):
    """A slatted snow fence from start to end (x, y): thin laths on two wires, posts every 3 m.
    Each lath is a flat card facing both ways, to keep the triangles down."""
    a, b = Vector((*start, 0)), Vector((*end, 0))
    run = b - a
    length = run.length
    along = run.normalized()
    side = Vector((-along.y, along.x, 0))
    pieces = []
    bm = bmesh.new()
    n = int(length / 0.22)
    for i in range(n):
        c = a + along * (i * 0.22 + 0.11)
        w = along * 0.025
        lean = rng.uniform(-0.02, 0.02)
        top = height + rng.uniform(-0.04, 0.03)
        quad = [c - w, c + w, c + w + Vector((lean, 0, top)), c - w + Vector((lean, 0, top))]
        vs = [bm.verts.new(q) for q in quad]
        bm.faces.new(vs)
        back = [bm.verts.new(q + side * 0.004) for q in reversed(quad)]
        bm.faces.new(back)
    pieces.append(from_bm(bm, 'laths', 'lath'))
    for k in range(int(length / 3) + 1):
        c = a + along * min(length, k * 3)
        pieces.append(rod(c - side * 0.04, c - side * 0.04 + Vector((0, 0, height + 0.15)), 0.04, 'pole', 6))
    for z in (0.25, height - 0.2):
        pieces.append(box(((a + b) / 2) - side * 0.01 + Vector((0, 0, z)), (abs(run.x) + 0.01, abs(run.y) + 0.01, 0.015), 'wire'))
    return pieces


def fences():
    pieces = []
    # Down both sides of the range, outside the snow banks.
    for sx in (-1, 1):
        pieces += snow_fence((sx * 16.5, -4), (sx * 16.5, 54))
    # Staggered rows out in the field, catching the drifts off the open ground.
    for (x0, y0, x1, y1) in ((-46, 12, -32, 12), (-50, 34, -36, 34), (32, 72, 46, 72), (-58, 86, -44, 86)):
        pieces += snow_fence((x0, y0), (x1, y1), height=1.1)
    return part('fences', pieces, smooth_angle=30, uvs=1.0)


# ---------------------------------------------------------------- the ski trail

def ribbon(name, pts, width, z=0.02):
    """A groomed trail through points: corduroy stripes and two classic tracks, coloured per point."""
    bm = bmesh.new()
    col = bm.verts.layers.float_color.new('Col')
    # Across the trail: edge, track, corduroy, track, edge.
    across = [-0.5, -0.36, -0.32, -0.28, 0.28, 0.32, 0.36, 0.5]
    shade = {0: '#e9eef4', 1: '#cdd6e1', 2: '#bcc7d4', 3: '#cdd6e1', 4: '#cdd6e1', 5: '#bcc7d4', 6: '#cdd6e1', 7: '#e9eef4'}
    rows = []
    for i, p in enumerate(pts):
        q = pts[min(i + 1, len(pts) - 1)]
        r = pts[max(i - 1, 0)]
        d = (Vector(q) - Vector(r)).normalized()
        side = Vector((-d.y, d.x, 0))
        stripe = 1.0 if i % 2 else 0.97
        row = []
        for k, t in enumerate(across):
            v = bm.verts.new(Vector((p[0], p[1], z)) + side * (t * width))
            c = srgb(shade[k])
            v[col] = tuple(min(1.0, ch * (stripe if 3 <= k <= 4 else 1)) for ch in c[:3]) + (1.0,)
            row.append(v)
        rows.append(row)
    for r0, r1 in zip(rows, rows[1:]):
        for k in range(len(across) - 1):
            bm.faces.new((r0[k], r0[k + 1], r1[k + 1], r1[k]))
    ob = from_bm(bm, name, 'snow')
    attrs = ob.data.color_attributes
    attrs.active_color = attrs['Col']
    attrs.default_color_name = 'Col'
    top_uvs(ob)
    return ob


def groomed():
    """The range floor: groomer stripes running downrange, from the mats to the target boards."""
    bm = bmesh.new()
    col = bm.verts.layers.float_color.new('Col')
    for i in range(10):
        x0 = -10 + i * 2
        shade = srgb('#eef2f7' if i % 2 else '#e2e8ef')
        vs = [bm.verts.new(v) for v in ((x0, 1.2, 0.012), (x0 + 2, 1.2, 0.012), (x0 + 2, TARGET_Y - 1, 0.012), (x0, TARGET_Y - 1, 0.012))]
        for v in vs:
            v[col] = shade
        bm.faces.new(vs)
    ob = from_bm(bm, 'groomed', 'snow')
    top_uvs(ob)
    return ob


def curve(points, steps=10):
    """A smooth path through points (Catmull-Rom)."""
    out = []
    p = [points[0]] + points + [points[-1]]
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = (Vector(v) for v in p[i - 1:i + 3])
        for s in range(steps):
            t = s / steps
            out.append(tuple(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))[:2])
    out.append(tuple(points[-1]))
    return out


def trail():
    pieces = []
    # The course: in from the woods on the left, along behind the firing line,
    # then out to the right and away past the stand.
    course = curve([(-90, 40), (-60, 8), (-34, -9), (-12, -7.5), (12, -7.5), (30, -14), (52, -30), (80, -24), (110, 10)], steps=8)
    pieces.append(ribbon('trail', course, 5))
    # The penalty loop, a tight oval off to the left of the line.
    loop = []
    for k in range(33):
        t = k / 32 * 2 * math.pi
        loop.append((-27 + 6.5 * math.cos(t), -20 + 11 * math.sin(t)))
    pieces.append(ribbon('penalty-loop', loop, 3))
    # The range floor between the mats and the targets, groomed flat in stripes.
    pieces.append(groomed())
    return part('trail', pieces, smooth_angle=80)


# ---------------------------------------------------------------- buildings

def gable(cx, cy, w, d, wall_h, roof_h, wall_mat, overhang=0.35):
    """A cabin: walls, a pitched roof with snow on it."""
    pieces = [box((cx, cy, wall_h / 2), (w, d, wall_h), wall_mat, 0.02)]
    # Gable ends: a prism on top of the walls.
    bm = bmesh.new()
    hw, hd = w / 2, d / 2
    ridge = wall_h + roof_h
    a = [bm.verts.new(v) for v in ((cx - hw, cy - hd, wall_h), (cx + hw, cy - hd, wall_h), (cx, cy - hd, ridge))]
    b = [bm.verts.new(v) for v in ((cx - hw, cy + hd, wall_h), (cx + hw, cy + hd, wall_h), (cx, cy + hd, ridge))]
    bm.faces.new(a)
    bm.faces.new(list(reversed(b)))
    for i in range(3):
        bm.faces.new((a[i], a[(i + 1) % 3], b[(i + 1) % 3], b[i]))
    pieces.append(from_bm(bm, 'gable', wall_mat))
    # The roof: two sloping slabs, metal under a thick layer of snow.
    slope = math.atan2(roof_h, hw)
    run = math.hypot(hw + overhang, roof_h * (hw + overhang) / hw)
    for s in (-1, 1):
        for mat, lift, thick in (('roof', 0.0, 0.05), ('snow', 0.06, 0.12)):
            slab = box((0, 0, 0), (run, d + overhang * 2, thick), mat, 0.03 if mat == 'snow' else 0.0)
            slab.rotation_euler = (0, -s * slope, 0)
            slab.location = (cx + s * (run / 2) * math.cos(slope), cy, ridge - (run / 2) * math.sin(slope) + lift + 0.04)
            pieces.append(slab)
    return pieces


def buildings():
    pieces = []
    # The timing hut by the rifle rack: a timber cabin with a big window onto the range.
    pieces += gable(-15.5, -6, 4.2, 3.2, 2.6, 1.1, 'timber')
    pieces.append(box((-15.5 + 2.11, -6, 1.5), (0.04, 2.0, 0.9), 'glass'))
    pieces.append(box((-15.5, -6 + 1.61, 1.0), (0.9, 0.04, 2.0), 'timber-light'))  # the door
    pieces.append(box((-15.5, -4.1, 0.08), (2.0, 0.8, 0.16), 'timber-light'))       # the step
    # The scoreboard: a dark panel on two posts with rows of lamp dots for the times.
    for x in (13.0, 17.0):
        pieces.append(box((x, -3.5, 2.0), (0.18, 0.18, 4.0), 'timber'))
    pieces.append(box((15, -3.55, 3.3), (4.6, 0.16, 1.8), 'frame', 0.03))
    for row in range(4):
        for k in range(10):
            if (row * 7 + k * 3) % 5 == 4:
                continue
            pieces.append(box((13.2 + k * 0.4, -3.65, 3.95 - row * 0.4), (0.22, 0.02, 0.2), 'lamp'))
    # A small stand for the crowd: three timber steps with a rail.
    for step in range(3):
        y = -9.5 - step * 0.9
        z = 0.35 + step * 0.45
        pieces.append(box((6.5, y, z), (8, 0.9, 0.12), 'timber-light'))
        pieces.append(box((6.5, y + 0.4, z / 2), (8, 0.08, z), 'timber'))
    for x in (2.6, 10.4):
        pieces.append(rod((x, -9.0, 0), (x, -12.4, 1.6), 0.04, 'frame', 6))
        pieces.append(rod((x, -12.4, 0), (x, -12.4, 2.4), 0.04, 'frame', 6))
    pieces.append(rod((2.6, -12.4, 2.4), (10.4, -12.4, 2.4), 0.035, 'frame', 6))
    return part('buildings', pieces, smooth_angle=25, uvs=1.0)


def lights():
    """Four floodlight towers for the evening races."""
    pieces = []
    for x, y in ((-18.5, -2), (18.5, -2), (-18.5, 34), (18.5, 34)):
        pieces.append(rod((x, y, 0), (x, y, 12), 0.16, 'frame', 8, r2=0.1))
        pieces.append(box((x, y, 12.1), (2.6, 0.14, 0.14), 'frame'))
        face = 1 if x < 0 else -1
        for k in (-0.85, 0, 0.85):
            # The lamp head faces in over the range, tipped down.
            head = box((x + k, y, 12.45), (0.6, 0.3, 0.45), 'frame', 0.03)
            head.rotation_euler = (math.radians(25), 0, math.radians(face * 70))
            head.location = (x + k, y, 12.45)
            pieces.append(head)
            lamp = box((0, 0, 0), (0.5, 0.02, 0.36), 'lamp')
            lamp.rotation_euler = (math.radians(25), 0, math.radians(face * 70))
            off = Vector((0.0, 0.16, 0.0))
            off.rotate(lamp.rotation_euler)
            lamp.location = Vector((x + k, y, 12.45)) + off
            pieces.append(lamp)
    return part('lights', pieces, smooth_angle=30)


def flags():
    pieces = []
    # Small wind flags on thin poles down the range: the shooter reads the wind from these.
    for x, y, lean in ((-10.8, 12, 0.35), (10.8, 25, 0.25), (-10.8, 38, 0.45), (10.8, 47, 0.3)):
        pieces.append(rod((x, y, 0), (x, y, 3.2), 0.025, 'white', 6))
        pieces += pennant((x, y, 3.15), lean, length=0.7, height=0.35)
    # The red range flag by the hut: the range is in use.
    pieces.append(rod((-12.6, -4.2, 0), (-12.6, -4.2, 4.8), 0.04, 'white', 8))
    pieces += pennant((-12.6, -4.2, 4.75), 0.3, length=1.0, height=0.65, shape='square')
    # Marker poles round the penalty loop, orange and white.
    for k in range(10):
        t = k / 10 * 2 * math.pi
        x, y = -27 + 8.6 * math.cos(t), -20 + 13.1 * math.sin(t)
        pieces.append(rod((x, y, 0), (x, y, 1.3), 0.025, 'stripe' if k % 2 else 'white', 6))
    return part('flags', pieces, smooth_angle=30)


def pennant(at, lean, length=1.0, height=0.5, shape='tri'):
    """A cloth flag blowing to the left, with a gentle ripple."""
    x0, y0, z0 = at
    bm = bmesh.new()
    cols = 8
    rows = []
    for i in range(cols + 1):
        u = i / cols
        h = height * (1 - u) if shape == 'tri' else height
        ripple = math.sin(u * math.pi * 2.2) * 0.05 * u
        x = x0 - u * length * math.cos(lean)
        z_top = z0 - u * length * math.sin(lean) * 0.4
        rows.append([bm.verts.new((x, y0 + ripple, z_top)), bm.verts.new((x, y0 + ripple, z_top - max(h, 0.01)))])
    for r0, r1 in zip(rows, rows[1:]):
        bm.faces.new((r0[0], r1[0], r1[1], r0[1]))
    ob = from_bm(bm, 'flag', 'flag')
    solid = ob.modifiers.new('thick', 'SOLIDIFY')
    solid.thickness = 0.01
    return [bake(ob)]


# ---------------------------------------------------------------- the woods and the snowfield

def spruce(x, y, h):
    """A spruce: a trunk and tiers of drooping boughs, ragged at the tips,
    narrowing to a spire. Snow lies on the upper side of the boughs (the
    colours are worked out per face in woods())."""
    pieces = [rod((x, y, 0), (x, y, h * 0.35), h * 0.028, 'snow', 5)]
    tiers = 6
    segs = 12
    turn = rng.random() * math.pi
    for k in range(tiers):
        t = k / tiers
        base = h * (0.1 + t * 0.74)
        r = h * 0.3 * (1 - t * 0.82)
        rise = h * (0.24 - t * 0.08)
        bm = bmesh.new()
        tip = bm.verts.new((x, y, base + rise))
        inner, outer = [], []
        for i in range(segs):
            a = turn + k * 0.7 + i * 2 * math.pi / segs
            # Every other bough reaches further, so the outline is ragged.
            reach = r * (1.0 if i % 2 == 0 else 0.78) * rng.uniform(0.92, 1.08)
            inner.append(bm.verts.new((x + math.cos(a) * reach * 0.55, y + math.sin(a) * reach * 0.55, base + rise * 0.42)))
            # The tips droop down below where the bough starts.
            outer.append(bm.verts.new((x + math.cos(a) * reach, y + math.sin(a) * reach, base - rise * 0.08)))
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((tip, inner[i], inner[j]))
            bm.faces.new((inner[i], outer[i], outer[j], inner[j]))
        bm.faces.new(list(reversed(outer)))
        pieces.append(from_bm(bm, 'tier', 'snow'))
    return pieces


def woods():
    pieces = []
    spots = []
    # A band of woods behind the backstop and along the left, thinner to the right.
    for _ in range(70):
        side = rng.random()
        if side < 0.45:
            x, y = rng.uniform(-70, 70), rng.uniform(64, 140)
        elif side < 0.8:
            x, y = rng.uniform(-110, -24), rng.uniform(-40, 70)
        else:
            x, y = rng.uniform(26, 120), rng.uniform(20, 130)
        if any((x - sx) ** 2 + (y - sy) ** 2 < 25 for sx, sy, _h in spots):
            continue
        spots.append((x, y, rng.uniform(6, 13)))
    # A few close ones near the hut and stand, for scale.
    spots += [(-21, -12, 7.5), (-24, -4, 9), (20, -14, 8), (24, -6, 6.5)]
    for x, y, h in spots:
        pieces += spruce(x, y, h)
    ob = part('woods', pieces, smooth_angle=60)
    # Dark needles, with snow lying on the upward-facing boughs. Coloured per
    # face corner from the face's own slope, so each bough is snowy or not.
    me = ob.data
    attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.active_color = attr
    me.color_attributes.default_color_name = attr.name
    needles, snow, bark = srgb('#2c423c'), srgb('#eef2f6'), srgb('#5c4a3a')
    for poly in me.polygons:
        n = poly.normal
        centre = poly.center
        for li in poly.loop_indices:
            if abs(n.z) < 0.05:
                c, k = bark, 0.0
            else:
                c = needles
                k = 1.0 if noise.noise(centre * 0.9) + (n.z - 0.55) * 2 > 0.15 else 0.0
            attr.data[li].color = tuple(c[i] + (snow[i] - c[i]) * k for i in range(3)) + (1.0,)
    return ob


def snowfield():
    """Soft drifts and a low ridge far off, so the flat snow in code isn't the whole view."""
    pieces = []
    for i, (x, y, w, d, h) in enumerate(((-40, -26, 26, 9, 1.1), (44, -24, 30, 10, 1.3), (-60, 60, 30, 12, 1.6), (60, 50, 34, 10, 1.4))):
        pieces.append(drift('drift', x, y, w, d, h, d * 0.3, 10.0 + i, nx=18, ny=6))
    pieces.append(drift('ridge', 0, 230, 520, 70, 16, 18, 20.0, nx=60, ny=8))
    return part('snowfield', pieces, smooth_angle=80)


def build():
    reset()
    common.SEG = 1.5
    mats()
    firing_line()
    targets()
    backstop()
    backboard()
    fences()
    trail()
    buildings()
    lights()
    flags()
    woods()
    snowfield()


if __name__ == '__main__':
    out = sys.argv[sys.argv.index('--') + 1]
    build()
    total = 0
    for ob in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        n = triangles(ob)
        total += n
        print(f'{ob.name:24s} {n:6d} triangles')
    print(f'{"total":24s} {total:6d} triangles')
    export(out, colours=True)
