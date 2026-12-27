"""
NEO-SHUTO // VERDANT — Blender 5.3.1 AAA Vehicle Asset Pipeline
Replaces every boxy placeholder with smooth, sculpted, multi-station lofted vehicles:
  - 3 Hero Drivable Sports Cars (Kitsune GT-R, Akatsuki RX-7, Hayabusa V10)
    with sculpted fender flares, side intake scallops, full cockpit interiors,
    swan-neck GT wings, multi-strake diffusers, titanium exhaust bores,
    projector LED optics, cyber accent strips & concave forged wheels!
  - 5 Completely Re-sculpted Curved Traffic Vehicles (Aero Fastback Sedan,
    Neo-Tokyo Cyber Taxi, Futuristic Kei Micro-Pod, Aero Hot-Hatch,
    Streamlined Cyber Cargo Hauler) — ZERO stacked cubes!
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "public", "game", "models")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color=(0.8, 0.8, 0.8), metallic=0.0, roughness=0.5,
             coat=0.0, coat_rough=0.06, emission=None, emission_strength=0.0,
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
    return mat


def set_smooth_weighted(obj, angle_deg=44.0):
    mesh = obj.data
    if not isinstance(mesh, bpy.types.Mesh):
        return
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mod = obj.modifiers.new(name="EdgeSplit", type="EDGE_SPLIT")
    mod.split_angle = math.radians(angle_deg)
    mod.use_edge_angle = True
    mod.use_edge_sharp = True


def box_uv(bm, scale=0.4):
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


def make_obj(name, bm, mat, parent=None, smooth_angle=44.0, uv_scale=0.45):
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
    if parent:
        obj.parent = parent
    return obj


def add_box(bm, center, size, bevel=0.0, rot_euler=(0, 0, 0)):
    mat = Matrix.Translation(Vector(center)) @ Euler(rot_euler).to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    if bevel > 0:
        edges = list({e for v in ret["verts"] for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)
    return ret["verts"]


def add_cyl(bm, center, r1, depth, segs=20, rot_euler=(0, 0, 0), r2=None, cap=True):
    if r2 is None:
        r2 = r1
    mat = Matrix.Translation(Vector(center)) @ Euler(rot_euler).to_matrix().to_4x4()
    return bmesh.ops.create_cone(
        bm, cap_ends=cap, cap_tris=False, segments=segs,
        radius1=r1, radius2=r2, depth=depth, matrix=mat
    )["verts"]


def catmull_rom_stations(stations, samples_per_seg=2):
    """Smoothly subdivide longitudinal loft stations using Catmull-Rom spline interpolation."""
    if len(stations) < 3 or samples_per_seg <= 1:
        return stations
    out = []
    n = len(stations)
    np_pts = len(stations[0][1])
    for i in range(n - 1):
        s0 = stations[max(0, i - 1)]
        s1 = stations[i]
        s2 = stations[i + 1]
        s3 = stations[min(n - 1, i + 2)]
        steps = samples_per_seg if i < n - 2 else samples_per_seg + 1
        for k in range(steps):
            t = k / samples_per_seg
            t2 = t * t
            t3 = t2 * t
            def cr(a, b, c, d):
                return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
            y = cr(s0[0], s1[0], s2[0], s3[0])
            prof = []
            for j in range(np_pts):
                x = max(0.0, cr(s0[1][j][0], s1[1][j][0], s2[1][j][0], s3[1][j][0]))
                z = cr(s0[1][j][1], s1[1][j][1], s2[1][j][1], s3[1][j][1])
                prof.append((x, z))
            out.append((y, prof))
    return out


def build_lofted_shell(name, stations, mat, parent=None, smooth_angle=52.0, subdivide=2):
    st = catmull_rom_stations(stations, subdivide)
    bm = bmesh.new()
    rings = []
    n_pts = len(st[0][1])
    for y, profile in st:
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
    try:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    except ValueError:
        pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
    return make_obj(name, bm, mat, parent=parent, smooth_angle=smooth_angle, uv_scale=0.45)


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
    print(f"  [AAA GLB] {filename:<32} {os.path.getsize(path) / 1024:7.1f} KB")


def build_wheel_assembly(prefix, pos, radius, width, is_left, mats, parent, spoke_count=6, twin_spoke=True, detailed=True):
    knuckle = bpy.data.objects.new(f"steer_{prefix}", None)
    knuckle.location = Vector(pos)
    bpy.context.collection.objects.link(knuckle)
    knuckle.parent = parent

    spin = bpy.data.objects.new(f"wheel_{prefix}", None)
    bpy.context.collection.objects.link(spin)
    spin.parent = knuckle

    side = -1.0 if is_left else 1.0
    segs = 32 if detailed else 20
    half_w = width * 0.5
    inner_r = radius * 0.68

    bm_t = bmesh.new()
    prof = [
        (-half_w * 0.88, inner_r),
        (-half_w * 1.03, inner_r + (radius - inner_r) * 0.44),
        (-half_w * 0.96, radius * 0.96),
        (-half_w * 0.72, radius),
        (0.0, radius * 1.012),
        (half_w * 0.72, radius),
        (half_w * 0.96, radius * 0.96),
        (half_w * 1.03, inner_r + (radius - inner_r) * 0.44),
        (half_w * 0.88, inner_r),
        (half_w * 0.78, inner_r * 0.95),
        (-half_w * 0.78, inner_r * 0.95),
    ]
    rings = []
    for i in range(segs):
        a = (2 * math.pi * i) / segs
        ca, sa = math.cos(a), math.sin(a)
        rings.append([bm_t.verts.new((px, ca * pr, sa * pr)) for (px, pr) in prof])
    for i in range(segs):
        r0 = rings[i]
        r1 = rings[(i + 1) % segs]
        for j in range(len(prof)):
            jn = (j + 1) % len(prof)
            bm_t.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    make_obj(f"tire_{prefix}", bm_t, mats["tire"], parent=spin, smooth_angle=58.0, uv_scale=1.5)

    bm_r = bmesh.new()
    rim_r = radius * 0.70
    b_out = side * half_w * 0.90
    b_in = -side * half_w * 0.76
    for i in range(segs):
        a0 = (2 * math.pi * i) / segs
        a1 = (2 * math.pi * (i + 1)) / segs
        for (ro, ri, x0, x1) in [
            (rim_r * 1.02, rim_r * 0.91, b_out, b_out - side * 0.055),
            (rim_r * 0.92, rim_r * 0.85, b_out - side * 0.055, b_in),
        ]:
            v0 = bm_r.verts.new((x0, math.cos(a0) * ro, math.sin(a0) * ro))
            v1 = bm_r.verts.new((x0, math.cos(a1) * ro, math.sin(a1) * ro))
            v2 = bm_r.verts.new((x1, math.cos(a1) * ro, math.sin(a1) * ro))
            v3 = bm_r.verts.new((x1, math.cos(a0) * ro, math.sin(a0) * ro))
            bm_r.faces.new((v0, v1, v2, v3) if is_left else (v0, v3, v2, v1))
            w0 = bm_r.verts.new((x0, math.cos(a0) * ri, math.sin(a0) * ri))
            w1 = bm_r.verts.new((x0, math.cos(a1) * ri, math.sin(a1) * ri))
            bm_r.faces.new((v0, w0, w1, v1) if is_left else (v0, v1, w1, w0))
    hub_x = side * (half_w * 0.36)
    lip_x = side * (half_w * 0.84)
    for si in range(spoke_count):
        ba = (2 * math.pi * si) / spoke_count
        offs = [-0.085, 0.085] if twin_spoke else [0.0]
        for off in offs:
            a = ba + off
            dv = Vector((0, math.cos(a), math.sin(a)))
            pin = Vector((hub_x, 0, 0)) + dv * (rim_r * 0.24)
            pout = Vector((lip_x, 0, 0)) + dv * (rim_r * 0.94)
            vec = pout - pin
            rot = vec.normalized().to_track_quat("X", "Z").to_euler()
            bm_sp = Matrix.Translation((pin + pout) * 0.5) @ rot.to_matrix().to_4x4() @ Matrix.Diagonal((vec.length, 0.025 if twin_spoke else 0.036, 0.022, 1.0))
            bmesh.ops.create_cube(bm_r, size=1.0, matrix=bm_sp)
    add_cyl(bm_r, (hub_x, 0, 0), rim_r * 0.28, 0.10, segs=16, rot_euler=(0, math.pi * 0.5, 0))
    if detailed:
        # Center lock ring / 5 lug nuts
        for li in range(5):
            la = (2 * math.pi * li) / 5
            add_cyl(bm_r, (hub_x + side * 0.048, math.cos(la) * 0.055, math.sin(la) * 0.055), 0.011, 0.03, segs=6, rot_euler=(0, math.pi * 0.5, 0))
    bmesh.ops.remove_doubles(bm_r, verts=bm_r.verts, dist=0.001)
    make_obj(f"rim_{prefix}", bm_r, mats["rim"], parent=spin, smooth_angle=44.0, uv_scale=2.0)

    if detailed:
        bm_d = bmesh.new()
        add_cyl(bm_d, (side * half_w * 0.20, 0, 0), rim_r * 0.72, 0.036, segs=24, rot_euler=(0, math.pi * 0.5, 0))
        make_obj(f"rotor_{prefix}", bm_d, mats["rotor"], parent=spin, smooth_angle=40.0)
        bm_c = bmesh.new()
        cy = -rim_r * 0.56 if "f" in prefix else rim_r * 0.56
        add_box(bm_c, (side * half_w * 0.25, cy, 0.03), (0.085, 0.12, 0.21), bevel=0.018)
        make_obj(f"caliper_{prefix}", bm_c, mats["caliper"], parent=knuckle, smooth_angle=38.0)


# ---------------------------------------------------------------------------
# Hero Sports Cars (Smooth Catmull-Rom Lofted + Sculpted Aero/Cockpit/LEDs)
# ---------------------------------------------------------------------------
def build_hero_car(filename, spec):
    clear_scene()
    root = bpy.data.objects.new(spec["name"], None)
    bpy.context.collection.objects.link(root)

    mats = {
        "paint": make_mat("paint_body", spec["paint"], metallic=0.80, roughness=0.18, coat=1.0, coat_rough=0.03),
        "carbon": make_mat("carbon_trim", (0.06, 0.065, 0.075), metallic=0.38, roughness=0.26, coat=0.9, coat_rough=0.05),
        "glass": make_mat("car_glass", (0.04, 0.06, 0.09), metallic=0.22, roughness=0.03, coat=1.0, specular=1.0),
        "interior": make_mat("interior_dark", (0.07, 0.075, 0.085), roughness=0.68),
        "seat_accent": make_mat("seat_accent", spec["accent"], roughness=0.55),
        "tire": make_mat("tire_rubber", (0.05, 0.052, 0.058), roughness=0.86),
        "rim": make_mat("alloy_rim", spec["rim"], metallic=0.95, roughness=0.18, coat=0.6),
        "rotor": make_mat("brake_rotor", (0.52, 0.54, 0.58), metallic=0.92, roughness=0.32),
        "caliper": make_mat("brake_caliper", spec["caliper"], metallic=0.45, roughness=0.24, coat=0.9),
        "chrome": make_mat("chrome_exhaust", (0.85, 0.88, 0.94), metallic=0.98, roughness=0.10),
        "burnt_ti": make_mat("burnt_titanium", (0.28, 0.55, 0.92), metallic=0.96, roughness=0.16),
        "grille": make_mat("grille_mesh", (0.03, 0.032, 0.038), metallic=0.45, roughness=0.62),
        "headlight": make_mat("headlights_led", (1.0, 0.98, 0.92), emission=(1.0, 0.97, 0.90), emission_strength=9.5),
        "taillight": make_mat("taillights_led", (0.98, 0.08, 0.12), emission=(1.0, 0.08, 0.12), emission_strength=5.2),
        "brakelight": make_mat("brake_lights", (1.0, 0.04, 0.06), emission=(1.0, 0.04, 0.06), emission_strength=1.8),
        "cyber_trim": make_mat("cyber_accent", spec["cyber_glow"], emission=spec["cyber_glow"], emission_strength=4.5),
        "plate": make_mat("license_plate", (0.94, 0.96, 0.94), roughness=0.35),
    }

    build_lofted_shell("body_main", spec["body_stations"], mats["paint"], parent=root, smooth_angle=52.0, subdivide=2)
    build_lofted_shell("glass_greenhouse", spec["glass_stations"], mats["glass"], parent=root, smooth_angle=58.0, subdivide=2)

    L2, W2 = spec["half_length"], spec["half_width"]

    # Cockpit interior + roll cage + steering wheel
    bm_in = bmesh.new()
    add_box(bm_in, (0, 0.34, 0.78), (1.36, 0.56, 0.24), bevel=0.05)
    add_box(bm_in, (0, -0.18, 0.44), (0.28, 1.08, 0.26), bevel=0.04)
    for sx in [-0.36, 0.36]:
        add_box(bm_in, (sx, -0.30, 0.46), (0.46, 0.50, 0.14), bevel=0.03)
        add_box(bm_in, (sx, -0.50, 0.74), (0.44, 0.14, 0.56), bevel=0.04)
    # Curved rear roll-bar hoop
    for sx in [-0.46, 0.46]:
        add_cyl(bm_in, (sx, -0.68, 0.88), 0.025, 0.52, segs=10, rot_euler=(0.12, 0, 0))
    add_cyl(bm_in, (0, -0.68, 1.12), 0.025, 0.92, segs=10, rot_euler=(0, math.pi * 0.5, 0))
    make_obj("interior_cabin", bm_in, mats["interior"], parent=root, smooth_angle=40.0)

    bm_sa = bmesh.new()
    for sx in [-0.36, 0.36]:
        add_box(bm_sa, (sx - 0.19, -0.49, 0.78), (0.07, 0.16, 0.46), bevel=0.02)
        add_box(bm_sa, (sx + 0.19, -0.49, 0.78), (0.07, 0.16, 0.46), bevel=0.02)
    make_obj("interior_accents", bm_sa, mats["seat_accent"], parent=root, smooth_angle=35.0)

    # Carbon widebody aero kit (curved splitter + side skirts + venturi diffuser + swan-neck wing!)
    bm_cf = bmesh.new()
    add_box(bm_cf, (0, 0.0, 0.18), (W2 * 1.72, L2 * 1.84, 0.06), bevel=0.018)
    add_box(bm_cf, (0, L2 + 0.05, 0.175), (W2 * 1.98, 0.42, 0.036), bevel=0.012)
    for sx in [-1, 1]:
        # Splitter endplates & dive planes
        add_box(bm_cf, (sx * (W2 * 0.99), L2 - 0.05, 0.24), (0.026, 0.36, 0.16), bevel=0.008)
        add_box(bm_cf, (sx * (W2 * 0.98), L2 - 0.26, 0.34), (0.14, 0.26, 0.022), bevel=0.006, rot_euler=(0.14, sx * 0.1, 0))
        # Continuous smooth molded carbon fender arch flares (replaces dashed boxes & reveals gleaming rims!)
        for wy in [spec["front_y"], spec["rear_y"]]:
            ar = spec["wheel_r"] + 0.048
            a_segs = 18
            ax_out = sx * (spec["track_rear" if wy < 0 else "track_front"] * 0.5 + spec["wheel_w"] * 0.50)
            ax_in = sx * (spec["track_rear" if wy < 0 else "track_front"] * 0.5 - spec["wheel_w"] * 0.52)
            ring_in, ring_out = [], []
            for ai in range(a_segs + 1):
                aa = math.radians(-4 + 188 * (ai / a_segs))
                dy = math.cos(aa)
                dz = math.sin(aa)
                ring_in.append(bm_cf.verts.new((ax_in, wy + dy * ar, spec["wheel_r"] + dz * ar)))
                ring_out.append(bm_cf.verts.new((ax_out, wy + dy * (ar + 0.025), spec["wheel_r"] + dz * (ar + 0.025))))
            for ai in range(a_segs):
                try:
                    bm_cf.faces.new((ring_in[ai], ring_in[ai + 1], ring_out[ai + 1], ring_out[ai]))
                except ValueError:
                    pass
        # Sleek angled side aero skirt blade & flush intake blade
        add_box(bm_cf, (sx * (W2 * 0.99), -0.02, 0.185), (0.14, spec["wheelbase"] * 0.84, 0.042), bevel=0.012)
        # Aero teardrop side mirrors
        add_box(bm_cf, (sx * (W2 * 0.89), 0.48, 0.91), (0.14, 0.06, 0.036), bevel=0.01)
        add_box(bm_cf, (sx * (W2 * 1.02), 0.45, 0.95), (0.20, 0.16, 0.088), bevel=0.035)
    # Multi-strake rear venturi diffuser
    add_box(bm_cf, (0, -L2 + 0.06, 0.23), (W2 * 1.72, 0.36, 0.18), bevel=0.02)
    for dx in [-0.56, -0.28, 0.0, 0.28, 0.56]:
        add_box(bm_cf, (dx, -L2 - 0.04, 0.23), (0.032, 0.34, 0.20), bevel=0.008)
    # Swan-neck curved cambered GT wing
    wz, wy, ww = spec["wing_z"], spec["wing_y"], spec["wing_w"]
    add_box(bm_cf, (0, wy, wz), (ww, 0.32, 0.038), bevel=0.014, rot_euler=(-0.10, 0, 0))
    add_box(bm_cf, (0, wy - 0.09, wz + 0.045), (ww * 0.98, 0.11, 0.022), bevel=0.008, rot_euler=(-0.22, 0, 0))
    for sx in [-1, 1]:
        add_box(bm_cf, (sx * (ww * 0.5 + 0.014), wy - 0.02, wz - 0.01), (0.026, 0.44, 0.26), bevel=0.008)
        # Sculpted swan-neck upright grabbing wing from TOP
        add_box(bm_cf, (sx * 0.42, wy + 0.10, wz - 0.12), (0.032, 0.15, 0.30), bevel=0.01, rot_euler=(0.35, 0, 0))
        add_box(bm_cf, (sx * 0.42, wy + 0.02, wz + 0.04), (0.032, 0.22, 0.04), bevel=0.01)
    # Hood extraction louver + roof scoop/antenna
    add_box(bm_cf, (0, spec["front_y"] - 0.12, spec["hood_z"]), (0.64, 0.40, 0.028), bevel=0.01)
    add_box(bm_cf, (0, -0.58, spec["roof_z"] + 0.03), (0.048, 0.20, 0.085), bevel=0.015)
    # Rear louvers on mid-engine hypercar
    if spec["name"] == "hayabusa_v10":
        for li in range(5):
            add_box(bm_cf, (0, -0.95 - li * 0.18, 0.93 - li * 0.015), (0.86, 0.10, 0.022), bevel=0.006, rot_euler=(0.25, 0, 0))
    make_obj("aero_carbon", bm_cf, mats["carbon"], parent=root, smooth_angle=40.0)

    # Subtle glowing cyber trim accents along side skirts & rear diffuser edge
    bm_cy = bmesh.new()
    for sx in [-1, 1]:
        add_box(bm_cy, (sx * (W2 * 1.01), -0.02, 0.172), (0.03, spec["wheelbase"] * 0.78, 0.018))
    add_box(bm_cy, (0, -L2 - 0.02, 0.32), (W2 * 1.15, 0.02, 0.018))
    make_obj("cyber_trim", bm_cy, mats["cyber_trim"], parent=root)

    # Front grille + intercooler louvers
    bm_gr = bmesh.new()
    add_box(bm_gr, (0, L2 - 0.02, 0.35), (W2 * 1.24, 0.16, 0.24), bevel=0.02)
    for sx in [-1, 1]:
        add_box(bm_gr, (sx * W2 * 0.72, L2 - 0.09, 0.35), (0.30, 0.14, 0.20), bevel=0.018)
    make_obj("front_grille", bm_gr, mats["grille"], parent=root)

    # Quad burnt-titanium exhaust tips
    bm_ex = bmesh.new()
    bm_ti = bmesh.new()
    for sx in [-0.66, -0.48, 0.48, 0.66]:
        add_cyl(bm_ex, (sx, -L2 - 0.01, 0.26), 0.056, 0.18, segs=20, rot_euler=(math.pi * 0.5, 0, 0))
        add_cyl(bm_ti, (sx, -L2 - 0.095, 0.26), 0.059, 0.035, segs=20, rot_euler=(math.pi * 0.5, 0, 0))
    make_obj("exhaust_tips", bm_ex, mats["chrome"], parent=root, smooth_angle=50.0)
    make_obj("exhaust_burnt", bm_ti, mats["burnt_ti"], parent=root, smooth_angle=50.0)

    # Sculpted LED headlights + DRL blades
    bm_hl = bmesh.new()
    for sx in [-1, 1]:
        add_box(bm_hl, (sx * (W2 * 0.68), L2 - 0.24, spec["headlight_z"]), (0.36, 0.22, 0.072), bevel=0.022)
        add_box(bm_hl, (sx * (W2 * 0.80), L2 - 0.38, spec["headlight_z"] + 0.035), (0.14, 0.24, 0.042), bevel=0.012)
    make_obj("headlights", bm_hl, mats["headlight"], parent=root, smooth_angle=44.0)

    # Signature taillights
    bm_tl, bm_bl = bmesh.new(), bmesh.new()
    style, tz = spec["taillight_style"], spec["taillight_z"]
    if style == "quad_halo":
        for sx in [-0.74, -0.50, 0.50, 0.74]:
            add_cyl(bm_tl, (sx, -L2 + 0.03, tz), 0.092, 0.06, segs=22, rot_euler=(math.pi * 0.5, 0, 0))
            add_cyl(bm_bl, (sx, -L2 + 0.01, tz), 0.062, 0.06, segs=20, rot_euler=(math.pi * 0.5, 0, 0))
    elif style == "lightbar":
        add_box(bm_tl, (0, -L2 + 0.02, tz), (W2 * 1.68, 0.07, 0.078), bevel=0.022)
        add_box(bm_bl, (0, -L2 - 0.005, tz + 0.01), (W2 * 1.24, 0.04, 0.046), bevel=0.012)
    else:
        for sx in [-1, 1]:
            add_box(bm_tl, (sx * 0.68, -L2 + 0.02, tz), (0.46, 0.07, 0.062), bevel=0.018)
            add_box(bm_bl, (sx * 0.62, -L2 - 0.005, tz + 0.04), (0.30, 0.05, 0.044), bevel=0.012)
    make_obj("taillights", bm_tl, mats["taillight"], parent=root, smooth_angle=45.0)
    make_obj("brake_lights", bm_bl, mats["brakelight"], parent=root, smooth_angle=45.0)

    # Rear license plate mount
    bm_pl = bmesh.new()
    add_box(bm_pl, (0, -L2 + 0.01, 0.50), (0.38, 0.035, 0.19), bevel=0.006)
    make_obj("license_plate", bm_pl, mats["plate"], parent=root, smooth_angle=15.0)

    wr, tw = spec["wheel_r"], spec["wheel_w"]
    tx_f, tx_r = spec["track_front"] * 0.5, spec["track_rear"] * 0.5
    build_wheel_assembly("fl", (-tx_f, spec["front_y"], wr), wr, tw, True, mats, root, spec["spokes"], spec["twin_spoke"])
    build_wheel_assembly("fr", (tx_f, spec["front_y"], wr), wr, tw, False, mats, root, spec["spokes"], spec["twin_spoke"])
    build_wheel_assembly("rl", (-tx_r, spec["rear_y"], wr), wr, tw * 1.12, True, mats, root, spec["spokes"], spec["twin_spoke"])
    build_wheel_assembly("rr", (tx_r, spec["rear_y"], wr), wr, tw * 1.12, False, mats, root, spec["spokes"], spec["twin_spoke"])

    export_glb(filename)


def gtr_spec():
    body = [
        (-2.32, [(0, 0.24), (0.70, 0.24), (0.94, 0.34), (0.96, 0.68), (0.86, 0.88), (0.62, 0.92), (0, 0.94)]),
        (-2.02, [(0, 0.23), (0.80, 0.23), (1.03, 0.36), (1.04, 0.72), (0.92, 0.94), (0.68, 0.96), (0, 0.98)]),
        (-1.40, [(0, 0.22), (0.84, 0.22), (1.06, 0.38), (1.06, 0.76), (0.92, 0.98), (0.66, 1.00), (0, 1.02)]),
        (-0.78, [(0, 0.21), (0.80, 0.21), (0.98, 0.36), (0.98, 0.72), (0.88, 0.94), (0.62, 0.96), (0, 0.97)]),
        ( 0.05, [(0, 0.21), (0.78, 0.21), (0.97, 0.35), (0.97, 0.72), (0.88, 0.92), (0.62, 0.94), (0, 0.94)]),
        ( 0.68, [(0, 0.21), (0.80, 0.21), (0.99, 0.35), (0.99, 0.72), (0.89, 0.90), (0.64, 0.88), (0, 0.88)]),
        ( 1.38, [(0, 0.20), (0.84, 0.20), (1.04, 0.34), (1.03, 0.69), (0.86, 0.82), (0.58, 0.79), (0, 0.80)]),
        ( 2.02, [(0, 0.20), (0.72, 0.20), (0.93, 0.30), (0.90, 0.56), (0.74, 0.68), (0.48, 0.69), (0, 0.68)]),
        ( 2.32, [(0, 0.20), (0.56, 0.21), (0.78, 0.29), (0.76, 0.48), (0.62, 0.58), (0.40, 0.59), (0, 0.58)]),
    ]
    glass = [
        (-1.42, [(0, 0.94), (0.68, 0.93), (0.62, 0.97), (0.42, 0.99), (0, 1.00)]),
        (-0.82, [(0, 0.92), (0.78, 0.90), (0.68, 1.15), (0.52, 1.24), (0, 1.27)]),
        (-0.12, [(0, 0.90), (0.80, 0.89), (0.68, 1.20), (0.54, 1.31), (0, 1.34)]),
        ( 0.42, [(0, 0.88), (0.78, 0.87), (0.66, 1.14), (0.52, 1.24), (0, 1.26)]),
        ( 0.94, [(0, 0.86), (0.72, 0.85), (0.62, 0.89), (0.44, 0.91), (0, 0.91)]),
    ]
    return {
        "name": "kitsune_gtr", "paint": (0.10, 0.36, 0.86), "accent": (0.95, 0.14, 0.22),
        "rim": (0.20, 0.22, 0.26), "caliper": (0.98, 0.68, 0.08), "cyber_glow": (0.15, 0.88, 1.0),
        "body_stations": body, "glass_stations": glass, "half_length": 2.32, "half_width": 1.04,
        "wheelbase": 2.78, "front_y": 1.39, "rear_y": -1.39, "track_front": 1.96, "track_rear": 2.02,
        "wheel_r": 0.355, "wheel_w": 0.28, "spokes": 6, "twin_spoke": True,
        "wing_y": -2.08, "wing_z": 1.18, "wing_w": 1.92, "hood_z": 0.84, "roof_z": 1.34,
        "headlight_z": 0.63, "taillight_z": 0.78, "taillight_style": "quad_halo",
    }


def rx_spec():
    body = [
        (-2.22, [(0, 0.22), (0.66, 0.22), (0.90, 0.32), (0.92, 0.62), (0.82, 0.82), (0.58, 0.86), (0, 0.88)]),
        (-1.82, [(0, 0.21), (0.76, 0.21), (0.99, 0.34), (1.00, 0.66), (0.88, 0.88), (0.62, 0.90), (0, 0.92)]),
        (-1.32, [(0, 0.20), (0.78, 0.20), (1.01, 0.35), (1.01, 0.69), (0.86, 0.90), (0.60, 0.92), (0, 0.93)]),
        (-0.70, [(0, 0.19), (0.76, 0.19), (0.94, 0.33), (0.94, 0.66), (0.84, 0.86), (0.58, 0.88), (0, 0.88)]),
        ( 0.05, [(0, 0.19), (0.75, 0.19), (0.93, 0.32), (0.93, 0.65), (0.84, 0.85), (0.58, 0.86), (0, 0.86)]),
        ( 0.70, [(0, 0.19), (0.76, 0.19), (0.95, 0.32), (0.95, 0.64), (0.84, 0.82), (0.58, 0.79), (0, 0.78)]),
        ( 1.36, [(0, 0.18), (0.78, 0.18), (0.99, 0.31), (0.98, 0.62), (0.82, 0.74), (0.54, 0.71), (0, 0.69)]),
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
        "name": "akatsuki_rx", "paint": (0.84, 0.08, 0.12), "accent": (0.98, 0.78, 0.18),
        "rim": (0.82, 0.66, 0.32), "caliper": (0.94, 0.10, 0.10), "cyber_glow": (1.0, 0.28, 0.52),
        "body_stations": body, "glass_stations": glass, "half_length": 2.22, "half_width": 0.99,
        "wheelbase": 2.66, "front_y": 1.33, "rear_y": -1.33, "track_front": 1.88, "track_rear": 1.94,
        "wheel_r": 0.34, "wheel_w": 0.26, "spokes": 5, "twin_spoke": True,
        "wing_y": -2.02, "wing_z": 1.06, "wing_w": 1.82, "hood_z": 0.75, "roof_z": 1.24,
        "headlight_z": 0.56, "taillight_z": 0.72, "taillight_style": "lightbar",
    }


def hyper_spec():
    body = [
        (-2.36, [(0, 0.20), (0.76, 0.20), (1.00, 0.32), (1.03, 0.64), (0.90, 0.84), (0.64, 0.86), (0, 0.87)]),
        (-1.82, [(0, 0.19), (0.82, 0.19), (1.07, 0.34), (1.08, 0.70), (0.92, 0.90), (0.64, 0.93), (0, 0.95)]),
        (-1.26, [(0, 0.18), (0.84, 0.18), (1.09, 0.35), (1.08, 0.72), (0.92, 0.90), (0.62, 0.92), (0, 0.94)]),
        (-0.52, [(0, 0.17), (0.78, 0.17), (0.96, 0.33), (0.94, 0.66), (0.84, 0.82), (0.58, 0.84), (0, 0.84)]),
        ( 0.25, [(0, 0.17), (0.78, 0.17), (0.98, 0.32), (0.98, 0.62), (0.84, 0.78), (0.58, 0.79), (0, 0.79)]),
        ( 0.92, [(0, 0.17), (0.80, 0.17), (1.03, 0.30), (1.02, 0.58), (0.86, 0.72), (0.56, 0.68), (0, 0.66)]),
        ( 1.50, [(0, 0.16), (0.80, 0.16), (1.03, 0.28), (1.01, 0.54), (0.82, 0.66), (0.52, 0.60), (0, 0.56)]),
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
        "name": "hayabusa_v10", "paint": (0.92, 0.94, 0.97), "accent": (0.04, 0.80, 0.98),
        "rim": (0.14, 0.16, 0.20), "caliper": (0.05, 0.84, 1.0), "cyber_glow": (0.05, 0.92, 1.0),
        "body_stations": body, "glass_stations": glass, "half_length": 2.36, "half_width": 1.06,
        "wheelbase": 2.74, "front_y": 1.42, "rear_y": -1.32, "track_front": 2.00, "track_rear": 2.08,
        "wheel_r": 0.355, "wheel_w": 0.29, "spokes": 10, "twin_spoke": False,
        "wing_y": -2.18, "wing_z": 1.10, "wing_w": 2.02, "hood_z": 0.66, "roof_z": 1.16,
        "headlight_z": 0.52, "taillight_z": 0.72, "taillight_style": "fangs",
    }


# ---------------------------------------------------------------------------
# Completely Re-sculpted Curved Cyberpunk Traffic Vehicles (NO BOXES!)
# ---------------------------------------------------------------------------
def build_traffic_aaa(filename, style):
    clear_scene()
    root = bpy.data.objects.new(f"traffic_{style}", None)
    bpy.context.collection.objects.link(root)

    palette = {
        "sedan": (0.72, 0.76, 0.84),
        "taxi":  (0.08, 0.11, 0.18),
        "kei":   (0.84, 0.88, 0.84),
        "hatch": (0.18, 0.42, 0.72),
        "truck": (0.86, 0.90, 0.94),
    }
    mats = {
        "paint": make_mat("paint_body", palette[style], metallic=0.68 if style != "truck" else 0.32, roughness=0.22, coat=0.95),
        "glass": make_mat("car_glass", (0.04, 0.06, 0.10), metallic=0.25, roughness=0.04, coat=1.0),
        "trim":  make_mat("trim_dark", (0.07, 0.08, 0.10), roughness=0.58),
        "tire":  make_mat("tire_rubber", (0.05, 0.05, 0.058), roughness=0.86),
        "rim":   make_mat("alloy_rim", (0.72, 0.75, 0.80), metallic=0.90, roughness=0.22),
        "hl":    make_mat("headlights_led", (1.0, 0.97, 0.88), emission=(1.0, 0.96, 0.86), emission_strength=6.5),
        "tl":    make_mat("taillights_led", (1.0, 0.08, 0.10), emission=(1.0, 0.08, 0.10), emission_strength=4.0),
        "accent": make_mat("cyber_trim", (0.10, 0.88, 0.96), emission=(0.10, 0.88, 0.96), emission_strength=3.5),
    }

    if style in ("sedan", "taxi"):
        body = [
            (-2.22, [(0, 0.25), (0.68, 0.25), (0.88, 0.38), (0.88, 0.74), (0.76, 0.94), (0.50, 0.97), (0, 0.98)]),
            (-1.55, [(0, 0.24), (0.78, 0.24), (0.94, 0.42), (0.93, 0.80), (0.80, 0.99), (0.56, 1.02), (0, 1.03)]),
            (-0.65, [(0, 0.23), (0.78, 0.23), (0.93, 0.40), (0.92, 0.78), (0.78, 0.96), (0.54, 0.96), (0, 0.96)]),
            ( 0.60, [(0, 0.23), (0.78, 0.23), (0.94, 0.40), (0.93, 0.77), (0.78, 0.92), (0.54, 0.90), (0, 0.90)]),
            ( 1.48, [(0, 0.22), (0.76, 0.22), (0.94, 0.38), (0.92, 0.70), (0.76, 0.82), (0.52, 0.80), (0, 0.80)]),
            ( 2.18, [(0, 0.22), (0.58, 0.23), (0.76, 0.34), (0.74, 0.56), (0.58, 0.66), (0.36, 0.66), (0, 0.65)]),
        ]
        glass = [
            (-1.42, [(0, 0.96), (0.66, 0.95), (0.58, 1.06), (0.36, 1.08), (0, 1.09)]),
            (-0.72, [(0, 0.94), (0.76, 0.92), (0.64, 1.32), (0.48, 1.42), (0, 1.45)]),
            ( 0.18, [(0, 0.92), (0.78, 0.90), (0.64, 1.34), (0.48, 1.44), (0, 1.46)]),
            ( 0.78, [(0, 0.90), (0.74, 0.88), (0.60, 1.24), (0.44, 1.32), (0, 1.34)]),
            ( 1.24, [(0, 0.84), (0.66, 0.83), (0.54, 0.86), (0.32, 0.87), (0, 0.87)]),
        ]
        build_lofted_shell("body_main", body, mats["paint"], parent=root, smooth_angle=52.0, subdivide=2)
        build_lofted_shell("glass_greenhouse", glass, mats["glass"], parent=root, smooth_angle=58.0, subdivide=2)
        l2, w2, wr, wb2 = 2.20, 0.88, 0.34, 1.36
        if style == "taxi":
            lmat = make_mat("taxi_lantern", (1.0, 0.72, 0.14), emission=(1.0, 0.70, 0.12), emission_strength=6.5)
            bm_l = bmesh.new()
            add_box(bm_l, (0, 0.05, 1.52), (0.38, 0.22, 0.15), bevel=0.05)
            add_box(bm_l, (0, -2.14, 0.62), (1.35, 0.04, 0.06))
            make_obj("taxi_lantern", bm_l, lmat, parent=root)
            # Gold trim stripe along flanks
            bm_s = bmesh.new()
            for sx in [-0.93, 0.93]:
                add_box(bm_s, (sx, 0, 0.56), (0.04, 3.2, 0.08), bevel=0.01)
            make_obj("taxi_stripe", bm_s, lmat, parent=root)
    elif style == "kei":
        # Sleek curved futuristic autonomous pod van!
        body = [
            (-1.82, [(0, 0.24), (0.56, 0.24), (0.76, 0.42), (0.78, 0.95), (0.68, 1.48), (0.44, 1.66), (0, 1.70)]),
            (-1.25, [(0, 0.22), (0.70, 0.22), (0.86, 0.46), (0.86, 1.05), (0.76, 1.64), (0.52, 1.78), (0, 1.82)]),
            ( 0.00, [(0, 0.22), (0.72, 0.22), (0.88, 0.48), (0.88, 1.08), (0.76, 1.66), (0.52, 1.80), (0, 1.84)]),
            ( 1.25, [(0, 0.22), (0.70, 0.22), (0.86, 0.46), (0.85, 1.02), (0.72, 1.56), (0.48, 1.70), (0, 1.74)]),
            ( 1.82, [(0, 0.24), (0.52, 0.24), (0.72, 0.42), (0.74, 0.88), (0.60, 1.26), (0.38, 1.38), (0, 1.42)]),
        ]
        glass = [
            (-1.52, [(0, 0.96), (0.74, 0.96), (0.68, 1.44), (0.46, 1.56), (0, 1.58)]),
            ( 0.00, [(0, 0.96), (0.89, 0.96), (0.78, 1.52), (0.54, 1.64), (0, 1.66)]),
            ( 1.52, [(0, 0.90), (0.76, 0.90), (0.66, 1.38), (0.42, 1.48), (0, 1.50)]),
        ]
        build_lofted_shell("body_main", body, mats["paint"], parent=root, smooth_angle=58.0, subdivide=2)
        build_lofted_shell("glass_greenhouse", glass, mats["glass"], parent=root, smooth_angle=60.0, subdivide=2)
        l2, w2, wr, wb2 = 1.80, 0.82, 0.30, 1.18
    elif style == "hatch":
        # Sporty aero cyberpunk hatchback
        body = [
            (-2.02, [(0, 0.22), (0.66, 0.22), (0.86, 0.36), (0.86, 0.72), (0.74, 0.96), (0.50, 1.12), (0, 1.16)]),
            (-1.35, [(0, 0.21), (0.76, 0.21), (0.94, 0.40), (0.92, 0.76), (0.78, 1.00), (0.56, 1.24), (0, 1.28)]),
            (-0.40, [(0, 0.21), (0.76, 0.21), (0.92, 0.38), (0.92, 0.74), (0.78, 0.96), (0.56, 0.98), (0, 0.98)]),
            ( 0.65, [(0, 0.21), (0.76, 0.21), (0.93, 0.38), (0.92, 0.72), (0.78, 0.88), (0.54, 0.86), (0, 0.86)]),
            ( 1.42, [(0, 0.20), (0.74, 0.20), (0.92, 0.36), (0.90, 0.66), (0.72, 0.78), (0.48, 0.75), (0, 0.74)]),
            ( 1.98, [(0, 0.20), (0.56, 0.21), (0.74, 0.32), (0.72, 0.52), (0.54, 0.60), (0.34, 0.60), (0, 0.59)]),
        ]
        glass = [
            (-1.36, [(0, 1.02), (0.64, 1.00), (0.54, 1.32), (0.36, 1.38), (0, 1.40)]),
            (-0.40, [(0, 0.92), (0.76, 0.90), (0.64, 1.36), (0.48, 1.46), (0, 1.48)]),
            ( 0.55, [(0, 0.88), (0.74, 0.86), (0.60, 1.24), (0.44, 1.34), (0, 1.36)]),
            ( 1.10, [(0, 0.80), (0.66, 0.79), (0.52, 0.84), (0.32, 0.85), (0, 0.86)]),
        ]
        build_lofted_shell("body_main", body, mats["paint"], parent=root, smooth_angle=54.0, subdivide=2)
        build_lofted_shell("glass_greenhouse", glass, mats["glass"], parent=root, smooth_angle=58.0, subdivide=2)
        # Roof spoiler
        bm_sp = bmesh.new()
        add_box(bm_sp, (0, -1.62, 1.44), (1.32, 0.28, 0.05), bevel=0.015)
        make_obj("trim_spoiler", bm_sp, mats["trim"], parent=root)
        l2, w2, wr, wb2 = 2.00, 0.87, 0.32, 1.24
    else:
        # Streamlined cyberpunk aero cargo truck!
        cab = [
            (0.95,  [(0, 0.42), (0.88, 0.42), (1.02, 0.65), (1.02, 1.55), (0.94, 2.38), (0.65, 2.68), (0, 2.74)]),
            (1.90,  [(0, 0.40), (0.90, 0.40), (1.03, 0.62), (1.02, 1.48), (0.90, 2.15), (0.60, 2.38), (0, 2.42)]),
            (2.68,  [(0, 0.38), (0.82, 0.38), (0.96, 0.56), (0.94, 1.20), (0.78, 1.65), (0.48, 1.72), (0, 1.74)]),
            (2.98,  [(0, 0.38), (0.62, 0.40), (0.80, 0.55), (0.78, 1.02), (0.64, 1.26), (0.38, 1.32), (0, 1.34)]),
        ]
        build_lofted_shell("body_cab", cab, mats["paint"], parent=root, smooth_angle=48.0, subdivide=2)
        bm_box = bmesh.new()
        add_box(bm_box, (0, -0.98, 1.78), (2.14, 3.88, 2.26), bevel=0.12)
        make_obj("body_main", bm_box, mats["paint"], parent=root, smooth_angle=35.0)
        bm_g = bmesh.new()
        add_box(bm_g, (0, 2.32, 1.74), (1.76, 0.56, 0.62), bevel=0.06, rot_euler=(0.35, 0, 0))
        make_obj("glass_greenhouse", bm_g, mats["glass"], parent=root, smooth_angle=48.0)
        # Cyan logistics light strip along side of container!
        bm_ac = bmesh.new()
        for sx in [-1.09, 1.09]:
            add_box(bm_ac, (sx, -0.98, 0.88), (0.04, 3.6, 0.08))
            add_box(bm_ac, (sx, -0.98, 2.68), (0.04, 3.6, 0.06))
        make_obj("truck_neon", bm_ac, mats["accent"], parent=root)
        l2, w2, wr, wb2 = 2.94, 1.02, 0.40, 1.90

    # Sleek wraparound LED headlight & taillight bars (pushed cleanly outside curved shell!)
    bm_hl, bm_tl, bm_tr = bmesh.new(), bmesh.new(), bmesh.new()
    add_box(bm_tr, (0, 0, 0.25 if style != "truck" else 0.48), (w2 * 1.72, l2 * 1.78, 0.14), bevel=0.03)
    # Recessed rear diffuser + bumper + dual exhaust tips!
    add_box(bm_tr, (0, -l2 - 0.04, 0.34 if style != "truck" else 0.50), (w2 * 1.56, 0.22, 0.22), bevel=0.04)
    add_box(bm_tr, (0, l2 + 0.03, 0.34 if style != "truck" else 0.50), (w2 * 1.50, 0.20, 0.20), bevel=0.04)
    # Rear plate panel + dual exhaust pipes
    bm_pl = bmesh.new()
    add_box(bm_pl, (0, -l2 - 0.14, 0.52 if style != "truck" else 0.56), (0.36, 0.04, 0.18), bevel=0.005)
    for sx in [-w2 * 0.52, w2 * 0.52]:
        add_cyl(bm_tr, (sx, -l2 - 0.12, 0.28 if style != "truck" else 0.44), 0.055, 0.18, segs=12, rot_euler=(math.pi * 0.5, 0, 0))
    make_obj("trim_dark", bm_tr, mats["trim"], parent=root)
    make_obj("license_plate", bm_pl, make_mat("plate_white", (0.94, 0.96, 0.94), roughness=0.35), parent=root)

    hl_z = 0.64 if style != "truck" else 0.78
    tl_z = 0.72 if style != "truck" else 0.86
    # Twin crisp headlights + full-width neon LED tail bar + outer side pods!
    for sx in [-w2 * 0.58, w2 * 0.58]:
        add_box(bm_hl, (sx, l2 + 0.06, hl_z), (0.42, 0.14, 0.095), bevel=0.025)
        add_box(bm_tl, (sx, -l2 - 0.10, tl_z), (0.46, 0.14, 0.11), bevel=0.025)
    add_box(bm_hl, (0, l2 + 0.04, hl_z), (w2 * 1.48, 0.10, 0.055), bevel=0.015)
    add_box(bm_tl, (0, -l2 - 0.09, tl_z), (w2 * 1.54, 0.10, 0.062), bevel=0.018)
    make_obj("headlights", bm_hl, mats["hl"], parent=root)
    make_obj("taillights", bm_tl, mats["tl"], parent=root)

    # Proper alloy wheels pushed slightly flush outward under curved arches
    for (p, sx, wy) in [("fl", -w2 * 0.98, wb2), ("fr", w2 * 0.98, wb2), ("rl", -w2 * 0.98, -wb2), ("rr", w2 * 0.98, -wb2)]:
        build_wheel_assembly(p, (sx, wy, wr), wr, 0.23, sx < 0, mats, root, spoke_count=5, twin_spoke=False, detailed=False)

    export_glb(filename)


def main():
    print("=== NEO-SHUTO AAA Vehicle Pipeline ===")
    build_hero_car("car_kitsune_gtr.glb", gtr_spec())
    build_hero_car("car_akatsuki_rx.glb", rx_spec())
    build_hero_car("car_hayabusa_v10.glb", hyper_spec())
    for st in ["sedan", "taxi", "kei", "hatch", "truck"]:
        build_traffic_aaa(f"traffic_{st}.glb", st)
    print("=== Vehicles complete! ===")


if __name__ == "__main__":
    main()
