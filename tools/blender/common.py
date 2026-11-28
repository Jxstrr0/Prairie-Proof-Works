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

def lathe(profile, mat, segs=24, at=(0, 0, 0), axis=None, name='lathe', closed=False):
    """A round part turned along +x: profile is [(x, radius), ...].
    Repeat a point to get a sharp step. axis rotates it to point another way.
    closed=True joins the last point back to the first (rings and tubes with a hole)."""
    bm = bmesh.new()
    rings = []
    for x, r in profile:
        if r <= 1e-6:
            rings.append([bm.verts.new((x, 0, 0))])
            continue
        rings.append([bm.verts.new((x, r * math.cos(2 * math.pi * i / segs), r * math.sin(2 * math.pi * i / segs))) for i in range(segs)])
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


def box(centre, size, mat, bevel=0.0, segs=2, name='box'):
    """A box centred on a point, with rounded edges if bevel > 0."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size) * 0.49), segments=segs, profile=0.5, affect='EDGES', clamp_overlap=True)
    bmesh.ops.translate(bm, vec=Vector(centre), verts=bm.verts)
    return from_bm(bm, name, mat)


def sphere(centre, r, mat, scale=(1, 1, 1), segs=16, rings=10):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=r)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(centre), verts=bm.verts)
    return from_bm(bm, 'sphere', mat)


def chaikin(loop, rounds=3):
    """Rounds the corners of a closed outline by cutting them off a few times.
    Points marked sharp stay put. Unlike a spline it never bulges outside."""
    pts = [(p[0], p[1], len(p) > 2 and p[2]) for p in loop]
    for _ in range(rounds):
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


def outline(name, loops, depth, round_r, mat, y=0.0, res=8, bevel_res=2, smooth=False):
    """A flat side-view outline pushed out to a solid `depth` thick (across, Blender y),
    with its edges rounded by round_r (which also grows the outline by round_r).
    loops[0] is the outside, any more are holes. Points are (x, up) or
    (x, up, True) for a sharp corner; the rest curve smoothly (smooth=True
    rounds them by corner cutting, which follows the points more closely)."""
    if smooth:
        loops = [chaikin(loop) for loop in loops]
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '2D'
    cu.fill_mode = 'BOTH'
    cu.extrude = max(0.001, depth / 2 - round_r)
    cu.bevel_depth = round_r
    cu.bevel_resolution = bevel_res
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


def part(name, objs, smooth_angle=35):
    """Joins pieces into one named object, shaded smooth with sharp edges kept."""
    objs = [o for o in objs if o is not None]
    for o in objs:
        if o.matrix_world != Matrix.Identity(4):
            o.data.transform(o.matrix_world)
            o.matrix_world = Matrix.Identity(4)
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
    return ob


def triangles(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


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
