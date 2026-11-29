# The people on match day, modelled for match-props.ts: your shooter in
# each shooting position, Marg the range officer, and the crowd (standing
# about, arms crossed, hands in pockets, holding a coffee, sitting in a
# camp chair, cheering), plus heads, hair, hats, ear muffs, shooting
# glasses and the crowd's gear (camp chairs, a cooler, a pop-up canopy, a
# spotting scope on its tripod).
#
# Bodies are made of metaballs: soft rounded blobs (an egg for the chest,
# rods for arms and legs) that melt into one smooth skin where they touch,
# like modelling clay. That gives a proper body shape from a stick
# figure's joints, which are the same numbers the game's code-made
# figures use. The blobby skin is then thinned to a phone-friendly number
# of triangles, and each part of it is given a material by what it is
# (shirt, sleeve, belt, trousers, skin), so the game can dress every
# person in their own colours.
#
# A body only holds the body. Its head is a separate kit (head, hair,
# hat, muffs, glasses) put on by the game at the empty named
# "<body>-head", so a dozen people can mix and match.
#
# Axes: poses are written in three.js numbers (x right, y up, facing -z,
# same as match-props.ts) and turned into Blender's (x right, y forward,
# z up) by T().
#
# Run: blender -b -P tools/blender/people.py -- /tmp/people-raw.glb

import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
from common import (  # noqa: E402
    MATS, bake, box, export, lathe, link, material, part, reset, rod, sphere, triangles, tube,
)


def T(x, y, z):
    """three.js numbers to Blender's."""
    return Vector((x, -z, y))


# ---------- Materials ----------
# The game recolours every person's materials by name (match-props.ts,
# PERSON_MATERIALS), so these colours are only for previews. The gear
# keeps its own.

def mats():
    for name, colour, rough in (
        ('skin', '#c08a62', 0.6),
        ('lip', '#9a6048', 0.6),
        ('eye', '#1d1712', 0.2),
        ('brow', '#3b2a1e', 0.9),
        ('hair', '#3b2a1e', 0.75),
        ('shirt', '#3c5a7d', 0.9),
        ('sleeve', '#3c5a7d', 0.9),
        ('belt', '#3a2a1c', 0.6),
        ('pants', '#4b5563', 0.9),
        ('boots', '#5a4330', 0.7),
        ('sole', '#262320', 0.9),
        ('vest', '#e0702c', 0.8),
        ('stripe', '#e8e8e2', 0.3),
        ('jacket', '#c9b48a', 0.9),
        ('pad', '#6b4a2e', 0.7),
        ('cap', '#ffc629', 0.85),
        ('pom', '#f2efe6', 1.0),
        ('muffs', '#2b2d30', 0.5),
        ('muffpad', '#151617', 0.9),
        ('lens', '#f5c542', 0.1),
        ('frame', '#1f2022', 0.4),
        ('cup', '#f2efe6', 0.6),
        ('clipboard', '#8a6a44', 0.7),
        ('paper', '#f4f1e8', 0.9),
    ):
        material(name, colour, rough)
    # The crowd's gear keeps these colours in the game.
    for name, colour, rough, metal in (
        ('chair', '#2f4a6b', 0.9, 0.0),
        ('chair-frame', '#2a2b2d', 0.4, 0.6),
        ('cooler', '#c7432f', 0.5, 0.0),
        ('cooler-lid', '#f2efe6', 0.5, 0.0),
        ('canopy', '#5b3a6e', 0.9, 0.0),
        ('canopy-trim', '#f2efe6', 0.9, 0.0),
        ('canopy-frame', '#bfc3c6', 0.4, 0.7),
        ('scope-body', '#3a3f45', 0.45, 0.3),
        ('scope-glass', '#20303a', 0.1, 0.0),
        ('tripod', '#1f2022', 0.5, 0.4),
        ('thermos', '#5d7f6f', 0.4, 0.4),
    ):
        material(name, colour, rough, metal)


# ---------- Poses ----------
# Joints in three.js numbers (match-props.ts uses the same ones for its
# stand-in figures). L is the person's left (x -), R their right.
#   look: which way the face points, roll: head tilt toward the right
#   shoulder (radians, cheek on the stock).

def pose(**kw):
    base = dict(
        head=(0, 1.63, 0), neck=(0, 1.45, 0), pelvis=(0, 0.95, 0),
        shoulders=((-0.178, 1.41, 0), (0.178, 1.41, 0)),
        elbows=((-0.22, 1.13, 0.02), (0.22, 1.13, 0.02)),
        wrists=((-0.235, 0.88, -0.01), (0.235, 0.88, -0.01)),
        knees=((-0.1, 0.5, -0.01), (0.1, 0.5, -0.01)),
        ankles=((-0.11, 0.09, 0.02), (0.11, 0.09, 0.02)),
        toes=((-0.13, 0.03, -0.16), (0.13, 0.03, -0.16)),
        look=(0, 0, -1), roll=0.0,
        sleeve=0.5,
    )
    base.update(kw)
    return base


POSES = {
    # The crowd.
    'stand': pose(),
    'crossed': pose(
        elbows=((-0.22, 1.16, -0.07), (0.22, 1.15, -0.07)),
        wrists=((0.1, 1.23, -0.14), (-0.1, 1.25, -0.15)),
    ),
    'pockets': pose(
        elbows=((-0.27, 1.13, 0.06), (0.27, 1.13, 0.06)),
        wrists=((-0.17, 0.96, -0.07), (0.17, 0.96, -0.07)),
        look=(0.05, -0.05, -1),
    ),
    'cup': pose(
        elbows=((-0.235, 1.13, 0.02), (0.25, 1.13, 0.0)),
        wrists=((-0.25, 0.88, -0.01), (0.17, 1.17, -0.2)),
    ),
    'cheer': pose(
        elbows=((-0.33, 1.62, -0.03), (0.33, 1.62, -0.03)),
        wrists=((-0.37, 1.9, -0.06), (0.37, 1.9, -0.06)),
        look=(0, 0.25, -1),
    ),
    'seated': pose(
        head=(0, 1.15, 0.12), neck=(0, 0.98, 0.14), pelvis=(0, 0.5, 0.06),
        shoulders=((-0.19, 0.94, 0.14), (0.19, 0.94, 0.14)),
        elbows=((-0.27, 0.69, 0.1), (0.27, 0.69, 0.1)),
        wrists=((-0.2, 0.56, -0.18), (0.2, 0.56, -0.18)),
        knees=((-0.12, 0.52, -0.36), (0.12, 0.52, -0.36)),
        ankles=((-0.13, 0.1, -0.44), (0.13, 0.1, -0.44)),
        toes=((-0.15, 0.03, -0.62), (0.15, 0.03, -0.62)),
    ),
    # Marg, the range officer: a clipboard in her left hand. Her right arm
    # is its own piece ('ro-arm') so the game can raise it for calls.
    'ro': pose(
        elbows=((-0.24, 1.13, -0.03), (0.22, 1.13, 0.02)),
        wrists=((-0.15, 1.12, -0.21), (0.235, 0.88, -0.01)),
        sleeve=0.9,
    ),
    # Your shooter, with the rifle where match-props.ts rifleAt() puts it.
    # At the bench: on the stool, leaning in, elbows on the bench.
    'bench': pose(
        head=(0.04, 1.07, 0.47), neck=(0.07, 1.0, 0.63), pelvis=(0.1, 0.72, 0.8),
        shoulders=((-0.13, 0.98, 0.62), (0.22, 0.97, 0.62)),
        elbows=((-0.26, 0.89, 0.28), (0.28, 0.89, 0.42)),
        wrists=((-0.05, 0.9, 0.18), (0.06, 0.93, 0.4)),
        knees=((-0.08, 0.6, 0.42), (0.3, 0.6, 0.42)),
        ankles=((-0.09, 0.1, 0.45), (0.31, 0.1, 0.5)),
        toes=((-0.1, 0.03, 0.29), (0.33, 0.03, 0.34)),
        look=(-0.02, -0.12, -1), roll=0.22, sleeve=0.9,
    ),
    # Prone on the mat: elbows down, legs out behind, toes in the mat.
    'prone': pose(
        head=(0.07, 0.29, 0.31), neck=(0.05, 0.24, 0.45), pelvis=(0.05, 0.16, 1.15),
        shoulders=((-0.15, 0.19, 0.53), (0.22, 0.2, 0.52)),
        elbows=((-0.19, 0.07, 0.1), (0.33, 0.07, 0.37)),
        wrists=((0.06, 0.16, -0.17), (0.13, 0.19, 0.24)),
        knees=((-0.14, 0.09, 1.56), (0.24, 0.09, 1.56)),
        ankles=((-0.24, 0.08, 1.98), (0.34, 0.08, 1.98)),
        toes=((-0.25, 0.0, 2.04), (0.36, 0.0, 2.04)),
        look=(0, -0.1, -1), roll=0.18, sleeve=0.9,
    ),
    # Standing: side-on a little, rifle in the right shoulder, cheek on the stock.
    'standing': pose(
        head=(0.1, 1.56, 0.14), neck=(0.06, 1.43, 0.2), pelvis=(0.03, 0.95, 0.15),
        shoulders=((-0.12, 1.39, 0.12), (0.2, 1.39, 0.28)),
        elbows=((-0.03, 1.15, -0.13), (0.4, 1.35, 0.26)),
        wrists=((0.12, 1.36, -0.26), (0.15, 1.37, 0.08)),
        knees=((-0.12, 0.5, 0.08), (0.17, 0.5, 0.22)),
        ankles=((-0.15, 0.09, 0.04), (0.22, 0.09, 0.3)),
        toes=((-0.2, 0.03, -0.12), (0.37, 0.03, 0.22)),
        look=(-0.08, -0.1, -1), roll=0.26, sleeve=0.9,
    ),
}

# Shooters and the RO get finer bodies: they're closest to the camera.
FINE = {'bench', 'prone', 'standing', 'ro'}


# ---------- Metaball bodies ----------

# A metaball's skin sits at about 0.575 of its radius (threshold 0.6,
# stiffness 2), so radii are scaled up by this to come out the size asked.
GROW = 1 / 0.575


def basis(right, fwd, up):
    """A rotation from three axes (Blender), as a quaternion."""
    return Matrix((right, fwd, up)).transposed().to_quaternion()


class Blobs:
    """One metaball object, plus the bones that say which part of it is which."""

    def __init__(self, name, resolution):
        self.mb = bpy.data.metaballs.new(name)
        self.mb.resolution = self.mb.render_resolution = resolution
        self.mb.threshold = 0.6
        self.ob = link(bpy.data.objects.new(name, self.mb))
        # (name, a, b, radius) for telling the parts apart afterwards.
        self.bones = []
        # Planes (point, normal) where the clothes change: the skin is cut
        # along each, so a sleeve or belt ends in a clean line.
        self.cuts = []

    def rod(self, a, b, r, stiff=2.0):
        """A rounded rod from a to b."""
        a, b = Vector(a), Vector(b)
        d = b - a
        el = self.mb.elements.new(type='CAPSULE')
        el.co = (a + b) / 2
        el.radius = r * GROW
        el.size_x = max(0.001, d.length / 2)
        el.stiffness = stiff
        el.rotation = Vector((1, 0, 0)).rotation_difference(d.normalized())

    def egg(self, centre, size, rot, stiff=2.0):
        """A squashed ball: size is (across, front-to-back, up) half-widths."""
        el = self.mb.elements.new(type='ELLIPSOID')
        el.co = centre
        el.radius = GROW
        el.size_x, el.size_y, el.size_z = size
        el.rotation = rot
        el.stiffness = stiff

    def bone(self, name, a, b, r):
        self.bones.append((name, Vector(a), Vector(b), r))

    def cut(self, at, normal):
        self.cuts.append((Vector(at), Vector(normal).normalized()))


class Frame:
    """The body's own axes, from its hips and neck."""

    def __init__(self, p):
        self.P, self.N = T(*p['pelvis']), T(*p['neck'])
        sL, sR = (T(*j) for j in p['shoulders'])
        self.up = (self.N - self.P).normalized()
        right = sR - sL
        self.right = (right - self.up * right.dot(self.up)).normalized()
        self.fwd = self.up.cross(self.right).normalized()
        self.L = (self.N - self.P).length
        self.belt = 0.13 * self.L
        self.collar = self.L + 0.012

    def at(self, k, back=0.0):
        return self.P + self.up * (k * self.L) - self.fwd * back

    def height(self, c):
        """How far up the spine a point is (m)."""
        return (c - self.P).dot(self.up)


def body_blobs(name, p, fine, skip_right_arm=False):
    """Builds a person's body from a pose's joints."""
    J = lambda k: [T(*j) for j in p[k]]  # noqa: E731
    head = T(*p['head'])
    b = Blobs('mb' + name.replace('-', ''), 0.0095 if fine else 0.0135)
    f = Frame(p)
    rot = basis(f.right, f.fwd, f.up)

    # Torso: chest, waist, hips and seat, as eggs along the spine.
    b.egg(f.at(0.72), (0.142, 0.096, 0.125), rot)
    b.egg(f.at(0.48, 0.01), (0.128, 0.09, 0.12), rot)
    b.egg(f.at(0.18), (0.14, 0.094, 0.11), rot)
    b.egg(f.at(0.06, 0.035), (0.128, 0.08, 0.08), rot)
    b.bone('torso', f.at(-0.05), f.at(0.95), 0.11)
    # The neck, up toward the head.
    b.rod(f.N - f.up * 0.03, f.N + (head - f.N) * 0.42, 0.038)
    b.bone('neck', f.N, f.N + (head - f.N) * 0.5, 0.038)
    # Shoulders: a sloping line from the neck, and the round of the shoulder.
    sL, sR = J('shoulders')
    for s_, side in ((sL, -1), (sR, 1)):
        if skip_right_arm and side == 1:
            s_ = s_ - f.right * 0.02
        b.rod(f.N - f.up * 0.04 + f.right * (side * 0.03), s_ - f.up * 0.03, 0.038)
    # Legs: hip to knee to ankle, thick at the top.
    for i in (0, 1):
        side = -1 if i == 0 else 1
        hip = f.P + f.right * (side * 0.086) - f.up * 0.035
        k, a = J('knees')[i], J('ankles')[i]
        b.rod(hip, hip.lerp(k, 0.55), 0.073)
        b.rod(hip.lerp(k, 0.55), k, 0.058)
        b.rod(k, k.lerp(a, 0.38), 0.053)
        b.rod(k.lerp(a, 0.38), a, 0.041)
        b.bone('thigh', hip, k, 0.065)
        b.bone('shin', k, a, 0.047)
    # Arms.
    for i in (0, 1):
        if skip_right_arm and i == 1:
            continue
        arm_blobs(b, J('shoulders')[i], J('elbows')[i], J('wrists')[i], f.up, p['sleeve'])
    # Where the clothes change: belt, collar.
    for h in (f.belt - 0.021, f.belt + 0.021, f.collar):
        b.cut(f.P + f.up * h, f.up)
    return b, f


def arm_blobs(b, s, e, w, up, sleeve):
    """Upper arm, forearm and a mitten-shaped hand, with their sleeve cuts."""
    b.rod(s, s.lerp(e, 0.5), 0.044)
    b.rod(s.lerp(e, 0.5), e, 0.04)
    b.rod(e, e.lerp(w, 0.45), 0.038)
    b.rod(e.lerp(w, 0.45), w, 0.029)
    b.bone('upper', s, e, 0.042)
    b.bone('fore', e, w, 0.034)
    d = (w - e).normalized()
    side = d.cross(up)
    if side.length < 0.2:
        side = d.cross(Vector((0, 1, 0)))
    side.normalize()
    palm = side.cross(d).normalized()
    b.egg(w + d * 0.052, (0.024, 0.013, 0.047), basis(side, palm, d))
    b.bone('hand', w + d * 0.01, w + d * 0.1, 0.02)
    b.cut(s.lerp(e, sleeve), e - s)
    b.cut(e.lerp(w, CUFF), w - e)


# Where a long sleeve ends, along the forearm (wrist = 1).
CUFF = 0.94


def seg_distance(c, a, b):
    ab = b - a
    t = 0.0 if ab.length_squared < 1e-9 else max(0.0, min(1.0, (c - a).dot(ab) / ab.length_squared))
    return (c - (a + ab * t)).length, t


def axis_t(c, a, b):
    """How far along a bone a point is (0 at a, 1 at b), unclamped."""
    ab = b - a
    return (c - a).dot(ab) / max(1e-9, ab.length_squared)


def nearest_bone(c, bones):
    best, found = 1e9, bones[0]
    for bone in bones:
        _, a, b, r = bone
        d, _ = seg_distance(c, a, b)
        if d - r < best:
            best, found = d - r, bone
    return found


def wear(c, bones, frame, sleeve):
    """What a point on the body is dressed in: shirt, sleeve, belt, pants or skin."""
    region, a, b, _ = nearest_bone(c, bones)
    if region in ('torso', 'neck') and frame is not None:
        h = frame.height(c)
        if h > frame.collar:
            return 'skin'
        if region == 'neck':
            return 'shirt'
        if abs(h - frame.belt) < 0.021:
            return 'belt'
        return 'pants' if h < frame.belt else 'shirt'
    if region in ('thigh', 'shin'):
        return 'pants'
    if region == 'upper':
        return 'shirt' if axis_t(c, a, b) < sleeve else 'sleeve'
    if region == 'fore':
        return 'sleeve' if axis_t(c, a, b) < CUFF else 'skin'
    if region == 'torso':
        return 'shirt'
    return 'skin'


def solid(blobs, name, target_tris):
    """Turns the metaballs into a mesh thinned to about target_tris
    triangles, then cut along the clothes' edges."""
    ob = bake(blobs.ob)
    ob.name = name
    me = ob.data
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    if tris > target_tris:
        dec = ob.modifiers.new('thin', 'DECIMATE')
        dec.ratio = target_tris / tris
        dg = bpy.context.evaluated_depsgraph_get()
        new = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        ob.modifiers.clear()
        ob.data = new
        bpy.data.meshes.remove(me)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for at, normal in blobs.cuts:
        geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=at, plane_no=normal, dist=0.0015)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.shade_smooth()
    return ob


def classify(ob, bones, frame, sleeve):
    """Gives every face of a body its material. Returns which faces are the shirt's body (for a vest)."""
    names = ['shirt', 'sleeve', 'belt', 'pants', 'skin']
    me = ob.data
    me.materials.clear()
    for n in names:
        me.materials.append(MATS[n])
    chest = []
    for poly in me.polygons:
        name = wear(poly.center, bones, frame, sleeve)
        poly.material_index = names.index(name)
        region = nearest_bone(poly.center, bones)[0]
        h = frame.height(poly.center)
        x = abs((poly.center - frame.P).dot(frame.right))
        # The vest's body, and two straps over the shoulders.
        chest.append(name == 'shirt' and region not in ('fore', 'hand') and h < frame.L * 0.97 and x < VEST_X and (h < frame.L * STRAP_FROM or x < STRAP_X))
    return chest


def shell(ob, chest, mats_, out=0.013, name='vest'):
    """A vest: the shirt's chest and back, copied a little way out."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    keep = {f for f, on in zip(bm.faces, chest) if on}
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context='FACES')
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * out
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats_:
        me.materials.append(MATS[m])
    vest = link(bpy.data.objects.new(name, me))
    vest.data.shade_smooth()
    return vest


def band_faces(vest, frame, bands=(), pad_side=None):
    """Paints the vest's reflective bands (heights up the spine, as shares of
    its length), or a leather pad on one shoulder."""
    P, up, right, fwd, L = frame.P, frame.up, frame.right, frame.fwd, frame.L
    for poly in vest.data.polygons:
        c = poly.center
        h = (c - P).dot(up) / L
        hit = any(lo <= h <= hi for lo, hi in bands)
        if pad_side is not None:
            x = (c - P).dot(right)
            f = (c - P).dot(fwd)
            hit = x * pad_side > 0.05 and 0.6 < h < 0.93 and f > 0.0
        poly.material_index = 1 if hit else 0


def boot(ankle, toe, knee, name):
    """A work boot from the ankle toward the toe, with a sole and a short shaft."""
    f = toe - ankle
    f.normalize()
    u = knee - ankle
    u = (u - f * u.dot(f)).normalized()
    r = f.cross(u).normalized()
    m = Matrix((r, f, u)).transposed().to_4x4()
    pieces = []
    upper = box((0, 0.06, -0.03), (0.1, 0.27, 0.095), 'boots', bevel=0.035, segs=2, name=name)
    sole = box((0, 0.06, -0.083), (0.106, 0.28, 0.022), 'sole', bevel=0.008, segs=1, name=name + 's')
    shaft = rod((0, -0.01, -0.04), (0, -0.01, 0.1), 0.054, 'boots', 10)
    for ob in (upper, sole, shaft):
        ob.data.transform(Matrix.Translation(ankle) @ m)
        pieces.append(ob)
    return pieces


def head_anchor(name, p, parent):
    """An empty where the game puts this body's head: at the head joint, facing `look`."""
    f = T(*p['look']).normalized()
    up0 = Vector((0, 0, 1))
    r = f.cross(up0).normalized()
    u = r.cross(f).normalized()
    # Roll the head toward the right shoulder.
    rollm = Matrix.Rotation(p['roll'], 3, f)
    r, u = rollm @ r, rollm @ u
    m = Matrix((r, f, u)).transposed().to_4x4()
    m.translation = T(*p['head'])
    e = bpy.data.objects.new(name + '-head', None)
    link(e)
    e.matrix_world = m
    e.parent = parent
    e.matrix_parent_inverse = parent.matrix_world.inverted()
    return e


def build_body(key):
    p = POSES[key]
    fine = key in FINE
    name = 'body-' + key
    blobs, frame = body_blobs(key, p, fine, skip_right_arm=(key == 'ro'))
    if key == 'ro' or key in SHOOTING:
        blobs.cut(frame.P + frame.up * (STRAP_FROM * frame.L), frame.up)
        for side in (-1, 1):
            blobs.cut(frame.P + frame.right * (side * STRAP_X), frame.right)
            blobs.cut(frame.P + frame.right * (side * VEST_X), frame.right)
    if key == 'ro':
        for h in RO_BANDS:
            for k in h:
                blobs.cut(frame.P + frame.up * (k * frame.L), frame.up)
    if key in SHOOTING:
        # Where the shoulder pad's edges run.
        blobs.cut(frame.P + frame.right * 0.05, frame.right)
        blobs.cut(frame.P + frame.up * (0.6 * frame.L), frame.up)
    ob = solid(blobs, name, 4000 if fine else 1500)
    chest = classify(ob, blobs.bones, frame, p['sleeve'])
    extras = []
    if key == 'ro':
        vest = shell(ob, chest, ('vest', 'stripe'), name='ro-vest')
        band_faces(vest, frame, RO_BANDS)
        extras.append(vest)
    if key in SHOOTING:
        vest = shell(ob, chest, ('jacket', 'pad'), name=key + '-vest')
        band_faces(vest, frame, pad_side=1)
        extras.append(vest)
    J = lambda k: [T(*j) for j in p[k]]  # noqa: E731
    for i in (0, 1):
        extras += boot(J('ankles')[i], J('toes')[i], J('knees')[i], f'{name}-boot{i}')
    if key == 'cup':
        w, e = J('wrists')[1], J('elbows')[1]
        d = (w - e).normalized()
        at = w + d * 0.055 + Vector((0, 0, 0.0))
        extras.append(lathe([(0, 0), (0, 0.03), (0.1, 0.036), (0.1, 0)], 'cup', 16, at=at - Vector((0, 0, 0.05)), axis=(0, 0, 1)))
    if key == 'ro':
        w = J('wrists')[0]
        board = box(w + Vector((0.07, 0.04, 0.02)), (0.22, 0.012, 0.3), 'clipboard', bevel=0.004, segs=1)
        sheet = box(w + Vector((0.07, 0.033, 0.0)), (0.19, 0.004, 0.24), 'paper')
        for o in (board, sheet):
            o.data.transform(Matrix.Translation(w) @ Matrix.Rotation(math.radians(-25), 4, 'X') @ Matrix.Translation(-w))
            extras.append(o)
    body = part(name, [ob] + extras, smooth_angle=60)
    head_anchor(name, p, body)
    return body


# A vest goes up to this share of the spine, then on in straps this far each side of the middle.
STRAP_FROM = 0.8
STRAP_X = 0.115
# ...and no wider than this each side (the arms come out past it).
VEST_X = 0.155
# Marg's vest: two reflective bands (shares of the spine's length).
RO_BANDS = ((0.42, 0.5), (0.7, 0.77))
# Your shooter's poses, which wear a shooting vest.
SHOOTING = ('bench', 'prone', 'standing')


def build_ro_arm():
    """Marg's right arm, its origin at her shoulder so the game can raise it."""
    p = POSES['ro']
    s, e, w = (T(*p[k][1]) for k in ('shoulders', 'elbows', 'wrists'))
    blobs = Blobs('mbroarm', 0.0095)
    blobs.rod(s - Vector((0.025, 0, 0)), s, 0.047)
    arm_blobs(blobs, s, e, w, Vector((0, 0, 1)), p['sleeve'])
    ob = solid(blobs, 'ro-arm', 1500)
    names = ['shirt', 'sleeve', 'skin']
    me = ob.data
    me.materials.clear()
    for n in names:
        me.materials.append(MATS[n])
    for poly in me.polygons:
        poly.material_index = names.index(wear(poly.center, blobs.bones, None, p['sleeve']))
    # Move the origin to the shoulder.
    me.transform(Matrix.Translation(-s))
    ob.location = s
    return ob


# ---------- Heads ----------
# Head pieces are made around the head's middle, face toward +y (Blender),
# and put on at each body's "-head" empty.

HEAD = (0.084, 0.097, 0.108)  # half-widths: across, front to back, up


def head_shape(scale=1.0):
    """A head: egg-shaped, narrower at the jaw, with a flatter face."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=22, v_segments=14, radius=1)
    for v in bm.verts:
        x, y, z = v.co
        x, y, z = x * HEAD[0], y * HEAD[1], z * HEAD[2]
        if z < -0.015:
            k = (-0.015 - z) / 0.095
            x *= 1 - 0.3 * k
            if y < 0:
                y *= 1 - 0.35 * k
        if y < 0 and z > -0.02:
            y *= 1.08
        if y > 0.07:
            y = 0.07 + (y - 0.07) * 0.55
        v.co = Vector((x, y, z)) * scale
    return bm


def build_heads():
    out = []
    # The head and face.
    bm = head_shape()
    me = bpy.data.meshes.new('head')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS['skin'])
    head = link(bpy.data.objects.new('head', me))
    pieces = [head]
    nose = sphere((0, 0.091, -0.012), 1, 'skin', scale=(0.011, 0.016, 0.022), segs=12, rings=8)
    nose.data.transform(Matrix.Translation((0, 0.091, -0.012)) @ Matrix.Rotation(math.radians(-18), 4, 'X') @ Matrix.Translation((0, -0.091, 0.012)))
    pieces.append(nose)
    for s in (-1, 1):
        pieces.append(sphere((s * 0.083, -0.004, -0.008), 1, 'skin', scale=(0.011, 0.02, 0.029), segs=10, rings=6))
        pieces.append(sphere((s * 0.03, 0.079, 0.012), 0.0095, 'eye', segs=8, rings=5))
        brow = box((s * 0.031, 0.086, 0.031), (0.03, 0.008, 0.007), 'brow', bevel=0.003, segs=1)
        brow.data.transform(Matrix.Translation((s * 0.031, 0.086, 0.031)) @ Matrix.Rotation(math.radians(s * -8), 4, 'Y') @ Matrix.Translation((-s * 0.031, -0.086, -0.031)))
        pieces.append(brow)
    pieces.append(box((0, 0.083, -0.047), (0.03, 0.006, 0.006), 'lip', bevel=0.0028, segs=1))
    out.append(part('head', pieces, smooth_angle=70))

    def hair_cap(name, front, back, scale):
        """A shell of hair over the scalp, down to a hairline that runs from
        `front` (height at the forehead) to `back` (at the nape)."""
        bm = head_shape(scale)
        drop = []
        for f in bm.faces:
            c = f.calc_center_median()
            t = max(0.0, min(1.0, (0.06 - c.y) / 0.12))
            line = front + (back - front) * t
            # Clear the ears.
            if abs(c.x) > 0.07 and -0.035 < c.y < 0.03 and c.z < 0.02:
                line = max(line, 0.02)
            if c.z < line:
                drop.append(f)
        bmesh.ops.delete(bm, geom=drop, context='FACES')
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(MATS['hair'])
        return link(bpy.data.objects.new(name, me))

    out.append(part('hair-short', [hair_cap('hs', 0.05, -0.06, 1.06)], smooth_angle=80))
    out.append(part('hair-crop', [hair_cap('hc', 0.06, -0.035, 1.03)], smooth_angle=80))
    long = [hair_cap('hl', 0.045, -0.07, 1.07), sphere((0, -0.06, -0.085), 1, 'hair', scale=(0.082, 0.05, 0.12), segs=20, rings=12)]
    out.append(part('hair-long', long, smooth_angle=80))
    pony = [hair_cap('hp', 0.045, -0.06, 1.06)]
    for i, (y, z, r) in enumerate(((-0.105, 0.0, 0.03), (-0.13, -0.06, 0.026), (-0.135, -0.12, 0.021), (-0.13, -0.17, 0.015))):
        pony.append(sphere((0, y, z), 1, 'hair', scale=(r, r, r * 1.5), segs=12, rings=8))
    out.append(part('hair-pony', pony, smooth_angle=80))
    out.append(part('hair-bun', [hair_cap('hb', 0.045, -0.06, 1.06), sphere((0, -0.095, 0.045), 0.04, 'hair', segs=16, rings=10)], smooth_angle=80))
    # A fringe of hair round the back and sides, bald on top.
    fringe = hair_cap('hf', -0.03, -0.065, 1.05)
    bm = bmesh.new()
    bm.from_mesh(fringe.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z > 0.035 or f.calc_center_median().y > 0.05], context='FACES')
    bm.to_mesh(fringe.data)
    bm.free()
    out.append(part('hair-fringe', [fringe], smooth_angle=80))

    # Hats.
    def crown(name, scale, low_front, low_back):
        bm = head_shape(scale)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < (low_front if f.calc_center_median().y > 0 else low_back)], context='FACES')
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(MATS['cap'])
        return link(bpy.data.objects.new(name, me))

    # A ball cap: crown, a curved brim, a button on top.
    brim_pts = []
    for i in range(17):
        a = math.pi * i / 16
        brim_pts.append((math.cos(a) * 0.085, 0.07 + math.sin(a) * 0.085))
    bm = bmesh.new()
    top = [bm.verts.new((x, y, 0.0)) for x, y in brim_pts]
    bot = [bm.verts.new((x, y, -0.007)) for x, y in brim_pts]
    for i in range(len(top) - 1):
        bm.faces.new((top[i], top[i + 1], bot[i + 1], bot[i]))
    bm.faces.new(top)
    bm.faces.new(list(reversed(bot)))
    for v in bm.verts:
        # Curve the brim down at its sides, and tip it down a little.
        v.co.z -= (v.co.x / 0.085) ** 2 * 0.018
    bmesh.ops.rotate(bm, cent=(0, 0.07, 0), matrix=Matrix.Rotation(math.radians(-12), 3, 'X'), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, 0.0, 0.045), verts=bm.verts)
    me = bpy.data.meshes.new('brim')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS['cap'])
    brim = link(bpy.data.objects.new('brim', me))
    out.append(part('hat-cap', [crown('cc', 1.11, 0.042, -0.01), brim, sphere((0, 0, 0.123), 0.01, 'cap', segs=10, rings=6)], smooth_angle=50))
    # A toque: knitted dome, a turned-up cuff and a pompom.
    cuff = lathe([(0, 0.0965), (0.048, 0.098), (0.048, 0.093), (0, 0.091)], 'cap', 32, at=(0, 0, -0.03), axis=(0, 0, 1), closed=True)
    cuff.data.transform(Matrix.Diagonal((1, 1.12, 1, 1)))
    out.append(part('hat-toque', [crown('ct', 1.13, 0.0, -0.02), cuff, sphere((0, -0.01, 0.13), 0.036, 'pom', segs=14, rings=10)], smooth_angle=50))
    # A sun hat with a soft brim all round.
    bucket = lathe([(0, 0.13), (0.012, 0.125), (0.03, 0.093), (0.09, 0.088), (0.1, 0.06), (0.104, 0)], 'cap', 32, at=(0, 0, 0.0), axis=(0, 0, 1))
    bucket.data.transform(Matrix.Diagonal((1, 1.1, 1, 1)))
    out.append(part('hat-bucket', [bucket], smooth_angle=50))

    # Ear muffs: two cups on a band over the top.
    muffs = []
    for s in (-1, 1):
        cup = lathe([(0, 0), (0, 0.044), (0.012, 0.047), (0.03, 0.043), (0.038, 0.032), (0.04, 0)], 'muffs', 14, at=(s * 0.088, -0.004, -0.004), axis=(s, 0, 0))
        pad = lathe([(0, 0.03), (0, 0.046), (0.008, 0.046), (0.008, 0.03)], 'muffpad', 14, at=(s * 0.08, -0.004, -0.004), axis=(s, 0, 0), closed=True)
        muffs += [cup, pad]
    arc = []
    for i in range(13):
        a = math.pi * i / 12
        arc.append(Vector((-math.cos(a) * 0.112, -0.004, 0.025 + math.sin(a) * 0.112)))
    muffs.append(tube(arc, 0.009, 'muffs', 6))
    out.append(part('muffs', muffs, smooth_angle=50))

    # Shooting glasses: a wraparound yellow lens and a thin frame.
    bm = bmesh.new()
    rows = []
    for z in (-0.002, 0.036):
        row = []
        for i in range(15):
            a = math.radians(-62 + 124 * i / 14)
            row.append(bm.verts.new((math.sin(a) * 0.094, math.cos(a) * 0.088 + 0.004, z + (0.004 if abs(a) < 0.3 else 0))))
        rows.append(row)
    for i in range(14):
        bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
    me = bpy.data.meshes.new('lens')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS['lens'])
    lens = link(bpy.data.objects.new('lens', me))
    top = [Vector((v.co.x * 1.01, v.co.y * 1.01, 0.038)) for v in lens.data.vertices if v.co.z > 0.03]
    top.sort(key=lambda v: v.x)
    frame_pieces = [lens, tube(top, 0.0032, 'frame', 6)]
    for s in (-1, 1):
        end = top[0] if s < 0 else top[-1]
        frame_pieces.append(tube([end, Vector((s * 0.093, -0.02, 0.03)), Vector((s * 0.09, -0.05, 0.012))], 0.0025, 'frame', 6))
    out.append(part('glasses', frame_pieces, smooth_angle=50))
    return out


# ---------- The crowd's gear ----------

def camp_chair():
    pieces = []
    # The seat and back: canvas slung between the frame.
    pieces.append(box((0, 0, 0.43), (0.5, 0.46, 0.03), 'chair', bevel=0.012, segs=2))
    back = box((0, -0.25, 0.7), (0.5, 0.03, 0.5), 'chair', bevel=0.012, segs=2, tilt=0)
    back.data.transform(Matrix.Translation((0, -0.25, 0.45)) @ Matrix.Rotation(math.radians(-12), 4, 'X') @ Matrix.Translation((0, 0.25, -0.45)))
    pieces.append(back)
    for s in (-1, 1):
        # Crossed legs each side, an armrest and the back post.
        pieces.append(rod((s * 0.26, 0.22, 0.0), (s * 0.26, -0.22, 0.44), 0.012, 'chair-frame', 8))
        pieces.append(rod((s * 0.26, -0.22, 0.0), (s * 0.26, 0.22, 0.44), 0.012, 'chair-frame', 8))
        pieces.append(rod((s * 0.28, 0.22, 0.62), (s * 0.28, -0.26, 0.64), 0.016, 'chair', 8))
        pieces.append(rod((s * 0.26, 0.22, 0.44), (s * 0.28, 0.22, 0.62), 0.011, 'chair-frame', 8))
        pieces.append(rod((s * 0.26, -0.22, 0.44), (s * 0.27, -0.33, 0.95), 0.011, 'chair-frame', 8))
    return part('camp-chair', pieces, smooth_angle=40)


def cooler():
    pieces = [
        box((0, 0, 0.17), (0.56, 0.36, 0.32), 'cooler', bevel=0.03, segs=3),
        box((0, 0, 0.355), (0.58, 0.38, 0.07), 'cooler-lid', bevel=0.025, segs=3),
        rod((-0.12, 0.0, 0.4), (0.12, 0.0, 0.4), 0.014, 'cooler-lid', 8),
        lathe([(0, 0), (0, 0.045), (0.28, 0.045), (0.3, 0.03), (0.33, 0.03), (0.33, 0)], 'thermos', 16, at=(0.12, 0.05, 0.39), axis=(0, 0, 1)),
    ]
    return part('cooler', pieces, smooth_angle=40)


def canopy():
    """A pop-up shade canopy, 3 m square, for the crowd."""
    pieces = []
    h, s = 2.05, 1.5
    for x in (-s, s):
        for y in (-s, s):
            pieces.append(rod((x, y, 0), (x, y, h), 0.022, 'canopy-frame', 8))
    # The roof: four panels up to the peak.
    bm = bmesh.new()
    peak = bm.verts.new((0, 0, h + 0.65))
    corners = [bm.verts.new((x, y, h)) for x, y in ((-s, -s), (s, -s), (s, s), (-s, s))]
    for i in range(4):
        bm.faces.new((corners[i], corners[(i + 1) % 4], peak))
    me = bpy.data.meshes.new('roof')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS['canopy'])
    roof = link(bpy.data.objects.new('roof', me))
    pieces.append(roof)
    # The valance round the edge.
    for (x0, y0), (x1, y1) in zip(((-s, -s), (s, -s), (s, s), (-s, s)), ((s, -s), (s, s), (-s, s), (-s, -s))):
        c = ((x0 + x1) / 2, (y0 + y1) / 2, h - 0.1)
        size = (abs(x1 - x0) + 0.02, abs(y1 - y0) + 0.02, 0.2)
        size = (max(size[0], 0.01), max(size[1], 0.01), 0.2)
        pieces.append(box(c, size, 'canopy-trim'))
    return part('canopy', pieces, smooth_angle=20)


def spotting_scope():
    """A spotting scope on a tripod, beside the bench (the picture in the corner is its view)."""
    pieces = []
    top = Vector((0, 0, 1.12))
    for a in (90, 210, 330):
        r = math.radians(a)
        pieces.append(rod((math.cos(r) * 0.32, math.sin(r) * 0.32, 0), top - Vector((0, 0, 0.05)), 0.011, 'tripod', 8))
    pieces.append(box(top, (0.07, 0.07, 0.06), 'tripod', bevel=0.01, segs=2))
    # The scope itself: a fat body, a narrower eyepiece angled up, a lens hood.
    body = lathe([(-0.16, 0), (-0.16, 0.03), (-0.1, 0.034), (0.12, 0.04), (0.16, 0.046), (0.24, 0.046), (0.24, 0)], 'scope-body', 20, at=(0, 0, top.z + 0.07), axis=(0, 1, 0))
    eye = lathe([(0, 0), (0, 0.02), (0.1, 0.018), (0.13, 0.022), (0.13, 0)], 'scope-body', 16, at=(0, -0.15, top.z + 0.07), axis=(0, -1, 0.6))
    glass = lathe([(0, 0), (0, 0.041), (0.004, 0.041), (0.004, 0)], 'scope-glass', 20, at=(0, 0.236, top.z + 0.07), axis=(0, 1, 0))
    pieces += [body, eye, glass]
    return part('spotting-scope', pieces, smooth_angle=40)


def build():
    reset()
    mats()
    for key in POSES:
        build_body(key)
    build_ro_arm()
    build_heads()
    camp_chair()
    cooler()
    canopy()
    spotting_scope()


if __name__ == '__main__':
    out = sys.argv[sys.argv.index('--') + 1]
    build()
    total = 0
    for ob in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        if ob.type != 'MESH':
            continue
        n = triangles(ob)
        total += n
        print(f'{ob.name:24s} {n:6d} triangles')
    print(f'{"total":24s} {total:6d} triangles')
    export(out)
