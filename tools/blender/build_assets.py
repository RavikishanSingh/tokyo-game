"""
SHUTO // HORIZON — Blender 5.3.1 Procedural AAA Asset Pipeline
Generates 100% from-scratch glTF 2.0 (.glb) models into public/game/models/:
  - 3 Hero Drivable Sports Cars (Kitsune GT-R, Akatsuki RX-7, Hayabusa V10)
    with sculpted lofted widebody shells, interior cabin, aero kits, LED optics,
    separate steering knuckles, spinning multi-spoke wheels, tires, discs & calipers.
  - 5 Traffic Vehicles (Sedan, Tokyo Taxi, Kei Van, Hatchback, Delivery Truck)
  - 8 Japanese Architectural & Landmark Modules (Glass Tower, Setback Tower,
    Midrise Commercial, Storefront Row, Curved Shibuya Flagship Tower,
    Tokyo Tower Lattice Landmark, Vermilion Torii Gate, Shuto Highway Gantry)
  - 8 Street Props & Articulated Crowd Pedestrian (Streetlight, Traffic Signal,
    Vending Machine, Guardrail, Sakura Tree, Ginkgo Tree, Lantern Arch, Pedestrian)

Coordinate Convention:
  In Blender (Z-up): +Y = Forward, +X = Right, +Z = Up, bottom at Z = 0.
  glTF export (export_yup=True): maps to Three.js (Y-up) with -Z = Forward, +X = Right, +Y = Up!
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "public", "game", "models")
os.makedirs(OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Scene & Material Helpers (Blender 5.3 compatible)
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color=(0.8, 0.8, 0.8), metallic=0.0, roughness=0.5,
             coat=0.0, coat_rough=0.08, emission=None, emission_strength=0.0,
             alpha=1.0, specular=0.5):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = specular
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = coat_rough
        if emission is not None and emission_strength > 0:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        if alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
            if hasattr(mat, "blend_method"):
                try:
                    mat.blend_method = "BLEND"
                except Exception:
                    pass
    return mat


def set_smooth_weighted(obj, angle_deg=38.0):
    """Shade smooth with sharp split on crisp creases (Blender 5.3 compatible)."""
    mesh = obj.data
    if not isinstance(mesh, bpy.types.Mesh):
        return
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    # Edge split modifier cleanly produces hard crease normals in glTF exports
    mod = obj.modifiers.new(name="EdgeSplit", type="EDGE_SPLIT")
    mod.split_angle = math.radians(angle_deg)
    mod.use_edge_angle = True
    mod.use_edge_sharp = True


def box_uv(bm, scale=0.25):
    """Clean tri-planar box UV projection so PBR/facade textures map without stretching."""
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x * scale, co.y * scale)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y * scale, co.z * scale)
            else:
                loop[uv_layer].uv = (co.x * scale, co.z * scale)


def make_obj(name, bm, mat, parent=None, smooth_angle=36.0, uv_scale=0.35, auto_uv=True):
    if auto_uv:
        box_uv(bm, uv_scale)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    if smooth_angle is not None:
        set_smooth_weighted(obj, smooth_angle)
    else:
        mesh.polygons.foreach_set("use_smooth", [False] * len(mesh.polygons))
    if parent:
        obj.parent = parent
    return obj


def add_box(bm, center, size, bevel=0.0):
    mat = Matrix.Translation(Vector(center)) @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    if bevel > 0:
        verts = ret["verts"]
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)
    return ret["verts"]


def add_cyl(bm, center, radius, depth, segs=16, rot_euler=(0, 0, 0), cap=True):
    mat = Matrix.Translation(Vector(center)) @ Euler(rot_euler).to_matrix().to_4x4()
    return bmesh.ops.create_cone(
        bm, cap_ends=cap, cap_tris=False, segments=segs,
        radius1=radius, radius2=radius, depth=depth, matrix=mat
    )["verts"]


def add_frustum(bm, center, r1, r2, depth, segs=16, rot_euler=(0, 0, 0), cap=True):
    mat = Matrix.Translation(Vector(center)) @ Euler(rot_euler).to_matrix().to_4x4()
    return bmesh.ops.create_cone(
        bm, cap_ends=cap, cap_tris=False, segments=segs,
        radius1=r1, radius2=r2, depth=depth, matrix=mat
    )["verts"]


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    size_kb = os.path.getsize(path) / 1024.0
    print(f"  [GLB] {filename:<34} {size_kb:7.1f} KB")


# ---------------------------------------------------------------------------
# Sculpted Lofted Vehicle Body Helper
# ---------------------------------------------------------------------------
def build_lofted_shell(name, stations, mat, parent=None, smooth_angle=44.0):
    """
    Build a symmetrical sculpted car shell from longitudinal stations.
    Each station: (y, [(x, z), ...]) ordered from bottom-center (x=0) up around
    the sill, shoulder, tumblehome to roof/hood-center (x=0).
    Mirrored automatically across X=0 and capped at front & rear.
    """
    bm = bmesh.new()
    rings = []
    n_pts = len(stations[0][1])
    for y, profile in stations:
        # Full ring: right side bottom->top, then left side top->bottom (skip duplicate x=0)
        ring = []
        for (x, z) in profile:
            ring.append(bm.verts.new((x, y, z)))
        for i in range(n_pts - 2, 0, -1):
            x, z = profile[i]
            ring.append(bm.verts.new((-x, y, z)))
        rings.append(ring)

    ring_len = len(rings[0])
    for r_i in range(len(rings) - 1):
        r0 = rings[r_i]
        r1 = rings[r_i + 1]
        for j in range(ring_len):
            jn = (j + 1) % ring_len
            try:
                bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            except ValueError:
                pass
    # Cap front & rear
    try:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    except ValueError:
        pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
    return make_obj(name, bm, mat, parent=parent, smooth_angle=smooth_angle, uv_scale=0.45)


# ---------------------------------------------------------------------------
# Sculpted Wheel Assembly (Tire + Concave Multi-Spoke Rim + Rotor + Caliper)
# ---------------------------------------------------------------------------
def build_wheel_assembly(prefix, pos, radius, width, is_left, mats, parent, spoke_count=10, twin_spoke=False):
    # Pivot empty for steering/suspension
    knuckle = bpy.data.objects.new(f"steer_{prefix}", None)
    knuckle.location = Vector(pos)
    bpy.context.collection.objects.link(knuckle)
    knuckle.parent = parent

    spin = bpy.data.objects.new(f"wheel_{prefix}", None)
    spin.location = Vector((0, 0, 0))
    bpy.context.collection.objects.link(spin)
    spin.parent = knuckle

    side = -1.0 if is_left else 1.0

    # Curved-shoulder sport tire
    bm_t = bmesh.new()
    segs = 28
    half_w = width * 0.5
    inner_r = radius * 0.68
    prof = [
        (-half_w * 0.88, inner_r),
        (-half_w * 1.02, inner_r + (radius - inner_r) * 0.45),
        (-half_w * 0.94, radius * 0.96),
        (-half_w * 0.72, radius),
        (0.0, radius * 1.008),
        (half_w * 0.72, radius),
        (half_w * 0.94, radius * 0.96),
        (half_w * 1.02, inner_r + (radius - inner_r) * 0.45),
        (half_w * 0.88, inner_r),
        (half_w * 0.80, inner_r * 0.96),
        (-half_w * 0.80, inner_r * 0.96),
    ]
    rings = []
    for i in range(segs):
        a = (2 * math.pi * i) / segs
        ca, sa = math.cos(a), math.sin(a)
        ring = [bm_t.verts.new((px, ca * pr, sa * pr)) for (px, pr) in prof]
        rings.append(ring)
    for i in range(segs):
        r0 = rings[i]
        r1 = rings[(i + 1) % segs]
        for j in range(len(prof)):
            jn = (j + 1) % len(prof)
            bm_t.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    make_obj(f"tire_{prefix}", bm_t, mats["tire"], parent=spin, smooth_angle=52.0, uv_scale=1.5)

    # Alloy barrel + concave spokes + center lock cap
    bm_r = bmesh.new()
    rim_r = radius * 0.695
    barrel_out = side * half_w * 0.88
    barrel_in = -side * half_w * 0.78
    # Outer lip ring
    for i in range(segs):
        a0 = (2 * math.pi * i) / segs
        a1 = (2 * math.pi * (i + 1)) / segs
        for (ro, ri, x0, x1) in [
            (rim_r * 1.02, rim_r * 0.90, barrel_out, barrel_out - side * 0.045),
            (rim_r * 0.92, rim_r * 0.85, barrel_out - side * 0.045, barrel_in),
        ]:
            v0 = bm_r.verts.new((x0, math.cos(a0) * ro, math.sin(a0) * ro))
            v1 = bm_r.verts.new((x0, math.cos(a1) * ro, math.sin(a1) * ro))
            v2 = bm_r.verts.new((x1, math.cos(a1) * ro, math.sin(a1) * ro))
            v3 = bm_r.verts.new((x1, math.cos(a0) * ro, math.sin(a0) * ro))
            bm_r.faces.new((v0, v1, v2, v3) if is_left else (v0, v3, v2, v1))
            w0 = bm_r.verts.new((x0, math.cos(a0) * ri, math.sin(a0) * ri))
            w1 = bm_r.verts.new((x0, math.cos(a1) * ri, math.sin(a1) * ri))
            bm_r.faces.new((v0, w0, w1, v1) if is_left else (v0, v1, w1, w0))
    # Concave spokes
    hub_x = side * (half_w * 0.42)
    lip_x = side * (half_w * 0.82)
    for si in range(spoke_count):
        base_a = (2 * math.pi * si) / spoke_count
        offsets = [-0.075, 0.075] if twin_spoke else [0.0]
        for off in offsets:
            a = base_a + off
            dir_v = Vector((0, math.cos(a), math.sin(a)))
            p_in = Vector((hub_x, 0, 0)) + dir_v * (rim_r * 0.24)
            p_out = Vector((lip_x, 0, 0)) + dir_v * (rim_r * 0.94)
            mid = (p_in + p_out) * 0.5
            vec = p_out - p_in
            length = vec.length
            rot = vec.normalized().to_track_quat("X", "Z").to_euler()
            bm_sp = Matrix.Translation(mid) @ rot.to_matrix().to_4x4() @ Matrix.Diagonal((length, 0.026 if twin_spoke else 0.036, 0.022, 1.0))
            bmesh.ops.create_cube(bm_r, size=1.0, matrix=bm_sp)
    # Hub cylinder
    add_cyl(bm_r, (hub_x, 0, 0), rim_r * 0.28, 0.09, segs=16, rot_euler=(0, math.pi * 0.5, 0))
    bmesh.ops.remove_doubles(bm_r, verts=bm_r.verts, dist=0.001)
    make_obj(f"rim_{prefix}", bm_r, mats["rim"], parent=spin, smooth_angle=42.0, uv_scale=2.0)

    # Drilled brake rotor (spins with wheel)
    bm_d = bmesh.new()
    add_cyl(bm_d, (side * half_w * 0.24, 0, 0), rim_r * 0.72, 0.034, segs=24, rot_euler=(0, math.pi * 0.5, 0))
    make_obj(f"rotor_{prefix}", bm_d, mats["rotor"], parent=spin, smooth_angle=40.0, uv_scale=2.0)

    # Fixed painted brake caliper (attached to steering knuckle, does NOT spin)
    bm_c = bmesh.new()
    cal_y = -rim_r * 0.58 if "f" in prefix else rim_r * 0.58
    add_box(bm_c, (side * half_w * 0.28, cal_y, 0.03), (0.08, 0.115, 0.19), bevel=0.015)
    make_obj(f"caliper_{prefix}", bm_c, mats["caliper"], parent=knuckle, smooth_angle=35.0)


# ---------------------------------------------------------------------------
# Hero Drivable Sports Cars (3 distinct sculpted JDM / Supercar icons)
# ---------------------------------------------------------------------------
def build_hero_car(filename, spec):
    clear_scene()
    root = bpy.data.objects.new(spec["name"], None)
    bpy.context.collection.objects.link(root)

    mats = {
        "paint": make_mat("paint_body", spec["paint"], metallic=0.88, roughness=0.18, coat=1.0, coat_rough=0.03),
        "carbon": make_mat("carbon_trim", (0.045, 0.048, 0.056), metallic=0.32, roughness=0.28, coat=0.85, coat_rough=0.06),
        "glass": make_mat("car_glass", (0.03, 0.045, 0.065), metallic=0.15, roughness=0.04, coat=1.0, coat_rough=0.02, specular=1.0),
        "interior": make_mat("interior_dark", (0.06, 0.062, 0.07), metallic=0.05, roughness=0.72),
        "seat_accent": make_mat("seat_accent", spec["accent"], metallic=0.05, roughness=0.65),
        "tire": make_mat("tire_rubber", (0.045, 0.045, 0.05), metallic=0.02, roughness=0.86),
        "rim": make_mat("alloy_rim", spec["rim"], metallic=0.94, roughness=0.20, coat=0.6),
        "rotor": make_mat("brake_rotor", (0.48, 0.50, 0.54), metallic=0.92, roughness=0.34),
        "caliper": make_mat("brake_caliper", spec["caliper"], metallic=0.45, roughness=0.26, coat=0.9),
        "chrome": make_mat("chrome_exhaust", (0.82, 0.85, 0.90), metallic=0.98, roughness=0.12),
        "grille": make_mat("grille_mesh", (0.025, 0.025, 0.03), metallic=0.4, roughness=0.68),
        "headlight": make_mat("headlights_led", (1.0, 0.97, 0.90), emission=(1.0, 0.96, 0.88), emission_strength=9.0, roughness=0.05),
        "taillight": make_mat("taillights_led", (0.95, 0.06, 0.08), emission=(1.0, 0.06, 0.08), emission_strength=4.5, roughness=0.08),
        "brakelight": make_mat("brake_lights", (1.0, 0.04, 0.05), emission=(1.0, 0.04, 0.05), emission_strength=1.6, roughness=0.08),
        "plate": make_mat("license_plate", (0.94, 0.96, 0.92), metallic=0.05, roughness=0.35),
    }

    # Lower body tub (y from -half_l rear to +half_l front)
    build_lofted_shell("body_main", spec["body_stations"], mats["paint"], parent=root, smooth_angle=44.0)

    # Greenhouse tinted glass canopy sitting smoothly above beltline
    build_lofted_shell("glass_greenhouse", spec["glass_stations"], mats["glass"], parent=root, smooth_angle=52.0)

    # Interior silhouette (bucket seats, dashboard, console, steering wheel)
    bm_in = bmesh.new()
    add_box(bm_in, (0, 0.34, 0.78), (1.34, 0.56, 0.24), bevel=0.04)  # dash
    add_box(bm_in, (0, -0.18, 0.44), (0.28, 1.05, 0.26), bevel=0.03)  # console
    for sx in [-0.36, 0.36]:
        add_box(bm_in, (sx, -0.30, 0.46), (0.44, 0.48, 0.14), bevel=0.03)  # seat base
        add_box(bm_in, (sx, -0.50, 0.74), (0.42, 0.13, 0.54), bevel=0.03)  # seat back
    make_obj("interior_cabin", bm_in, mats["interior"], parent=root, smooth_angle=35.0)

    # Seat accent bolsters
    bm_sa = bmesh.new()
    for sx in [-0.36, 0.36]:
        add_box(bm_sa, (sx - 0.19, -0.49, 0.78), (0.07, 0.15, 0.44), bevel=0.02)
        add_box(bm_sa, (sx + 0.19, -0.49, 0.78), (0.07, 0.15, 0.44), bevel=0.02)
    make_obj("interior_accents", bm_sa, mats["seat_accent"], parent=root, smooth_angle=32.0)

    # Carbon aero package: undertray, front splitter, canards, side skirts, rear diffuser + strakes
    L2 = spec["half_length"]
    W2 = spec["half_width"]
    bm_cf = bmesh.new()
    # Flat dark floorpan undertray
    add_box(bm_cf, (0, 0.0, 0.18), (W2 * 1.72, L2 * 1.82, 0.06), bevel=0.015)
    # Front aggressive splitter blade
    add_box(bm_cf, (0, L2 + 0.04, 0.18), (W2 * 1.94, 0.38, 0.038), bevel=0.01)
    for sx in [-1, 1]:
        # Front dive-plane canards
        add_box(bm_cf, (sx * (W2 * 0.96), L2 - 0.22, 0.32), (0.14, 0.24, 0.022), bevel=0.005)
        # Side skirt blades
        add_box(bm_cf, (sx * (W2 * 0.98), -0.02, 0.19), (0.16, spec["wheelbase"] * 0.86, 0.048), bevel=0.01)
        # Wheel arch dark liner cylinders (gives real recessed depth behind wheels!)
        for wy in [spec["front_y"], spec["rear_y"]]:
            add_cyl(bm_cf, (sx * (W2 * 0.76), wy, spec["wheel_r"] + 0.03),
                    spec["wheel_r"] + 0.055, 0.38, segs=18, rot_euler=(0, math.pi * 0.5, 0))
    # Rear diffuser box + 4 vertical aero strakes
    add_box(bm_cf, (0, -L2 + 0.08, 0.24), (W2 * 1.66, 0.34, 0.18), bevel=0.02)
    for dx in [-0.46, -0.18, 0.18, 0.46]:
        add_box(bm_cf, (dx, -L2 - 0.02, 0.23), (0.035, 0.32, 0.18), bevel=0.006)
    # Rear GT wing / active wing
    wz = spec["wing_z"]
    wy = spec["wing_y"]
    ww = spec["wing_w"]
    add_box(bm_cf, (0, wy, wz), (ww, 0.28, 0.036), bevel=0.012)
    for sx in [-1, 1]:
        # Endplates
        add_box(bm_cf, (sx * (ww * 0.5 + 0.012), wy - 0.01, wz - 0.01), (0.024, 0.36, 0.22), bevel=0.006)
        # Uprights
        add_box(bm_cf, (sx * 0.44, wy + 0.06, wz - 0.14), (0.036, 0.14, 0.28), bevel=0.008)
    # Hood vent louver
    add_box(bm_cf, (0, spec["front_y"] - 0.12, spec["hood_z"]), (0.58, 0.34, 0.028), bevel=0.008)
    # Side wing mirrors
    for sx in [-1, 1]:
        add_box(bm_cf, (sx * (W2 * 0.90), 0.48, 0.91), (0.14, 0.08, 0.045), bevel=0.01)
        add_box(bm_cf, (sx * (W2 * 1.03), 0.46, 0.95), (0.20, 0.14, 0.095), bevel=0.025)
    # Shark-fin roof antenna
    add_box(bm_cf, (0, -0.58, spec["roof_z"] + 0.03), (0.045, 0.16, 0.075), bevel=0.01)
    make_obj("aero_carbon", bm_cf, mats["carbon"], parent=root, smooth_angle=35.0)

    # Front grille intake recess
    bm_gr = bmesh.new()
    add_box(bm_gr, (0, L2 - 0.02, 0.36), (W2 * 1.18, 0.14, 0.24), bevel=0.02)
    for sx in [-1, 1]:
        add_box(bm_gr, (sx * W2 * 0.72, L2 - 0.08, 0.36), (0.28, 0.12, 0.20), bevel=0.015)
    make_obj("front_grille", bm_gr, mats["grille"], parent=root, smooth_angle=32.0)

    # Quad titanium exhaust tips
    bm_ex = bmesh.new()
    for sx in [-0.66, -0.48, 0.48, 0.66]:
        add_cyl(bm_ex, (sx, -L2 - 0.02, 0.26), 0.056, 0.18, segs=16, rot_euler=(math.pi * 0.5, 0, 0))
    make_obj("exhaust_tips", bm_ex, mats["chrome"], parent=root, smooth_angle=45.0)

    # Headlights (sharp LED blades)
    bm_hl = bmesh.new()
    for sx in [-1, 1]:
        add_box(bm_hl, (sx * (W2 * 0.68), L2 - 0.24, spec["headlight_z"]), (0.34, 0.20, 0.072), bevel=0.018)
        add_box(bm_hl, (sx * (W2 * 0.80), L2 - 0.36, spec["headlight_z"] + 0.03), (0.14, 0.22, 0.042), bevel=0.01)
    make_obj("headlights", bm_hl, mats["headlight"], parent=root, smooth_angle=40.0)

    # Signature taillights (distinct per car!)
    bm_tl = bmesh.new()
    bm_bl = bmesh.new()
    style = spec["taillight_style"]
    tz = spec["taillight_z"]
    if style == "quad_halo":  # Iconic GT-R twin round LEDs
        for sx in [-0.74, -0.50, 0.50, 0.74]:
            add_cyl(bm_tl, (sx, -L2 + 0.03, tz), 0.088, 0.06, segs=18, rot_euler=(math.pi * 0.5, 0, 0))
            add_cyl(bm_bl, (sx, -L2 + 0.01, tz), 0.062, 0.06, segs=18, rot_euler=(math.pi * 0.5, 0, 0))
    elif style == "lightbar":  # Sweeping ruby blade bar
        add_box(bm_tl, (0, -L2 + 0.02, tz), (W2 * 1.66, 0.07, 0.078), bevel=0.018)
        add_box(bm_bl, (0, -L2 - 0.005, tz + 0.01), (W2 * 1.24, 0.04, 0.046), bevel=0.01)
    else:  # Hypercar twin angled fangs
        for sx in [-1, 1]:
            add_box(bm_tl, (sx * 0.68, -L2 + 0.02, tz), (0.44, 0.07, 0.065), bevel=0.015)
            add_box(bm_bl, (sx * 0.62, -L2 - 0.005, tz + 0.04), (0.30, 0.05, 0.045), bevel=0.01)
    make_obj("taillights", bm_tl, mats["taillight"], parent=root, smooth_angle=42.0)
    make_obj("brake_lights", bm_bl, mats["brakelight"], parent=root, smooth_angle=42.0)

    # Rear license plate rectangle
    bm_pl = bmesh.new()
    add_box(bm_pl, (0, -L2 + 0.01, 0.50), (0.36, 0.03, 0.17), bevel=0.005)
    make_obj("license_plate", bm_pl, mats["plate"], parent=root, smooth_angle=15.0)

    # 4 Separate Wheel Assemblies
    wr = spec["wheel_r"]
    tw = spec["wheel_w"]
    tx_f = spec["track_front"] * 0.5
    tx_r = spec["track_rear"] * 0.5
    build_wheel_assembly("fl", (-tx_f, spec["front_y"], wr), wr, tw, True, mats, root, spec["spokes"], spec["twin_spoke"])
    build_wheel_assembly("fr", (tx_f, spec["front_y"], wr), wr, tw, False, mats, root, spec["spokes"], spec["twin_spoke"])
    build_wheel_assembly("rl", (-tx_r, spec["rear_y"], wr), wr, tw * 1.12, True, mats, root, spec["spokes"], spec["twin_spoke"])
    build_wheel_assembly("rr", (tx_r, spec["rear_y"], wr), wr, tw * 1.12, False, mats, root, spec["spokes"], spec["twin_spoke"])

    export_glb(filename)


def gtr_spec():
    # Widebody Japanese twin-turbo coupe (4.65m x 2.00m x 1.32m)
    # Station profile: (x, z) from bottom centerline -> sill -> fender flare -> shoulder -> roof/hood centerline
    body = [
        (-2.30, [(0, 0.24), (0.68, 0.24), (0.94, 0.34), (0.95, 0.68), (0.86, 0.88), (0.62, 0.92), (0, 0.94)]),
        (-2.05, [(0, 0.23), (0.78, 0.23), (1.02, 0.36), (1.03, 0.72), (0.92, 0.93), (0.68, 0.96), (0, 0.98)]),
        (-1.42, [(0, 0.22), (0.82, 0.22), (1.04, 0.38), (1.04, 0.76), (0.90, 0.98), (0.64, 1.00), (0, 1.02)]),
        (-0.80, [(0, 0.21), (0.80, 0.21), (0.98, 0.36), (0.98, 0.72), (0.88, 0.94), (0.62, 0.96), (0, 0.97)]),
        ( 0.00, [(0, 0.21), (0.78, 0.21), (0.97, 0.35), (0.97, 0.72), (0.88, 0.92), (0.62, 0.94), (0, 0.94)]),
        ( 0.65, [(0, 0.21), (0.80, 0.21), (0.99, 0.35), (0.99, 0.72), (0.89, 0.90), (0.64, 0.88), (0, 0.88)]),
        ( 1.38, [(0, 0.20), (0.82, 0.20), (1.02, 0.34), (1.01, 0.68), (0.86, 0.82), (0.58, 0.79), (0, 0.80)]),
        ( 2.02, [(0, 0.20), (0.72, 0.20), (0.93, 0.30), (0.90, 0.56), (0.74, 0.68), (0.48, 0.69), (0, 0.68)]),
        ( 2.30, [(0, 0.20), (0.56, 0.21), (0.78, 0.29), (0.76, 0.48), (0.62, 0.58), (0.40, 0.59), (0, 0.58)]),
    ]
    glass = [
        (-1.40, [(0, 0.94), (0.68, 0.93), (0.62, 0.97), (0.42, 0.99), (0, 1.00)]),
        (-0.85, [(0, 0.92), (0.78, 0.90), (0.68, 1.15), (0.52, 1.24), (0, 1.27)]),
        (-0.15, [(0, 0.90), (0.80, 0.89), (0.68, 1.20), (0.54, 1.31), (0, 1.34)]),
        ( 0.42, [(0, 0.88), (0.78, 0.87), (0.66, 1.14), (0.52, 1.24), (0, 1.26)]),
        ( 0.92, [(0, 0.86), (0.72, 0.85), (0.62, 0.89), (0.44, 0.91), (0, 0.91)]),
    ]
    return {
        "name": "kitsune_gtr",
        "paint": (0.04, 0.24, 0.68),  # Midnight Bayside Metallic Blue
        "accent": (0.88, 0.12, 0.18),
        "rim": (0.14, 0.15, 0.17),  # Gunmetal forged
        "caliper": (0.95, 0.62, 0.04),  # Brembo gold
        "body_stations": body,
        "glass_stations": glass,
        "half_length": 2.30,
        "half_width": 1.02,
        "wheelbase": 2.78,
        "front_y": 1.39,
        "rear_y": -1.39,
        "track_front": 1.76,
        "track_rear": 1.82,
        "wheel_r": 0.355,
        "wheel_w": 0.28,
        "spokes": 6,
        "twin_spoke": True,
        "wing_y": -2.08,
        "wing_z": 1.18,
        "wing_w": 1.88,
        "hood_z": 0.84,
        "roof_z": 1.34,
        "headlight_z": 0.63,
        "taillight_z": 0.77,
        "taillight_style": "quad_halo",
    }


def rx_spec():
    # Sleek low-slung JDM rotary fastback (4.45m x 1.92m x 1.24m)
    body = [
        (-2.22, [(0, 0.22), (0.66, 0.22), (0.90, 0.32), (0.92, 0.62), (0.82, 0.82), (0.58, 0.86), (0, 0.88)]),
        (-1.85, [(0, 0.21), (0.76, 0.21), (0.98, 0.34), (0.99, 0.66), (0.88, 0.88), (0.62, 0.90), (0, 0.92)]),
        (-1.32, [(0, 0.20), (0.78, 0.20), (0.99, 0.35), (0.99, 0.69), (0.86, 0.90), (0.60, 0.92), (0, 0.93)]),
        (-0.70, [(0, 0.19), (0.76, 0.19), (0.94, 0.33), (0.94, 0.66), (0.84, 0.86), (0.58, 0.88), (0, 0.88)]),
        ( 0.05, [(0, 0.19), (0.75, 0.19), (0.93, 0.32), (0.93, 0.65), (0.84, 0.85), (0.58, 0.86), (0, 0.86)]),
        ( 0.70, [(0, 0.19), (0.76, 0.19), (0.95, 0.32), (0.95, 0.64), (0.84, 0.82), (0.58, 0.79), (0, 0.78)]),
        ( 1.36, [(0, 0.18), (0.78, 0.18), (0.98, 0.31), (0.97, 0.62), (0.82, 0.74), (0.54, 0.71), (0, 0.69)]),
        ( 1.98, [(0, 0.18), (0.68, 0.18), (0.88, 0.28), (0.84, 0.50), (0.68, 0.60), (0.44, 0.60), (0, 0.58)]),
        ( 2.22, [(0, 0.18), (0.52, 0.19), (0.72, 0.25), (0.70, 0.42), (0.56, 0.50), (0.36, 0.51), (0, 0.50)]),
    ]
    glass = [
        (-1.46, [(0, 0.86), (0.62, 0.85), (0.56, 0.91), (0.38, 0.93), (0, 0.94)]),
        (-0.82, [(0, 0.84), (0.72, 0.83), (0.62, 1.07), (0.46, 1.16), (0, 1.19)]),
        (-0.18, [(0, 0.82), (0.76, 0.82), (0.62, 1.13), (0.48, 1.22), (0, 1.24)]),
        ( 0.38, [(0, 0.80), (0.74, 0.80), (0.60, 1.06), (0.46, 1.15), (0, 1.17)]),
        ( 0.88, [(0, 0.78), (0.68, 0.77), (0.56, 0.82), (0.38, 0.83), (0, 0.84)]),
    ]
    return {
        "name": "akatsuki_rx",
        "paint": (0.72, 0.05, 0.08),  # Rising Sun Crimson Metallic
        "accent": (0.96, 0.76, 0.18),
        "rim": (0.78, 0.62, 0.30),  # Bronze motorsport wheels
        "caliper": (0.88, 0.06, 0.08),
        "body_stations": body,
        "glass_stations": glass,
        "half_length": 2.22,
        "half_width": 0.98,
        "wheelbase": 2.66,
        "front_y": 1.33,
        "rear_y": -1.33,
        "track_front": 1.68,
        "track_rear": 1.74,
        "wheel_r": 0.34,
        "wheel_w": 0.26,
        "spokes": 5,
        "twin_spoke": True,
        "wing_y": -2.02,
        "wing_z": 1.04,
        "wing_w": 1.78,
        "hood_z": 0.75,
        "roof_z": 1.24,
        "headlight_z": 0.56,
        "taillight_z": 0.72,
        "taillight_style": "lightbar",
    }


def hyper_spec():
    # Cab-forward mid-engine Japanese V10 hypercar (4.72m x 2.08m x 1.16m)
    body = [
        (-2.36, [(0, 0.20), (0.76, 0.20), (1.00, 0.32), (1.03, 0.64), (0.90, 0.84), (0.64, 0.86), (0, 0.87)]),
        (-1.82, [(0, 0.19), (0.82, 0.19), (1.06, 0.34), (1.07, 0.70), (0.92, 0.90), (0.64, 0.93), (0, 0.95)]),
        (-1.26, [(0, 0.18), (0.84, 0.18), (1.08, 0.35), (1.07, 0.72), (0.92, 0.90), (0.62, 0.92), (0, 0.94)]),
        (-0.52, [(0, 0.17), (0.78, 0.17), (0.96, 0.33), (0.94, 0.66), (0.84, 0.82), (0.58, 0.84), (0, 0.84)]),
        ( 0.25, [(0, 0.17), (0.78, 0.17), (0.98, 0.32), (0.98, 0.62), (0.84, 0.78), (0.58, 0.79), (0, 0.79)]),
        ( 0.92, [(0, 0.17), (0.80, 0.17), (1.02, 0.30), (1.01, 0.58), (0.86, 0.72), (0.56, 0.68), (0, 0.66)]),
        ( 1.50, [(0, 0.16), (0.80, 0.16), (1.02, 0.28), (1.00, 0.54), (0.82, 0.66), (0.52, 0.60), (0, 0.56)]),
        ( 2.12, [(0, 0.15), (0.68, 0.16), (0.88, 0.24), (0.84, 0.44), (0.64, 0.52), (0.38, 0.50), (0, 0.46)]),
        ( 2.36, [(0, 0.15), (0.50, 0.16), (0.68, 0.22), (0.66, 0.36), (0.48, 0.42), (0.28, 0.42), (0, 0.40)]),
    ]
    glass = [
        (-1.12, [(0, 0.86), (0.58, 0.85), (0.52, 0.92), (0.34, 0.94), (0, 0.95)]),
        (-0.35, [(0, 0.82), (0.72, 0.81), (0.60, 1.04), (0.44, 1.13), (0, 1.16)]),
        ( 0.32, [(0, 0.78), (0.74, 0.78), (0.60, 1.05), (0.44, 1.14), (0, 1.16)]),
        ( 0.88, [(0, 0.74), (0.70, 0.74), (0.56, 0.94), (0.40, 1.00), (0, 1.02)]),
        ( 1.24, [(0, 0.68), (0.62, 0.68), (0.50, 0.72), (0.32, 0.73), (0, 0.73)]),
    ]
    return {
        "name": "hayabusa_v10",
        "paint": (0.90, 0.92, 0.95),  # Pearl Championship White
        "accent": (0.04, 0.78, 0.96),
        "rim": (0.10, 0.11, 0.13),
        "caliper": (0.05, 0.80, 0.98),
        "body_stations": body,
        "glass_stations": glass,
        "half_length": 2.36,
        "half_width": 1.05,
        "wheelbase": 2.74,
        "front_y": 1.42,
        "rear_y": -1.32,
        "track_front": 1.80,
        "track_rear": 1.88,
        "wheel_r": 0.355,
        "wheel_w": 0.29,
        "spokes": 10,
        "twin_spoke": False,
        "wing_y": -2.18,
        "wing_z": 1.09,
        "wing_w": 1.98,
        "hood_z": 0.66,
        "roof_z": 1.16,
        "headlight_z": 0.52,
        "taillight_z": 0.72,
        "taillight_style": "fangs",
    }


# ---------------------------------------------------------------------------
# Traffic Vehicles (5 Japanese urban archetypes)
# ---------------------------------------------------------------------------
def build_traffic_vehicle(filename, style):
    clear_scene()
    root = bpy.data.objects.new(f"traffic_{style}", None)
    bpy.context.collection.objects.link(root)

    palette = {
        "sedan": (0.72, 0.75, 0.80),
        "taxi": (0.06, 0.08, 0.12),  # Tokyo black/midnight taxi with gold band
        "kei": (0.86, 0.84, 0.78),
        "hatch": (0.20, 0.38, 0.62),
        "truck": (0.90, 0.92, 0.94),
    }
    paint = make_mat("paint_body", palette[style], metallic=0.55 if style != "truck" else 0.15,
                     roughness=0.28, coat=0.8, coat_rough=0.06)
    glass = make_mat("car_glass", (0.05, 0.07, 0.10), metallic=0.2, roughness=0.06, coat=0.9)
    tire = make_mat("tire_rubber", (0.05, 0.05, 0.055), roughness=0.88)
    rim = make_mat("alloy_rim", (0.68, 0.70, 0.74), metallic=0.85, roughness=0.28)
    hl = make_mat("headlights_led", (1.0, 0.95, 0.82), emission=(1.0, 0.94, 0.80), emission_strength=6.5)
    tl = make_mat("taillights_led", (0.95, 0.08, 0.08), emission=(1.0, 0.08, 0.08), emission_strength=3.5)
    dark = make_mat("trim_dark", (0.08, 0.085, 0.095), roughness=0.7)

    dims = {
        "sedan": (0.90, 2.25, 0.74, 1.44, 0.33, 1.38),
        "taxi":  (0.88, 2.22, 0.76, 1.48, 0.33, 1.36),
        "kei":   (0.76, 1.72, 0.76, 1.82, 0.28, 1.18),
        "hatch": (0.85, 1.98, 0.72, 1.46, 0.31, 1.24),
        "truck": (1.02, 2.95, 0.88, 2.65, 0.39, 1.90),
    }
    w2, l2, belt_z, top_z, wr, wb2 = dims[style]

    bm_b = bmesh.new()
    bm_g = bmesh.new()
    bm_d = bmesh.new()

    if style == "truck":
        # Cab + rear box cargo
        add_box(bm_b, (0, l2 - 0.85, 1.18), (w2 * 1.90, 1.62, 1.66), bevel=0.08)
        add_box(bm_b, (0, -0.82, 1.72), (w2 * 2.02, 3.85, 2.08), bevel=0.06)
        add_box(bm_g, (0, l2 - 0.14, 1.42), (w2 * 1.72, 0.28, 0.68), bevel=0.04)
        add_box(bm_d, (0, 0.0, 0.48), (w2 * 1.72, l2 * 1.82, 0.30), bevel=0.03)
    elif style == "kei":
        add_box(bm_b, (0, 0, 0.56), (w2 * 1.96, l2 * 1.96, 0.68), bevel=0.09)
        add_box(bm_b, (0, -0.14, 1.32), (w2 * 1.84, l2 * 1.68, 1.00), bevel=0.10)
        add_box(bm_g, (0, -0.12, 1.36), (w2 * 1.88, l2 * 1.54, 0.56), bevel=0.06)
    else:
        add_box(bm_b, (0, 0, 0.52), (w2 * 1.96, l2 * 1.96, 0.58), bevel=0.11)
        cab_len = l2 * (1.28 if style == "hatch" else 1.12)
        cab_y = -0.22 if style == "hatch" else -0.14
        add_box(bm_b, (0, cab_y, 1.08), (w2 * 1.68, cab_len, 0.68), bevel=0.14)
        add_box(bm_g, (0, cab_y, 1.09), (w2 * 1.72, cab_len * 0.90, 0.44), bevel=0.08)

    # Bumpers/mirrors
    add_box(bm_d, (0, l2 - 0.06, 0.34), (w2 * 1.92, 0.22, 0.24), bevel=0.04)
    add_box(bm_d, (0, -l2 + 0.06, 0.36), (w2 * 1.92, 0.22, 0.26), bevel=0.04)

    make_obj("body_main", bm_b, paint, parent=root, smooth_angle=44.0)
    make_obj("glass_greenhouse", bm_g, glass, parent=root, smooth_angle=48.0)
    make_obj("trim_dark", bm_d, dark, parent=root, smooth_angle=35.0)

    if style == "taxi":
        # Glowing Japanese taxi roof lantern & side stripe
        lantern_mat = make_mat("taxi_lantern", (1.0, 0.68, 0.14), emission=(1.0, 0.68, 0.12), emission_strength=6.5)
        bm_l = bmesh.new()
        add_box(bm_l, (0, 0.05, top_z + 0.06), (0.34, 0.20, 0.16), bevel=0.04)
        make_obj("taxi_lantern", bm_l, lantern_mat, parent=root)

    # Headlights & taillights
    bm_hl = bmesh.new()
    bm_tl = bmesh.new()
    for sx in [-1, 1]:
        add_box(bm_hl, (sx * (w2 * 0.72), l2 - 0.04, 0.66 if style != "truck" else 0.78), (0.30, 0.12, 0.14), bevel=0.02)
        add_box(bm_tl, (sx * (w2 * 0.74), -l2 + 0.04, 0.70), (0.30, 0.10, 0.14), bevel=0.02)
    make_obj("headlights", bm_hl, hl, parent=root)
    make_obj("taillights", bm_tl, tl, parent=root)

    # Simple clean wheels
    for (p, sx, wy) in [("fl", -w2 * 0.88, wb2), ("fr", w2 * 0.88, wb2), ("rl", -w2 * 0.88, -wb2), ("rr", w2 * 0.88, -wb2)]:
        bm_w = bmesh.new()
        add_cyl(bm_w, (sx, wy, wr), wr, 0.22, segs=16, rot_euler=(0, math.pi * 0.5, 0))
        make_obj(f"wheel_{p}", bm_w, tire, parent=root, smooth_angle=50.0)
        bm_rm = bmesh.new()
        add_cyl(bm_rm, (sx + (-0.06 if sx < 0 else 0.06), wy, wr), wr * 0.64, 0.14, segs=12, rot_euler=(0, math.pi * 0.5, 0))
        make_obj(f"rim_{p}", bm_rm, rim, parent=root, smooth_angle=45.0)

    export_glb(filename)


# ---------------------------------------------------------------------------
# Japanese Architecture & Landmark GLBs (normalized footprint around origin, base Z=0)
# ---------------------------------------------------------------------------
def build_skyscraper_glass():
    clear_scene()
    root = bpy.data.objects.new("bld_skyscraper_glass", None)
    bpy.context.collection.objects.link(root)

    m_fac = make_mat("facade_glass", (0.28, 0.36, 0.48), metallic=0.65, roughness=0.22)
    m_mul = make_mat("steel_frame", (0.16, 0.18, 0.22), metallic=0.82, roughness=0.35)
    m_pod = make_mat("podium_stone", (0.20, 0.21, 0.24), metallic=0.1, roughness=0.65)
    m_red = make_mat("aviation_beacon", (1.0, 0.12, 0.08), emission=(1.0, 0.1, 0.08), emission_strength=8.0)

    bm_f = bmesh.new()
    bm_m = bmesh.new()
    bm_p = bmesh.new()
    bm_r = bmesh.new()

    # Ground podium
    add_box(bm_p, (0, 0, 5.5), (28.0, 28.0, 11.0), bevel=0.3)
    # Recessed entrance canopy
    add_box(bm_m, (0, 15.2, 4.4), (16.0, 3.8, 0.65), bevel=0.1)
    # Main tower shaft + stepped upper tier
    add_box(bm_f, (0, 0, 38.0), (22.0, 22.0, 56.0), bevel=0.25)
    add_box(bm_f, (0, 0, 74.0), (17.5, 17.5, 18.0), bevel=0.25)
    # Architectural vertical fins along all 4 sides
    for s in [-1, 1]:
        for off in [-8.0, -4.0, 0.0, 4.0, 8.0]:
            add_box(bm_m, (off, s * 11.2, 38.0), (0.48, 0.68, 56.0))
            add_box(bm_m, (s * 11.2, off, 38.0), (0.68, 0.48, 56.0))
    # Crown mechanical penthouse + illuminated cornice trim
    add_box(bm_p, (0, 0, 85.2), (12.0, 12.0, 4.6), bevel=0.2)
    add_cyl(bm_m, (0, 0, 91.5), 0.35, 10.0, segs=8)
    add_box(bm_r, (0, 0, 96.8), (0.8, 0.8, 0.8), bevel=0.15)
    for cx in [-8.4, 8.4]:
        for cy in [-8.4, 8.4]:
            add_box(bm_r, (cx, cy, 83.4), (0.6, 0.6, 0.6), bevel=0.1)

    make_obj("tower_facade", bm_f, m_fac, parent=root, smooth_angle=15.0, uv_scale=0.045)
    make_obj("tower_mullions", bm_m, m_mul, parent=root, smooth_angle=15.0, uv_scale=0.12)
    make_obj("tower_podium", bm_p, m_pod, parent=root, smooth_angle=18.0, uv_scale=0.08)
    make_obj("tower_beacons", bm_r, m_red, parent=root, smooth_angle=35.0)
    export_glb("bld_skyscraper_glass.glb")


def build_skyscraper_setback():
    clear_scene()
    root = bpy.data.objects.new("bld_skyscraper_setback", None)
    bpy.context.collection.objects.link(root)

    m_fac = make_mat("facade_concrete", (0.52, 0.52, 0.54), metallic=0.15, roughness=0.58)
    m_trim = make_mat("metal_trim", (0.14, 0.16, 0.20), metallic=0.75, roughness=0.35)
    m_glow = make_mat("crown_neon", (0.25, 0.85, 1.0), emission=(0.25, 0.85, 1.0), emission_strength=6.0)

    bm_f = bmesh.new()
    bm_t = bmesh.new()
    bm_g = bmesh.new()

    add_box(bm_f, (0, 0, 14.0), (26.0, 22.0, 28.0), bevel=0.3)
    add_box(bm_f, (0, -1.5, 38.0), (21.5, 17.5, 22.0), bevel=0.25)
    add_box(bm_f, (0, -2.5, 58.0), (16.5, 13.5, 20.0), bevel=0.25)
    # Terrace slab lips + rooftop billboard frame
    add_box(bm_t, (0, 0, 28.2), (26.8, 22.8, 0.8))
    add_box(bm_t, (0, -1.5, 49.2), (22.2, 18.2, 0.8))
    add_box(bm_t, (0, -2.5, 68.4), (17.2, 14.2, 0.9))
    add_box(bm_t, (0, 3.8, 72.0), (13.0, 1.2, 6.5))
    add_box(bm_g, (0, -2.5, 68.8), (17.4, 14.4, 0.55))

    make_obj("setback_facade", bm_f, m_fac, parent=root, smooth_angle=15.0, uv_scale=0.05)
    make_obj("setback_trim", bm_t, m_trim, parent=root, smooth_angle=18.0, uv_scale=0.1)
    make_obj("setback_crown", bm_g, m_glow, parent=root, smooth_angle=25.0)
    export_glb("bld_skyscraper_setback.glb")


def build_midrise_commercial():
    clear_scene()
    root = bpy.data.objects.new("bld_midrise_commercial", None)
    bpy.context.collection.objects.link(root)

    m_fac = make_mat("facade_tile", (0.58, 0.48, 0.40), roughness=0.58)
    m_shop = make_mat("storefront_base", (0.14, 0.16, 0.20), roughness=0.45)
    m_trim = make_mat("steel_trim", (0.28, 0.30, 0.34), metallic=0.65, roughness=0.42)
    m_awn = make_mat("awning_red", (0.72, 0.10, 0.12), roughness=0.72)

    bm_f = bmesh.new()
    bm_s = bmesh.new()
    bm_t = bmesh.new()
    bm_a = bmesh.new()

    # Ground shop plinth
    add_box(bm_s, (0, 0, 2.4), (18.4, 16.4, 4.8), bevel=0.15)
    # Main mid-rise tiled shaft
    add_box(bm_f, (0, 0, 15.8), (18.0, 16.0, 22.0), bevel=0.2)
    # Front awning overhang
    add_box(bm_a, (0, 9.0, 4.2), (17.2, 2.2, 0.55), bevel=0.1)
    # Rooftop water tank + HVAC units + perimeter parapet
    add_box(bm_t, (0, 0, 27.2), (18.6, 16.6, 0.9))
    add_box(bm_t, (-4.5, -2.5, 29.2), (4.2, 3.6, 3.2), bevel=0.1)
    add_cyl(bm_t, (4.8, -3.2, 29.8), 1.8, 3.6, segs=12)
    # External AC condenser units along side wall
    for rz in [7.2, 11.2, 15.2, 19.2]:
        for ax in [-5.5, 0.0, 5.5]:
            add_box(bm_t, (ax, 8.28, rz), (1.3, 0.6, 0.85), bevel=0.05)

    make_obj("midrise_facade", bm_f, m_fac, parent=root, smooth_angle=15.0, uv_scale=0.075)
    make_obj("midrise_shop", bm_s, m_shop, parent=root, smooth_angle=15.0, uv_scale=0.1)
    make_obj("midrise_trim", bm_t, m_trim, parent=root, smooth_angle=20.0, uv_scale=0.15)
    make_obj("midrise_awning", bm_a, m_awn, parent=root, smooth_angle=25.0, uv_scale=0.2)
    export_glb("bld_midrise_commercial.glb")


def build_corner_flagship():
    """Iconic curved Shibuya 109 / Q-FRONT style flagship corner tower with curved wrap screen."""
    clear_scene()
    root = bpy.data.objects.new("bld_corner_flagship", None)
    bpy.context.collection.objects.link(root)

    m_fac = make_mat("facade_arcade", (0.20, 0.20, 0.28), metallic=0.45, roughness=0.35)
    m_scr = make_mat("flagship_screen", (0.95, 0.95, 1.0), emission=(0.8, 0.9, 1.0), emission_strength=2.2)
    m_trim = make_mat("steel_trim", (0.14, 0.16, 0.20), metallic=0.82, roughness=0.28)
    m_neon = make_mat("neon_ring", (1.0, 0.22, 0.62), emission=(1.0, 0.22, 0.62), emission_strength=7.0)

    bm_f = bmesh.new()
    bm_t = bmesh.new()
    bm_n = bmesh.new()
    add_box(bm_f, (0, -2.5, 18.0), (20.0, 17.0, 36.0), bevel=0.35)
    # Sweeping curved front cylinder tower
    add_cyl(bm_f, (0, 6.2, 21.0), 8.2, 42.0, segs=24)
    # Horizontal stainless crown bands + magenta neon ring
    for hz in [6.5, 18.0, 31.0, 42.0]:
        add_cyl(bm_t, (0, 6.2, hz), 8.65, 0.75, segs=24)
    add_cyl(bm_n, (0, 6.2, 42.6), 8.5, 0.55, segs=24)
    add_cyl(bm_n, (0, 6.2, 7.2), 8.55, 0.35, segs=24)

    # Curved front LED billboard wrap panel (120 deg arc facing +Y)
    bm_s = bmesh.new()
    segs = 14
    r = 8.48
    z0, z1 = 10.5, 25.5
    uv_l = bm_s.loops.layers.uv.verify()
    verts_b = []
    verts_t = []
    for i in range(segs + 1):
        t = i / segs
        ang = math.radians(30 + 120 * t)
        x = math.cos(ang) * r
        y = 6.2 + math.sin(ang) * r
        verts_b.append(bm_s.verts.new((x, y, z0)))
        verts_t.append(bm_s.verts.new((x, y, z1)))
    for i in range(segs):
        f = bm_s.faces.new((verts_b[i + 1], verts_b[i], verts_t[i], verts_t[i + 1]))
        t0, t1 = i / segs, (i + 1) / segs
        f.loops[0][uv_l].uv = (1.0 - t1, 0.0)
        f.loops[1][uv_l].uv = (1.0 - t0, 0.0)
        f.loops[2][uv_l].uv = (1.0 - t0, 1.0)
        f.loops[3][uv_l].uv = (1.0 - t1, 1.0)

    make_obj("flagship_body", bm_f, m_fac, parent=root, smooth_angle=45.0, uv_scale=0.055)
    make_obj("flagship_trim", bm_t, m_trim, parent=root, smooth_angle=40.0, uv_scale=0.1)
    make_obj("flagship_neon", bm_n, m_neon, parent=root, smooth_angle=45.0)
    make_obj("flagship_screen", bm_s, m_scr, parent=root, smooth_angle=50.0, auto_uv=False)
    export_glb("bld_corner_flagship.glb")


def build_tokyo_tower():
    """Iconic red-and-white lattice steel Tokyo Tower landmark (~165m tall)."""
    clear_scene()
    root = bpy.data.objects.new("landmark_tokyo_tower", None)
    bpy.context.collection.objects.link(root)

    m_red = make_mat("tower_red", (0.90, 0.14, 0.08), metallic=0.35, roughness=0.42,
                     emission=(0.95, 0.18, 0.08), emission_strength=1.4)
    m_wht = make_mat("tower_white", (0.94, 0.94, 0.96), metallic=0.35, roughness=0.38,
                     emission=(0.95, 0.92, 0.86), emission_strength=1.2)
    m_deck = make_mat("tower_deck_glass", (0.98, 0.82, 0.56), emission=(1.0, 0.78, 0.42),
                      emission_strength=3.2, roughness=0.18)

    bm_r = bmesh.new()
    bm_w = bmesh.new()
    bm_d = bmesh.new()

    def leg_radius(z):
        t = z / 138.0
        return 26.0 * ((1.0 - t * 0.86) ** 1.65) + 1.8

    def add_strut(bm, p0, p1, thick):
        v = Vector(p1) - Vector(p0)
        length = v.length
        if length < 0.1:
            return
        mid = (Vector(p0) + Vector(p1)) * 0.5
        rot = v.normalized().to_track_quat("Z", "X").to_matrix().to_4x4()
        mat = Matrix.Translation(mid) @ rot @ Matrix.Diagonal((thick, thick, length, 1.0))
        bmesh.ops.create_cube(bm, size=1.0, matrix=mat)

    levels = [0, 18, 36, 54, 70, 86, 102, 118, 134]
    for li in range(len(levels) - 1):
        z0, z1 = levels[li], levels[li + 1]
        r0, r1 = leg_radius(z0), leg_radius(z1)
        bm = bm_r if (li % 2 == 0) else bm_w
        corners0 = [(r0, r0, z0), (-r0, r0, z0), (-r0, -r0, z0), (r0, -r0, z0)]
        corners1 = [(r1, r1, z1), (-r1, r1, z1), (-r1, -r1, z1), (r1, -r1, z1)]
        thick = max(0.55, 1.65 - li * 0.13)
        for ci in range(4):
            cn = (ci + 1) % 4
            add_strut(bm, corners0[ci], corners1[ci], thick)
            add_strut(bm, corners1[ci], corners1[cn], thick * 0.72)
            # X cross-bracing on every face
            add_strut(bm, corners0[ci], corners1[cn], thick * 0.45)
            add_strut(bm, corners0[cn], corners1[ci], thick * 0.45)

    # FootTown base building plinth
    add_box(bm_w, (0, 0, 5.0), (26.0, 26.0, 10.0), bevel=0.4)
    # Main observation deck (z=68m)
    add_box(bm_w, (0, 0, 68.0), (20.5, 20.5, 7.2), bevel=0.4)
    add_box(bm_d, (0, 0, 68.2), (21.2, 21.2, 3.6), bevel=0.2)
    # Special upper deck (z=116m)
    add_box(bm_w, (0, 0, 116.0), (10.5, 10.5, 5.5), bevel=0.3)
    add_box(bm_d, (0, 0, 116.0), (11.1, 11.1, 2.8), bevel=0.2)
    # Spire antenna
    add_frustum(bm_w, (0, 0, 149.0), 1.4, 0.35, 30.0, segs=10)
    add_box(bm_d, (0, 0, 165.0), (1.4, 1.4, 1.4), bevel=0.3)

    make_obj("tower_red", bm_r, m_red, parent=root, smooth_angle=20.0)
    make_obj("tower_white", bm_w, m_wht, parent=root, smooth_angle=20.0)
    make_obj("tower_decks", bm_d, m_deck, parent=root, smooth_angle=25.0)
    export_glb("landmark_tokyo_tower.glb")


def build_torii_gate():
    clear_scene()
    root = bpy.data.objects.new("landmark_torii_gate", None)
    bpy.context.collection.objects.link(root)

    m_ver = make_mat("torii_vermilion", (0.86, 0.11, 0.05), roughness=0.38, coat=0.45)
    m_blk = make_mat("torii_black", (0.04, 0.04, 0.05), roughness=0.48)
    m_gld = make_mat("torii_gold", (0.95, 0.76, 0.22), metallic=0.9, roughness=0.22)

    bm_v = bmesh.new()
    bm_b = bmesh.new()
    bm_g = bmesh.new()

    # Twin pillars (14m span so cars drive right through!)
    for sx in [-7.2, 7.2]:
        add_cyl(bm_b, (sx, 0, 0.9), 0.78, 1.8, segs=16)  # stone base collar
        add_frustum(bm_v, (sx, 0, 6.2), 0.62, 0.50, 10.6, segs=16)
    # Lower tie beam (nuki)
    add_box(bm_v, (0, 0, 8.6), (19.6, 0.62, 0.85), bevel=0.06)
    # Center plaque (gakuzuka)
    add_box(bm_b, (0, 0, 9.8), (1.35, 0.52, 1.8), bevel=0.04)
    add_box(bm_g, (0, 0.28, 9.8), (0.82, 0.12, 1.25), bevel=0.02)
    # Upper curved lintel (kasagi) + dark cap
    add_box(bm_v, (0, 0, 11.1), (22.4, 1.15, 0.95), bevel=0.08)
    add_box(bm_b, (0, 0, 11.75), (23.6, 1.48, 0.58), bevel=0.06)
    for sx in [-1, 1]:
        # Swept upturned wing tips
        mat = Matrix.Translation(Vector((sx * 12.2, 0, 12.1))) @ Euler((0, -sx * 0.24, 0)).to_matrix().to_4x4() @ Matrix.Diagonal((2.6, 1.52, 0.62, 1.0))
        bmesh.ops.create_cube(bm_b, size=1.0, matrix=mat)

    make_obj("torii_red", bm_v, m_ver, parent=root, smooth_angle=40.0)
    make_obj("torii_black", bm_b, m_blk, parent=root, smooth_angle=32.0)
    make_obj("torii_gold", bm_g, m_gld, parent=root, smooth_angle=30.0)
    export_glb("landmark_torii_gate.glb")


def build_highway_gantry():
    clear_scene()
    root = bpy.data.objects.new("landmark_highway_gantry", None)
    bpy.context.collection.objects.link(root)

    m_st = make_mat("gantry_steel", (0.50, 0.54, 0.58), metallic=0.72, roughness=0.40)
    m_sg = make_mat("gantry_sign", (0.0, 0.42, 0.24), roughness=0.35, emission=(0.0, 0.35, 0.18), emission_strength=0.45)

    bm_s = bmesh.new()
    span = 16.4
    h = 7.2
    for sx in [-span * 0.5, span * 0.5]:
        add_cyl(bm_s, (sx, 0, h * 0.5), 0.30, h, segs=12)
        add_box(bm_s, (sx, 0, 0.4), (0.95, 0.95, 0.8), bevel=0.06)
    add_box(bm_s, (0, 0, h - 0.3), (span + 0.6, 0.45, 0.45), bevel=0.04)
    add_box(bm_s, (0, 0, h + 0.55), (span + 0.6, 0.45, 0.35), bevel=0.04)
    # Cross truss diagonals
    for ix in range(-7, 8, 2):
        add_box(bm_s, (ix, 0, h + 0.12), (0.14, 0.14, 0.95))

    # Signboard panel facing both directions with proper UV [0..1]
    bm_p = bmesh.new()
    uv_l = bm_p.loops.layers.uv.verify()
    pw, ph, py, pz = 9.6, 3.0, 0.36, h - 0.15
    for side in [-1, 1]:
        yy = side * py
        if side > 0:
            v = [
                bm_p.verts.new((-pw * 0.5, yy, pz - ph * 0.5)),
                bm_p.verts.new((pw * 0.5, yy, pz - ph * 0.5)),
                bm_p.verts.new((pw * 0.5, yy, pz + ph * 0.5)),
                bm_p.verts.new((-pw * 0.5, yy, pz + ph * 0.5)),
            ]
        else:
            v = [
                bm_p.verts.new((pw * 0.5, yy, pz - ph * 0.5)),
                bm_p.verts.new((-pw * 0.5, yy, pz - ph * 0.5)),
                bm_p.verts.new((-pw * 0.5, yy, pz + ph * 0.5)),
                bm_p.verts.new((pw * 0.5, yy, pz + ph * 0.5)),
            ]
        f = bm_p.faces.new(v)
        f.loops[0][uv_l].uv = (0, 0)
        f.loops[1][uv_l].uv = (1, 0)
        f.loops[2][uv_l].uv = (1, 1)
        f.loops[3][uv_l].uv = (0, 1)

    make_obj("gantry_frame", bm_s, m_st, parent=root, smooth_angle=30.0)
    make_obj("gantry_panel", bm_p, m_sg, parent=root, smooth_angle=15.0, auto_uv=False)
    export_glb("landmark_highway_gantry.glb")


# ---------------------------------------------------------------------------
# Street Props & Articulated Crowd Pedestrian
# ---------------------------------------------------------------------------
def build_streetlight():
    clear_scene()
    root = bpy.data.objects.new("prop_streetlight", None)
    bpy.context.collection.objects.link(root)

    m_pole = make_mat("lamp_pole", (0.18, 0.20, 0.24), metallic=0.82, roughness=0.36)
    m_bulb = make_mat("lamp_led", (1.0, 0.90, 0.72), emission=(1.0, 0.88, 0.68), emission_strength=9.0)

    bm_p = bmesh.new()
    bm_l = bmesh.new()
    add_frustum(bm_p, (0, 0, 0.45), 0.22, 0.16, 0.9, segs=10)
    add_frustum(bm_p, (0, 0, 4.3), 0.12, 0.08, 7.6, segs=10)
    # Curved arm reaching over street (+Y)
    add_box(bm_p, (0, 0.9, 8.2), (0.12, 2.0, 0.14), bevel=0.03)
    add_box(bm_p, (0, 2.0, 8.35), (0.34, 0.92, 0.18), bevel=0.04)
    add_box(bm_l, (0, 2.0, 8.24), (0.24, 0.74, 0.06))
    make_obj("lamp_body", bm_p, m_pole, parent=root, smooth_angle=40.0)
    make_obj("lamp_glow", bm_l, m_bulb, parent=root)
    export_glb("prop_streetlight.glb")


def build_traffic_light():
    clear_scene()
    root = bpy.data.objects.new("prop_traffic_light", None)
    bpy.context.collection.objects.link(root)

    m_p = make_mat("signal_pole", (0.36, 0.39, 0.42), metallic=0.78, roughness=0.38)
    m_box = make_mat("signal_housing", (0.14, 0.15, 0.17), metallic=0.4, roughness=0.5)
    m_r = make_mat("signal_red", (1.0, 0.12, 0.10), emission=(1.0, 0.12, 0.10), emission_strength=6.0)
    m_y = make_mat("signal_amber", (1.0, 0.72, 0.10), emission=(1.0, 0.72, 0.10), emission_strength=2.0)
    m_g = make_mat("signal_green", (0.10, 0.95, 0.56), emission=(0.10, 0.95, 0.56), emission_strength=6.0)

    bm_p = bmesh.new()
    add_frustum(bm_p, (0, 0, 3.0), 0.13, 0.10, 6.0, segs=10)
    add_box(bm_p, (2.2, 0, 5.65), (4.6, 0.14, 0.14), bevel=0.02)
    bm_b = bmesh.new()
    add_box(bm_b, (3.6, -0.18, 5.55), (1.35, 0.32, 0.46), bevel=0.05)
    bm_r, bm_y, bm_g = bmesh.new(), bmesh.new(), bmesh.new()
    add_cyl(bm_r, (4.0, -0.35, 5.55), 0.13, 0.06, segs=12, rot_euler=(math.pi * 0.5, 0, 0))
    add_cyl(bm_y, (3.6, -0.35, 5.55), 0.13, 0.06, segs=12, rot_euler=(math.pi * 0.5, 0, 0))
    add_cyl(bm_g, (3.2, -0.35, 5.55), 0.13, 0.06, segs=12, rot_euler=(math.pi * 0.5, 0, 0))

    make_obj("signal_pole", bm_p, m_p, parent=root)
    make_obj("signal_box", bm_b, m_box, parent=root)
    make_obj("lens_red", bm_r, m_r, parent=root)
    make_obj("lens_amber", bm_y, m_y, parent=root)
    make_obj("lens_green", bm_g, m_g, parent=root)
    export_glb("prop_traffic_light.glb")


def build_vending_machine():
    clear_scene()
    root = bpy.data.objects.new("prop_vending_machine", None)
    bpy.context.collection.objects.link(root)

    m_body = make_mat("vm_body", (0.86, 0.88, 0.90), metallic=0.25, roughness=0.32)
    m_front = make_mat("vm_front", (0.95, 0.97, 1.0), emission=(0.85, 0.92, 1.0), emission_strength=1.5)
    bm_b = bmesh.new()
    add_box(bm_b, (0, 0, 0.96), (1.06, 0.72, 1.92), bevel=0.04)
    bm_f = bmesh.new()
    uv_l = bm_f.loops.layers.uv.verify()
    v = [
        bm_f.verts.new((-0.50, 0.365, 0.08)),
        bm_f.verts.new((0.50, 0.365, 0.08)),
        bm_f.verts.new((0.50, 0.365, 1.84)),
        bm_f.verts.new((-0.50, 0.365, 1.84)),
    ]
    f = bm_f.faces.new(v)
    f.loops[0][uv_l].uv = (0, 0)
    f.loops[1][uv_l].uv = (1, 0)
    f.loops[2][uv_l].uv = (1, 1)
    f.loops[3][uv_l].uv = (0, 1)
    make_obj("vm_body", bm_b, m_body, parent=root, smooth_angle=25.0)
    make_obj("vm_front", bm_f, m_front, parent=root, smooth_angle=15.0, auto_uv=False)
    export_glb("prop_vending_machine.glb")


def build_tree(filename, is_sakura):
    """Organic branching trunk + layered airy foliage/blossom clusters."""
    clear_scene()
    root = bpy.data.objects.new("prop_tree", None)
    bpy.context.collection.objects.link(root)

    m_bark = make_mat("tree_bark", (0.24, 0.18, 0.14), roughness=0.92)
    col = (0.98, 0.74, 0.82) if is_sakura else (0.72, 0.78, 0.22)
    m_leaf = make_mat("tree_canopy", col, roughness=0.72)

    bm_t = bmesh.new()
    add_frustum(bm_t, (0, 0, 1.8), 0.30, 0.18, 3.6, segs=8)
    branches = [
        ((0, 0, 2.8), (1.3, 0.6, 4.6)),
        ((0, 0, 2.9), (-1.2, 0.8, 4.7)),
        ((0, 0, 2.7), (0.3, -1.3, 4.5)),
        ((0, 0, 3.3), (-0.5, -0.4, 5.2)),
    ]
    for (p0, p1) in branches:
        v = Vector(p1) - Vector(p0)
        mid = (Vector(p0) + Vector(p1)) * 0.5
        rot = v.normalized().to_track_quat("Z", "X").to_matrix().to_4x4()
        bmesh.ops.create_cone(bm_t, cap_ends=True, segments=6, radius1=0.13, radius2=0.06,
                              depth=v.length, matrix=Matrix.Translation(mid) @ rot)

    bm_l = bmesh.new()
    clusters = [
        ((1.4, 0.6, 4.9), (1.9, 1.7, 1.25)),
        ((-1.3, 0.8, 5.0), (1.8, 1.6, 1.20)),
        ((0.3, -1.4, 4.8), (1.9, 1.8, 1.25)),
        ((-0.4, -0.3, 5.9), (2.2, 2.1, 1.45)),
        ((0.8, -0.6, 5.4), (1.5, 1.4, 1.05)),
        ((-0.9, 0.1, 5.2), (1.4, 1.4, 0.95)),
    ] if is_sakura else [
        ((0, 0, 5.2), (2.1, 2.1, 2.6)),
        ((0.8, 0.5, 6.2), (1.4, 1.4, 1.8)),
        ((-0.7, -0.4, 6.0), (1.4, 1.3, 1.8)),
        ((0.1, 0.0, 7.6), (1.2, 1.2, 1.7)),
    ]
    for (c, sc) in clusters:
        mat = Matrix.Translation(Vector(c)) @ Matrix.Diagonal((*sc, 1.0))
        bmesh.ops.create_icosphere(bm_l, subdivisions=2, radius=1.0, matrix=mat)
    # Organic slight displacement so silhouettes read feathery, never like smooth balls
    for i, v in enumerate(bm_l.verts):
        jitter = 0.88 + 0.22 * math.sin(i * 12.7 + v.co.x * 2.1) * math.cos(v.co.y * 2.5)
        v.co.x += (v.co.x) * (jitter - 1.0) * 0.25
        v.co.z += (jitter - 1.0) * 0.35

    make_obj("tree_trunk", bm_t, m_bark, parent=root, smooth_angle=45.0)
    make_obj("tree_leaves", bm_l, m_leaf, parent=root, smooth_angle=60.0)
    export_glb(filename)


def build_pedestrian():
    """Articulated stylized-realistic pedestrian with separate leg/arm pivots for walk cycles."""
    clear_scene()
    root = bpy.data.objects.new("prop_pedestrian", None)
    bpy.context.collection.objects.link(root)

    m_skin = make_mat("ped_skin", (0.86, 0.72, 0.62), roughness=0.72)
    m_hair = make_mat("ped_hair", (0.08, 0.07, 0.07), roughness=0.65)
    m_top = make_mat("ped_jacket", (0.22, 0.28, 0.42), roughness=0.78)
    m_bot = make_mat("ped_pants", (0.12, 0.14, 0.18), roughness=0.82)

    bm_torso = bmesh.new()
    add_box(bm_torso, (0, 0, 1.18), (0.38, 0.22, 0.56), bevel=0.07)
    make_obj("torso", bm_torso, m_top, parent=root, smooth_angle=45.0)

    bm_hd = bmesh.new()
    bmesh.ops.create_uvsphere(bm_hd, u_segments=12, v_segments=10, radius=0.115,
                              matrix=Matrix.Translation((0, 0, 1.59)))
    make_obj("head", bm_hd, m_skin, parent=root, smooth_angle=60.0)

    bm_hr = bmesh.new()
    bmesh.ops.create_uvsphere(bm_hr, u_segments=12, v_segments=8, radius=0.122,
                              matrix=Matrix.Translation((0, -0.015, 1.63)) @ Matrix.Diagonal((1.0, 1.0, 0.85, 1.0)))
    make_obj("hair", bm_hr, m_hair, parent=root, smooth_angle=60.0)

    # Limbs with pivot at hip/shoulder
    for side, sx in [("l", -0.10), ("r", 0.10)]:
        leg_p = bpy.data.objects.new(f"leg_{side}", None)
        leg_p.location = Vector((sx, 0, 0.90))
        bpy.context.collection.objects.link(leg_p)
        leg_p.parent = root
        bm_lg = bmesh.new()
        add_box(bm_lg, (0, 0, -0.45), (0.13, 0.15, 0.88), bevel=0.04)
        make_obj(f"leg_mesh_{side}", bm_lg, m_bot, parent=leg_p, smooth_angle=45.0)

        arm_p = bpy.data.objects.new(f"arm_{side}", None)
        arm_p.location = Vector((sx * 2.4, 0, 1.40))
        bpy.context.collection.objects.link(arm_p)
        arm_p.parent = root
        bm_ar = bmesh.new()
        add_box(bm_ar, (0, 0, -0.28), (0.10, 0.11, 0.56), bevel=0.03)
        make_obj(f"arm_mesh_{side}", bm_ar, m_top, parent=arm_p, smooth_angle=45.0)

    export_glb("prop_pedestrian.glb")


def main():
    print(f"=== SHUTO // HORIZON Blender {bpy.app.version_string} Asset Pipeline ===")
    build_hero_car("car_kitsune_gtr.glb", gtr_spec())
    build_hero_car("car_akatsuki_rx.glb", rx_spec())
    build_hero_car("car_hayabusa_v10.glb", hyper_spec())

    for st in ["sedan", "taxi", "kei", "hatch", "truck"]:
        build_traffic_vehicle(f"traffic_{st}.glb", st)

    build_skyscraper_glass()
    build_skyscraper_setback()
    build_midrise_commercial()
    build_corner_flagship()
    build_tokyo_tower()
    build_torii_gate()
    build_highway_gantry()

    build_streetlight()
    build_traffic_light()
    build_vending_machine()
    build_tree("prop_tree_sakura.glb", True)
    build_tree("prop_tree_ginkgo.glb", False)
    build_pedestrian()

    print(f"=== Complete! Exported {len(os.listdir(OUT_DIR))} GLB assets to {OUT_DIR} ===")


if __name__ == "__main__":
    main()
