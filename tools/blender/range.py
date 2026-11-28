# The range, modelled in Blender: the firing-line shelter, the shooting
# bench, the proof wall, paper target frames at 50 m, steel plates on their
# stands further out, the berms, wind flags, distance posts, and the
# prairie beyond (fence, round bales, grain bins, a power line). Saved as
# public/assets/models/range.glb. See tools/blender/README.md.
#
# Run:  blender -b -P tools/blender/range.py -- <out.glb>
#
# Sizes in metres. Blender is z-up: x across (right +), y downrange, z up.
# The game turns it to three.js's y-up with downrange at -z. The rifle on
# the bench sits at x = 0, y = 0, the bench top is 0.84 m up.
#
# Paper and steel targets only: plain rings, circles, squares and diamonds.
# The sky, clouds and the far ground stay in code (src/three/range-scene.ts).

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh  # noqa: E402
import bpy  # noqa: E402
from common import bake, box, export, from_bm, lathe, material, part, reset, rod, srgb, triangles  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402

rng = random.Random(28)


def mats():
    material('concrete', '#b3aea3', 0.95)
    material('timber', '#86643f', 0.85)
    material('timber-light', '#a88660', 0.85)
    material('roof', '#7d8287', 0.45, 0.6)
    material('steel', '#ece9df', 0.55, 0.1)
    material('frame', '#3b3d40', 0.6, 0.5)
    material('card', '#efe3c4', 1)          # the game paints target rings on this
    material('backer', '#b89a6b', 1)
    material('earth', '#ffffff', 1)         # coloured per point (grass on top, earth on the sides)
    material('flag', '#d2553a', 0.9)
    material('stripe', '#e08a2c', 0.8)
    material('white', '#f2efe6', 0.8)
    material('dark', '#1d1e1f', 0.7)
    material('sandbag', '#b49a6a', 1)
    material('bale', '#d2b46e', 1)
    material('bin', '#c7ccd0', 0.4, 0.6)
    material('pole', '#6b5640', 0.9)


# ---------------------------------------------------------------- the firing line

def shelter():
    pieces = [box((0, -0.6, 0.06), (9, 5.2, 0.12), 'concrete', 0.03)]
    posts = [(x, y) for x in (-3.6, 3.6) for y in (1.6, -2.6)]
    for x, y in posts:
        pieces.append(box((x, y, 1.48), (0.16, 0.16, 2.84), 'timber', 0.02))
    # Beams along the front and back, rafters across, knee braces.
    for y in (1.6, -2.6):
        z = 2.95 if y > 0 else 3.25
        pieces.append(box((0, y, z), (7.8, 0.12, 0.24), 'timber', 0.02))
        for sx in (-1, 1):
            pieces.append(rod((sx * 3.6, y, z - 0.75), (sx * 2.9, y, z - 0.1), 0.05, 'timber', 6))
    for x in (-3.6, -1.8, 0, 1.8, 3.6):
        pieces.append(rod((x, 1.75, 3.0), (x, -2.75, 3.32), 0.06, 'timber-light', 6))
    # Corrugated metal roof, sloping down towards the targets.
    bm = bmesh.new()
    cols = []
    xs = [-4.2 + i * 0.038 for i in range(int(8.4 / 0.038) + 1)]
    for x in xs:
        bump = math.sin(x * 2 * math.pi / 0.076) * 0.012
        cols.append([bm.verts.new((x, y, z + bump)) for y, z in ((2.05, 3.12), (-3.05, 3.48))])
    for c0, c1 in zip(cols, cols[1:]):
        bm.faces.new((c0[0], c1[0], c1[1], c0[1]))
    roof = from_bm(bm, 'roof', 'roof')
    solid = roof.modifiers.new('thick', 'SOLIDIFY')
    solid.thickness = 0.01
    pieces.append(bake(roof))
    pieces.append(box((0, 2.05, 3.08), (8.5, 0.04, 0.16), 'timber-light', 0.01))  # fascia board
    return part('shelter', pieces, smooth_angle=25)


def bench():
    pieces = []
    # A heavy timber top made of planks, on braced legs.
    for i, x in enumerate((-0.6, -0.3, 0, 0.3, 0.6)):
        pieces.append(box((x, 0, 0.805), (0.295, 0.9, 0.07), 'timber' if i % 2 else 'timber-light', 0.01))
    for x in (-0.66, 0.66):
        for y in (-0.36, 0.36):
            pieces.append(box((x, y, 0.385), (0.09, 0.09, 0.77), 'timber', 0.01))
        pieces.append(box((x, 0, 0.2), (0.06, 0.72, 0.08), 'timber', 0.01))
    pieces.append(box((0, 0.36, 0.62), (1.3, 0.05, 0.1), 'timber', 0.01))
    # The stool behind it.
    pieces.append(lathe([(0, 0), (0, 0.18), (0.05, 0.18), (0.05, 0)], 'timber-light', 16, at=(0.1, -0.72, 0.46), axis=(0, 0, 1)))
    for k in range(3):
        t = k * 2 * math.pi / 3
        pieces.append(rod((0.1, -0.72, 0.46), (0.1 + 0.2 * math.cos(t), -0.72 + 0.2 * math.sin(t), 0), 0.02, 'frame', 6))
    return part('bench', pieces, smooth_angle=25)


def sandbags():
    # A front bag under the fore-end (hidden when the rifle has a bipod or
    # front rest) and a spare rear bag at the end of the bench.
    front = box((0, 0.3, 0.87), (0.16, 0.2, 0.065), 'sandbag', 0.03, 3)
    part('sandbag-front', [front])
    rear = box((-0.58, -0.25, 0.885), (0.14, 0.2, 0.09), 'sandbag', 0.035, 3)
    ears = [box((-0.58 + s * 0.045, -0.25, 0.94), (0.05, 0.18, 0.05), 'sandbag', 0.02, 3) for s in (-1, 1)]
    part('sandbag-rear', [rear] + ears)


def proof_wall():
    # Thick concrete. Proof shots are fired remotely from behind it.
    pieces = [box((3.1, 0.9, 1.32), (0.35, 2.4, 2.4), 'concrete', 0.03)]
    pieces.append(box((3.1, 0.9 + 1.25, 1.32), (1.6, 0.3, 2.4), 'concrete', 0.03))
    # A viewing slot of thick glass, and a band of safety stripes.
    pieces.append(box((2.92, 0.9, 1.7), (0.02, 0.6, 0.12), 'dark'))
    for i in range(8):
        pieces.append(box((2.92, 0.9 - 1.05 + i * 0.3, 0.35), (0.01, 0.15, 0.12), 'stripe'))
    # The proof stand downrange of the wall: a steel cradle on a block.
    pieces.append(box((3.6, 2.6, 0.45), (0.6, 0.6, 0.9), 'concrete', 0.03))
    pieces.append(box((3.6, 2.6, 0.95), (0.18, 0.5, 0.1), 'frame', 0.02))
    for y in (2.42, 2.78):
        pieces.append(box((3.6, y, 1.03), (0.12, 0.06, 0.1), 'frame', 0.01))
    pieces.append(rod((3.3, 2.5, 0.92), (3.1, 2.1, 0.2), 0.012, 'dark', 6))  # the firing cable
    return part('proof-wall', pieces, smooth_angle=25)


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
        # A plank to stand the frame on, with stakes.
        pieces.append(box((x, y, 0.04), (2, 0.25, 0.08), 'timber', 0.01))
    part('frames', pieces, smooth_angle=25)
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
        return [(size * math.cos(t * math.pi / 16), size * math.sin(t * math.pi / 16)) for t in range(32)]
    if kind == 'square':
        return [(-size, -size), (size, -size), (size, size), (-size, size)]
    return [(0, -size * 1.3), (size * 1.3, 0), (0, size * 1.3), (-size * 1.3, 0)]


def steel():
    plates = [(-13, 110, 'circle'), (-8.5, 115, 'square'), (8.5, 112, 'diamond'), (13, 118, 'circle')]
    pieces = []
    for x, y, kind in plates:
        size = 0.55 if kind != 'circle' else 0.6
        # The plate, a little tilted forward so hits go into the ground.
        bm = bmesh.new()
        pts = plate_shape(kind, size)
        front = [bm.verts.new((x + px, y, 1.45 + pz)) for px, pz in pts]
        back = [bm.verts.new((x + px, y + 0.03, 1.45 + pz)) for px, pz in pts]
        bm.faces.new(front)
        bm.faces.new(list(reversed(back)))
        n = len(pts)
        for i in range(n):
            bm.faces.new((front[i], back[i], back[(i + 1) % n], front[(i + 1) % n]))
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(x, y, 1.45), matrix=Matrix.Rotation(math.radians(-8), 3, 'X'))
        pieces.append(from_bm(bm, 'plate', 'steel'))
        top = 1.45 + size * 1.3 + 0.35
        # An A-frame stand behind it, with two hangers.
        for sx in (-1, 1):
            pieces.append(rod((x + sx * 0.9, y + 0.5, 0), (x + sx * 0.75, y + 0.15, top), 0.035, 'frame', 6))
            pieces.append(rod((x + sx * 0.9, y - 0.2, 0), (x + sx * 0.75, y + 0.15, top), 0.035, 'frame', 6))
        pieces.append(rod((x - 0.8, y + 0.15, top), (x + 0.8, y + 0.15, top), 0.04, 'frame', 6))
        for sx in (-0.25, 0.25):
            pieces.append(rod((x + sx, y + 0.15, top), (x + sx, y + 0.04, 1.45 + size * 0.7), 0.012, 'frame', 4))
        # Splash of white paint on the ground below.
        pieces.append(box((x, y - 0.4, 0.01), (1.2, 0.6, 0.02), 'white'))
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
            h += noise.noise(Vector((x * 0.25 + seed, y * 0.25, 0))) * 0.12 * height * smooth(across)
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
    return ob


def smooth(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def paint(ob, top_hex, side_hex):
    """Colours each point: dry grass where it's flat, bare earth on slopes."""
    me = ob.data
    attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = attr
    me.color_attributes.default_color_name = attr.name
    top, side = srgb(top_hex), srgb(side_hex)
    for v in me.vertices:
        k = smooth((v.normal.z - 0.55) / 0.4)
        jitter = 1 + (noise.noise(v.co * 0.9) * 0.08)
        attr.data[v.index].color = tuple(min(1.0, (side[c] + (top[c] - side[c]) * k) * jitter) for c in range(3)) + (1.0,)


def berms():
    pieces = [
        mound('berm-paper', 0, 57, 13, 6, 3.2, 1.6, 1.0, nx=20),
        mound('berm-steel', 2, 128, 64, 12, 8.5, 3, 2.0, nx=48),
    ]
    # Long, low side berms down both edges of the range.
    for sx in (-1, 1):
        pieces.append(mound('berm-side', sx * 17, 64, 116, 5, 2.2, 1.2, 3.0 + sx, nx=40, ny=8, turn=True))
    part('berms', pieces, smooth_angle=80)


def flags():
    pieces = []
    # Wind flags on tall poles down the lane: the shooter reads the wind from these.
    for x, y, lean in ((-10.5, 24, 0.4), (10.5, 52, 0.25), (-10.5, 80, 0.55), (10.5, 104, 0.35)):
        pieces.append(rod((x, y, 0), (x, y, 4.2), 0.035, 'pole', 6))
        pieces += pennant((x, y, 4.15), lean)
    # The red range flag by the shelter: the range is in use.
    pieces.append(rod((-5.2, 2.2, 0), (-5.2, 2.2, 5.5), 0.045, 'white', 8))
    pieces += pennant((-5.2, 2.2, 5.45), 0.3, length=1.2, height=0.75, shape='square')
    # Distance posts every 25 m, white with dark bands (one band per 25 m).
    for k in range(1, 5):
        for x in (-12.5, 12.5):
            pieces.append(box((x, 25 * k, 0.6), (0.14, 0.14, 1.2), 'white', 0.02))
            for b in range(k):
                pieces.append(box((x, 25 * k, 1.05 - b * 0.18), (0.15, 0.15, 0.08), 'dark'))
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
        shade = srgb('#d9c48e' if i % 2 else '#d0ba83')
        for y0, y1, tint in ((-1, 46, 1.0), (46, 54, 0.9), (54, 128, 1.0)):
            vs = [bm.verts.new(v) for v in ((x0, y0, 0.012), (x0 + 2, y0, 0.012), (x0 + 2, y1, 0.012), (x0, y1, 0.012))]
            for v in vs:
                v[col] = tuple(c * tint for c in shade[:3]) + (1.0,)
            bm.faces.new(vs)
    ob = from_bm(bm, 'lane', 'earth')
    attrs = ob.data.color_attributes
    attrs.active_color = attrs['Col']
    attrs.default_color_name = 'Col'
    return ob


# ---------------------------------------------------------------- the prairie beyond

def prairie():
    pieces = []
    # A barbed-wire fence down both sides (posts only; wire is too thin to see).
    for x in (-42, 42):
        for k in range(0, 60):
            y = -10 + k * 5
            pieces.append(box((x, y, 0.6), (0.1, 0.1, 1.2), 'pole'))
    # Round bales in the stubble.
    spots = [(-60, 170), (-48, 185), (-75, 215), (55, 160), (70, 190), (90, 240), (-30, 260), (35, 300), (-110, 280), (120, 330)]
    for x, y in spots:
        bale = lathe([(-0.6, 0), (-0.6, 0.72), (-0.55, 0.78), (0.55, 0.78), (0.6, 0.72), (0.6, 0)], 'bale', 16, at=(x, y, 0.75), axis=(1, 0.3 * rng.uniform(-1, 1), 0))
        pieces.append(bale)
    # A farmyard's grain bins far off to the left.
    for i, (x, y, r, h) in enumerate(((-170, 420, 4.5, 7), (-160, 430, 4.5, 7), (-180, 432, 3.5, 6), (-150, 418, 3.5, 6))):
        pieces.append(lathe([(0, 0), (0, r), (h, r), (h + r * 0.55, 0.4), (h + r * 0.62, 0)], 'bin', 20, at=(x, y, 0), axis=(0, 0, 1)))
    # A power line along the grid road.
    for k in range(-6, 7):
        x = k * 45
        y = 360
        pieces.append(rod((x, y, 0), (x, y, 10), 0.14, 'pole', 6))
        pieces.append(box((x, y, 9.4), (2.4, 0.14, 0.14), 'pole'))
    return part('prairie', pieces, smooth_angle=30)


def build():
    reset()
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
    prairie()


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
