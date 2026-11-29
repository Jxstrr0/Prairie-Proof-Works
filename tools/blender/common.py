# Shared helpers for the Blender scripts (run inside Blender, not Node).
#
# Every model in the game is made by these scripts from simple steps:
# outlines pushed out into solids with rounded edges, lathe-turned round
# parts, swept tubes and straps, bevelled boxes and a few boolean cuts.
# No outside models or pictures, so there's nothing to credit.
#
# Blender is Z-up; the glTF export turns that into three.js's Y-up:
#   Blender x -> three x, Blender z -> three y, Blender -y -> three z.

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

MATS = {}

# How finely round things and outlines are cut. The range and winter venue use
# the defaults; the rifle parts kit, which you see up close, turns them up
# (rifle_parts.py sets SEG = 2, OUTLINE_ROUNDS = 5, OUTLINE_BEVEL = 5).
SEG = 1.0
OUTLINE_ROUNDS = 3
OUTLINE_BEVEL = 2


def segs_of(n):
    """n segments around, scaled by SEG."""
    return max(3, int(round(n * SEG)))


def reset():
    """Starts from an empty scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


def srgb(hex_colour):
    """'#a8743f' -> linear RGBA, as Blender's colour fields want."""
    h = hex_colour.lstrip('#')
    out = []
    for i in range(0, 6, 2):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def material(name, colour, rough=0.7, metal=0.0):
    """A plain material. The name matters: the game swaps in theme colours by name."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = srgb(colour)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    MATS[name] = m
    return m


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def from_bm(bm, name, mat):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[mat])
    return link(bpy.data.objects.new(name, me))


def bake(ob):
    """Turns a curve (or an object with modifiers) into a plain mesh in world space."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    me.transform(ob.matrix_world)
    out = link(bpy.data.objects.new(ob.name + '.m', me))
    bpy.data.objects.remove(ob)
    return out


# ---------- Shapes ----------

def lathe(profile, mat, segs=24, at=(0, 0, 0), axis=None, name='lathe', closed=False, ridges=None, exact=False):
    """A round part turned along +x: profile is [(x, radius), ...].
    Repeat a point to get a sharp step. axis rotates it to point another way.
    closed=True joins the last point back to the first (rings and tubes with a hole).
    ridges=(count, depth, x0, x1) cuts that many grooves around it between x0
    and x1, like the grip on a turret cap or a focus ring. exact=True keeps
    segs as given (a hex nut is 6), whatever SEG says."""
    bm = bmesh.new()
    rings = []
    if ridges:
        segs = ridges[0] * 2
    elif not exact:
        segs = segs_of(segs)
    for x, r in profile:
        if r <= 1e-6:
            rings.append([bm.verts.new((x, 0, 0))])
            continue
        ring = []
        for i in range(segs):
            rr = r
            if ridges and i % 2 and ridges[2] - 1e-6 <= x <= ridges[3] + 1e-6:
                rr = r - ridges[1]
            a = 2 * math.pi * i / segs
            ring.append(bm.verts.new((x, rr * math.cos(a), rr * math.sin(a))))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        if len(r0) == 1 and len(r1) == 1:
            continue
        if len(r0) == 1:
            for i in range(segs):
                bm.faces.new((r0[0], r1[(i + 1) % segs], r1[i]))
        elif len(r1) == 1:
            for i in range(segs):
                bm.faces.new((r0[i], r0[(i + 1) % segs], r1[0]))
        else:
            for i in range(segs):
                bm.faces.new((r0[i], r0[(i + 1) % segs], r1[(i + 1) % segs], r1[i]))
    if closed:
        r0, r1 = rings[-1], rings[0]
        for i in range(segs):
            bm.faces.new((r0[i], r0[(i + 1) % segs], r1[(i + 1) % segs], r1[i]))
    else:
        # Close open ends with a flat cap.
        for ring in (rings[0], rings[-1]):
            if len(ring) > 1:
                bm.faces.new(ring)
    m = Matrix.Translation(Vector(at))
    if axis is not None:
        m = m @ Vector((1, 0, 0)).rotation_difference(Vector(axis).normalized()).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return from_bm(bm, name, mat)


def rod(a, b, r, mat, segs=12, r2=None):
    """A straight round rod from a to b (r2: a different radius at b)."""
    a, b = Vector(a), Vector(b)
    length = (b - a).length
    return lathe([(0, 0), (0, r), (length, r if r2 is None else r2), (length, 0)], mat, segs, at=a, axis=b - a, name='rod')


def box(centre, size, mat, bevel=0.0, segs=2, name='box', tilt=0.0):
    """A box centred on a point, with rounded edges if bevel > 0.
    tilt turns it about the across (y) axis, in degrees: nose up is positive."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size) * 0.49), segments=segs, profile=0.5, affect='EDGES', clamp_overlap=True)
    if tilt:
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(-tilt), 3, 'Y'), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(centre), verts=bm.verts)
    return from_bm(bm, name, mat)


def beam(a, b, w, h, mat, bevel=0.0, segs=2, name='beam'):
    """A square-cut timber from point a to point b, w wide and h deep, with its
    deep side kept as upright as it can be (rafters, braces, stringers)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    length = d.length
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((length, w, h)), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(w, h) * 0.49), segments=segs, profile=0.5, affect='EDGES', clamp_overlap=True)
    x = d.normalized()
    up = Vector((0, 0, 1)) if abs(x.z) < 0.95 else Vector((0, 1, 0))
    y = up.cross(x).normalized()
    z = x.cross(y)
    m = Matrix((x, y, z)).transposed().to_4x4()
    m.translation = (a + b) / 2
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return from_bm(bm, name, mat)


def sphere(centre, r, mat, scale=(1, 1, 1), segs=16, rings=10):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs_of(segs), v_segments=segs_of(rings), radius=r)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(centre), verts=bm.verts)
    return from_bm(bm, 'sphere', mat)


def chaikin(loop, rounds=None):
    """Rounds the corners of a closed outline by cutting them off a few times.
    Points marked sharp stay put. Unlike a spline it never bulges outside."""
    pts = [(p[0], p[1], len(p) > 2 and p[2]) for p in loop]
    for _ in range(OUTLINE_ROUNDS if rounds is None else rounds):
        out = []
        n = len(pts)
        for i, (x, y, sharp) in enumerate(pts):
            if sharp:
                out.append((x, y, True))
                continue
            px, py, _ = pts[i - 1]
            nx, ny, _ = pts[(i + 1) % n]
            out.append((0.25 * px + 0.75 * x, 0.25 * py + 0.75 * y, False))
            out.append((0.75 * x + 0.25 * nx, 0.75 * y + 0.25 * ny, False))
        pts = out
    return [(x, y, True) for x, y, _ in pts]


def outline(name, loops, depth, round_r, mat, y=0.0, res=8, bevel_res=None, smooth=False):
    """A flat side-view outline pushed out to a solid `depth` thick (across, Blender y),
    with its edges rounded by round_r (which also grows the outline by round_r).
    loops[0] is the outside, any more are holes. Points are (x, up) or
    (x, up, True) for a sharp corner; the rest curve smoothly (smooth=True
    rounds them by corner cutting, which follows the points more closely)."""
    if smooth:
        loops = [chaikin(loop) for loop in loops]
        # Corner cutting already made the curve: straight steps between its points.
        res = 1
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '2D'
    cu.fill_mode = 'BOTH'
    cu.extrude = max(0.001, depth / 2 - round_r)
    cu.bevel_depth = round_r
    cu.bevel_resolution = OUTLINE_BEVEL if bevel_res is None else bevel_res
    cu.resolution_u = res
    cu.materials.append(MATS[mat])
    for loop in loops:
        sp = cu.splines.new('BEZIER')
        sp.bezier_points.add(len(loop) - 1)
        sp.use_cyclic_u = True
        for bp, pt in zip(sp.bezier_points, loop):
            bp.co = (pt[0], pt[1], 0)
            kind = 'VECTOR' if (len(pt) > 2 and pt[2]) else 'AUTO'
            bp.handle_left_type = kind
            bp.handle_right_type = kind
    ob = link(bpy.data.objects.new(name, cu))
    ob.rotation_euler = (math.pi / 2, 0, 0)  # the outline's "up" becomes Blender's z
    ob.location = (0, y, 0)
    return bake(ob)


def quad_path(start, ctrls, steps=16):
    """Points along joined quadratic curves: start, then [(ctrl, end), ...]."""
    pts = [Vector(start)]
    a = Vector(start)
    for ctrl, end in ctrls:
        c, e = Vector(ctrl), Vector(end)
        for i in range(1, steps + 1):
            t = i / steps
            pts.append(a * (1 - t) ** 2 + c * 2 * t * (1 - t) + e * t * t)
        a = e
    return pts


def tube(pts, r, mat, segs=10, name='tube'):
    """A round tube through a list of points (levers, guards, cables)."""
    segs = segs_of(segs)
    return sweep(pts, [(r * math.cos(2 * math.pi * i / segs), r * math.sin(2 * math.pi * i / segs)) for i in range(segs)], mat, name)


def strap(pts, width, thick, mat, name='strap'):
    """A flat strap through points (slings). Its flat face looks sideways (Blender y)."""
    w, t = width / 2, thick / 2
    return sweep(pts, [(-t, -w), (t, -w), (t, w), (-t, w)], mat, name, flat=True)


def sweep(pts, section, mat, name, flat=False):
    """Sweeps a 2D cross-section along points. For flat ones the section's first
    number runs across (Blender y), the second in the path's own plane."""
    bm = bmesh.new()
    rings = []
    n = len(pts)
    prev_side = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        if flat:
            side = Vector((0, 1, 0))
            norm = t.cross(side).normalized()
        else:
            # A side vector that doesn't flip along the path.
            ref = prev_side if prev_side is not None else (Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0)))
            norm = (ref - t * ref.dot(t)).normalized()
            side = t.cross(norm).normalized()
            prev_side = norm
        rings.append([bm.verts.new(p + side * a + norm * b) for a, b in section])
    k = len(section)
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(k):
            bm.faces.new((r0[j], r0[(j + 1) % k], r1[(j + 1) % k], r1[j]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    return from_bm(bm, name, mat)


def cut(target, cutters, op='DIFFERENCE'):
    """Boolean: cuts each cutter out of the target (or joins with op='UNION'), then removes the cutters."""
    for c in cutters:
        mod = target.modifiers.new('cut', 'BOOLEAN')
        mod.object = c
        mod.operation = op
        mod.solver = 'EXACT'
        c.hide_render = True
        c.hide_set(True)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(target.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    target.modifiers.clear()
    old = target.data
    target.data = me
    bpy.data.meshes.remove(old)
    for c in cutters:
        bpy.data.objects.remove(c)
    return target


def slice_off(body, keep_box, mat):
    """Splits a piece off a solid: the part of `body` inside the box made by
    keep_box() becomes a new object in `mat` (a grip cap, say), and is cut
    away from `body`. keep_box is called twice, so it makes a fresh box each time."""
    piece = body.copy()
    piece.data = body.data.copy()
    link(piece)
    piece.data.materials.clear()
    piece.data.materials.append(MATS[mat])
    cut(piece, [keep_box()], 'INTERSECT')
    cut(body, [keep_box()])
    return piece


def part(name, objs, smooth_angle=35, weighted=False, uvs=None):
    """Joins pieces into one named object, shaded smooth with sharp edges kept.
    uvs=tile gives every piece texture positions first (box_uvs), so the game
    can lay a photo on it (the range's timber, concrete and sandbags)."""
    objs = [o for o in objs if o is not None]
    for o in objs:
        if o.matrix_world != Matrix.Identity(4):
            o.data.transform(o.matrix_world)
            o.matrix_world = Matrix.Identity(4)
        if uvs is not None and not o.data.uv_layers:
            box_uvs(o, uvs)
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs, object=objs[0]):
        bpy.ops.object.join()
    ob = objs[0]
    ob.name = name
    ob.data.name = name
    me = ob.data
    # Weld touching points, then smooth by angle.
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(smooth_angle))
    if weighted:
        # Big flat faces keep flat light and the rounded edges between them
        # take the curve, so machined parts look crisp instead of puffy.
        # (The export applies it.)
        wn = ob.modifiers.new('weighted', 'WEIGHTED_NORMAL')
        wn.keep_sharp = True
        wn.weight = 50
    return ob


def triangles(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def box_uvs(ob, tile=1.0, seed=None):
    """Texture positions for a piece, as if a photo `tile` metres square were
    pressed onto each face from the side it faces most. The photo's up-down
    runs along the piece's longest side, so wood grain follows a post, a
    plank or a beam. Each piece starts at its own spot in the photo, so
    planks side by side don't repeat each other."""
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    uv = me.uv_layers.active.data
    xs = [v.co for v in me.vertices]
    if not xs:
        return
    lo = Vector((min(c.x for c in xs), min(c.y for c in xs), min(c.z for c in xs)))
    hi = Vector((max(c.x for c in xs), max(c.y for c in xs), max(c.z for c in xs)))
    size = hi - lo
    grain = max(range(3), key=lambda k: size[k])
    h = hash((round(lo.x, 2), round(lo.y, 2), round(lo.z, 2))) if seed is None else seed
    du, dv = (h % 997) / 997, (h // 997 % 991) / 991
    for poly in me.polygons:
        n = poly.normal
        face = max(range(3), key=lambda k: abs(n[k]))
        if face == grain:
            a, b = [k for k in range(3) if k != face]
        else:
            a, b = [k for k in range(3) if k not in (face, grain)][0], grain
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv[li].uv = (co[a] / tile + du, co[b] / tile + dv)


def top_uvs(ob, tile=1.0):
    """Texture positions seen from above (ground, berms, the lane)."""
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    uv = me.uv_layers.active.data
    for loop in me.loops:
        co = me.vertices[loop.vertex_index].co
        uv[loop.index].uv = (co.x / tile, co.y / tile)


def side_uvs(ob, scale=1.0):
    """UVs seen from the side (x along, up up), for grain that runs along a stock."""
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    uv = me.uv_layers.active.data
    for loop in me.loops:
        co = me.vertices[loop.vertex_index].co
        n = me.vertices[loop.vertex_index].normal
        # Top and bottom faces take their grain from the across direction.
        v = co.z if abs(n.z) < 0.7 else co.z + co.y * 0.6
        uv[loop.index].uv = (co.x * scale, v * scale)


def export(path, names=None, colours=False):
    """Writes the named objects (or everything) to a .glb. colours=True keeps
    colours painted on the points (the berms)."""
    for ob in bpy.context.scene.objects:
        ob.select_set(names is None or ob.name in names)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_animations=False,
        export_vertex_color='ACTIVE' if colours else 'NONE',
    )
