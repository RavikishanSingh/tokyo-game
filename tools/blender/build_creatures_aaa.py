"""
NEO-SHUTO // VERDANT — Blender 5.3.1 AAA Creatures, Robotic Dragons, Robots & Animated Citizens
Creates fully articulated, multi-segment rigged hierarchies so WebGPU animates them smoothly:
  - creature_cyber_dragon.glb  (52m wingspan colossal cyber-mechanical sky dragon!)
  - robot_mech_walker.glb      (2.9m tall bipedal autonomous security/service robot!)
  - robot_drone.glb            (1.8m twin-ducted autonomous hover courier/surveillance drone!)
  - prop_pedestrian.glb        (high-detail tapered cyberpunk citizen with techwear coat, visor & cyber-pack!)
  - wildlife_sika_deer.glb     (graceful Japanese sika park deer with antlers & articulated legs!)
  - wildlife_crane.glb         (white cyber-origami crane/heron with articulated flapping wings!)
  - wildlife_koi.glb           (shimmering calico koi fish with articulated swishing tail!)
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


def make_mat(name, color=(0.8, 0.8, 0.8), metallic=0.0, roughness=0.45,
             coat=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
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
    uv_l = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for lp in f.loops:
            co = lp.vert.co
            if az >= ax and az >= ay:
                lp[uv_l].uv = (co.x * scale, co.y * scale)
            elif ax >= ay:
                lp[uv_l].uv = (co.y * scale, co.z * scale)
            else:
                lp[uv_l].uv = (co.x * scale, co.z * scale)


def make_obj(name, bm, mat, parent=None, smooth_angle=45.0, uv_scale=0.35):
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


def make_pivot(name, loc, parent=None):
    p = bpy.data.objects.new(name, None)
    p.location = Vector(loc)
    bpy.context.collection.objects.link(p)
    if parent:
        p.parent = parent
    return p


def add_box(bm, center, size, bevel=0.0, rot_euler=(0, 0, 0)):
    mat = Matrix.Translation(Vector(center)) @ Euler(rot_euler).to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    if bevel > 0:
        edges = list({e for v in ret["verts"] for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)
    return ret["verts"]


def add_cyl(bm, center, r1, depth, segs=14, rot_euler=(0, 0, 0), r2=None):
    if r2 is None:
        r2 = r1
    mat = Matrix.Translation(Vector(center)) @ Euler(rot_euler).to_matrix().to_4x4()
    return bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs,
        radius1=r1, radius2=r2, depth=depth, matrix=mat
    )["verts"]


def add_sphere(bm, center, scale, segs=12):
    mat = Matrix.Translation(Vector(center)) @ Matrix.Diagonal((*scale, 1.0))
    return bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0, matrix=mat)["verts"]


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
    print(f"  [CREATURE GLB] {filename:<30} {os.path.getsize(path) / 1024:7.1f} KB")


# ---------------------------------------------------------------------------
# 1. Colossal Articulated Robotic Sky Dragon (~52m wingspan!)
# ---------------------------------------------------------------------------
def build_cyber_dragon():
    clear_scene()
    root = make_pivot("dragon_root", (0, 0, 0))

    m_arm = make_mat("dragon_armor", (0.14, 0.17, 0.24), metallic=0.88, roughness=0.24, coat=0.7)
    m_chrm = make_mat("dragon_frame", (0.46, 0.50, 0.58), metallic=0.94, roughness=0.20)
    m_core = make_mat("dragon_energy", (0.12, 0.94, 1.0), emission=(0.12, 0.94, 1.0), emission_strength=9.0)
    m_mem = make_mat("dragon_wing_membrane", (0.10, 0.80, 1.0), metallic=0.1, roughness=0.2,
                     emission=(0.12, 0.85, 1.0), emission_strength=2.8, alpha=0.62)

    # Armored Torso Thorax (+Y forward in Blender -> -Z in Three.js!)
    bm_b, bm_c, bm_f = bmesh.new(), bmesh.new(), bmesh.new()
    add_box(bm_b, (0, 0.0, 0.0), (4.4, 9.6, 3.2), bevel=0.65)
    add_box(bm_b, (0, 2.8, 0.4), (5.4, 4.4, 3.6), bevel=0.65)
    # Dorsal armored spine ridge blades
    for i in range(6):
        add_box(bm_f, (0, 3.8 - i * 1.55, 2.25), (0.35, 1.15, 1.65), bevel=0.06, rot_euler=(-0.38, 0, 0))
    # Glowing plasma reactor core ribs along flanks & chest
    for i in range(5):
        add_box(bm_c, (0, 3.2 - i * 1.6, -1.65), (2.4, 0.45, 0.35))
        for sx in [-2.35, 2.35]:
            add_box(bm_c, (sx, 2.8 - i * 1.4, 0.2), (0.28, 0.55, 1.6), rot_euler=(0.25, 0, 0))
    # Twin shoulder thruster nacelles
    for sx in [-2.6, 2.6]:
        add_cyl(bm_f, (sx, -3.8, 0.6), 0.92, 3.8, segs=12, rot_euler=(math.pi * 0.5, 0, 0), r2=1.18)
        add_cyl(bm_c, (sx, -5.8, 0.6), 0.72, 0.6, segs=12, rot_euler=(math.pi * 0.5, 0, 0))
    make_obj("dragon_thorax", bm_b, m_arm, parent=root, smooth_angle=45.0, uv_scale=0.18)
    make_obj("dragon_frame_thorax", bm_f, m_chrm, parent=root, smooth_angle=40.0)
    make_obj("dragon_core_ribs", bm_c, m_core, parent=root)

    # Articulated Serpentine Neck (3 segments) + Horned Skull + Jaw
    prev = root
    for ni in range(3):
        np = make_pivot(f"neck_{ni + 1}", (0, 4.8 if ni == 0 else 3.2, 0.55 if ni == 0 else 0.35), parent=prev)
        bm_n, bm_nc = bmesh.new(), bmesh.new()
        w = 3.0 - ni * 0.45
        add_box(bm_n, (0, 1.6, 0), (w, 3.4, 2.2 - ni * 0.25), bevel=0.35)
        add_box(bm_n, (0, 1.6, 1.35), (0.30, 1.6, 1.3), bevel=0.05, rot_euler=(-0.35, 0, 0))
        add_box(bm_nc, (0, 1.6, -1.0), (w * 0.6, 0.4, 0.3))
        make_obj(f"neck_armor_{ni}", bm_n, m_arm, parent=np, uv_scale=0.22)
        make_obj(f"neck_glow_{ni}", bm_nc, m_core, parent=np)
        prev = np

    head = make_pivot("dragon_head", (0, 3.2, 0.2), parent=prev)
    bm_h, bm_hf, bm_hc = bmesh.new(), bmesh.new(), bmesh.new()
    # Sleek angular cyber-drake skull + tapered snout
    add_box(bm_h, (0, 1.6, 0.4), (2.4, 3.6, 1.8), bevel=0.32)
    add_box(bm_h, (0, 4.1, 0.15), (1.45, 2.6, 1.1), bevel=0.22)
    # Swept twin chrome-tipped horns
    for sx in [-1, 1]:
        add_cyl(bm_hf, (sx * 1.45, -0.4, 1.85), 0.36, 4.6, segs=8, rot_euler=(-0.95, sx * 0.32, 0), r2=0.08)
        add_cyl(bm_hf, (sx * 1.1, 0.4, 1.15), 0.20, 2.6, segs=8, rot_euler=(-1.15, sx * 0.48, 0), r2=0.05)
        # Fierce glowing optical visor eyes
        add_box(bm_hc, (sx * 1.16, 1.9, 0.65), (0.18, 1.25, 0.36), rot_euler=(0.12, 0, sx * 0.22))
    # Energy whisker antennae
    for sx in [-1, 1]:
        add_cyl(bm_hc, (sx * 1.2, 3.8, -0.1), 0.06, 3.8, segs=6, rot_euler=(-1.3, sx * 0.72, 0))
    make_obj("head_skull", bm_h, m_arm, parent=head, uv_scale=0.25)
    make_obj("head_horns", bm_hf, m_chrm, parent=head)
    make_obj("head_eyes", bm_hc, m_core, parent=head)

    jaw = make_pivot("dragon_jaw", (0, 1.4, -0.35), parent=head)
    bm_j = bmesh.new()
    add_box(bm_j, (0, 1.9, -0.22), (1.25, 3.2, 0.58), bevel=0.14)
    make_obj("jaw_armor", bm_j, m_arm, parent=jaw)

    # Massive Articulated Mechanical Wings (tapered sleek armored spars & sharp translucent blade sails!)
    for side, sx in [("l", -1.0), ("r", 1.0)]:
        wing_in = make_pivot(f"wing_{side}", (sx * 2.5, 2.2, 1.2), parent=root)
        bm_wa, bm_wm, bm_wc = bmesh.new(), bmesh.new(), bmesh.new()
        add_cyl(bm_wa, (sx * 6.0, 0.6, 0.6), 0.62, 12.2, segs=8, rot_euler=(0, math.pi * 0.5, sx * 0.08), r2=0.38)
        # Sleek compact glowing wrist servo joint (no giant chunky ball!)
        add_cyl(bm_wc, (sx * 11.8, 1.0, 1.0), 0.38, 0.95, segs=12, rot_euler=(math.pi * 0.5, 0, 0))
        # Tapered inner energy blade feathers
        for fi in range(5):
            fx = sx * (2.2 + fi * 2.2)
            flen = 6.2 + fi * 0.72
            add_box(bm_wm, (fx, -flen * 0.46, 0.16), (1.75 - fi * 0.08, flen, 0.06), bevel=0.015, rot_euler=(0.05, 0, sx * 0.10))
            add_cyl(bm_wa, (fx + sx * 0.72, -flen * 0.44, 0.22), 0.14, flen * 0.96, segs=6, rot_euler=(math.pi * 0.5, 0, sx * 0.10), r2=0.04)
        make_obj(f"wing_arm_{side}", bm_wa, m_arm, parent=wing_in)
        make_obj(f"wing_mem_{side}", bm_wm, m_mem, parent=wing_in)
        make_obj(f"wing_joint_{side}", bm_wc, m_core, parent=wing_in)

        wing_out = make_pivot(f"wing_{side}_outer", (sx * 12.0, 1.0, 1.0), parent=wing_in)
        bm_oa, bm_om = bmesh.new(), bmesh.new()
        add_cyl(bm_oa, (sx * 6.8, -1.6, 0.4), 0.38, 14.0, segs=8, rot_euler=(0, math.pi * 0.5, -sx * 0.22), r2=0.12)
        for fi in range(7):
            fx = sx * (1.4 + fi * 2.05)
            flen = 11.4 - fi * 1.15
            add_box(bm_om, (fx, -flen * 0.50 - 0.5 - fi * 0.48, 0.14), (1.55 - fi * 0.09, flen, 0.055), bevel=0.012, rot_euler=(0, 0, -sx * (0.14 + fi * 0.07)))
            add_cyl(bm_oa, (fx + sx * 0.65, -flen * 0.48 - 0.4 - fi * 0.48, 0.18), 0.10, flen * 0.98, segs=6, rot_euler=(math.pi * 0.5, 0, -sx * (0.14 + fi * 0.07)), r2=0.025)
        make_obj(f"wing_outer_arm_{side}", bm_oa, m_chrm, parent=wing_out)
        make_obj(f"wing_outer_mem_{side}", bm_om, m_mem, parent=wing_out)

    # Articulated Sweeping Armored Tail (4 segments + glowing twin crescent fins!)
    prev_t = root
    for ti in range(4):
        tp = make_pivot(f"tail_{ti + 1}", (0, -4.8 if ti == 0 else -4.6, 0), parent=prev_t)
        bm_ta, bm_tc = bmesh.new(), bmesh.new()
        s = 1.0 - ti * 0.19
        add_box(bm_ta, (0, -2.3, 0), (2.6 * s, 4.9, 2.0 * s), bevel=0.28)
        add_box(bm_ta, (0, -2.3, 1.35 * s), (0.25, 1.8, 1.15 * s), rot_euler=(0.35, 0, 0))
        if ti == 3:
            # Dramatic twin crescent tail stabilizer energy blades!
            for sx in [-1, 1]:
                add_box(bm_tc, (sx * 2.2, -4.2, 0.1), (4.6, 2.8, 0.16), rot_euler=(0, 0, -sx * 0.55))
        make_obj(f"tail_armor_{ti}", bm_ta, m_arm, parent=tp)
        if ti == 3:
            make_obj("tail_blades", bm_tc, m_core, parent=tp)
        prev_t = tp

    # Folded mechanical talons beneath body
    bm_lg = bmesh.new()
    for (sx, ly) in [(-1.9, 1.8), (1.9, 1.8), (-1.9, -2.6), (1.9, -2.6)]:
        add_box(bm_lg, (sx, ly - 0.6, -2.1), (0.78, 2.4, 1.1), bevel=0.14, rot_euler=(0.65, 0, 0))
        add_box(bm_lg, (sx, ly - 1.8, -2.8), (0.65, 1.4, 0.45), bevel=0.08)
    make_obj("dragon_talons", bm_lg, m_chrm, parent=root)

    export_glb("creature_cyber_dragon.glb")


# ---------------------------------------------------------------------------
# 2. Autonomous Bipedal Mech Walker & Hover Drone
# ---------------------------------------------------------------------------
def build_mech_walker():
    clear_scene()
    root = make_pivot("robot_mech_walker", (0, 0, 0))
    m_bod = make_mat("mech_armor", (0.82, 0.86, 0.90), metallic=0.55, roughness=0.28, coat=0.6)
    m_dk = make_mat("mech_frame", (0.14, 0.16, 0.22), metallic=0.85, roughness=0.35)
    m_gl = make_mat("mech_visor", (0.12, 0.94, 1.0), emission=(0.12, 0.94, 1.0), emission_strength=8.0)

    head = make_pivot("mech_head", (0, 2.02, 0), parent=root)
    bm_b, bm_d, bm_g = bmesh.new(), bmesh.new(), bmesh.new()
    # Sculpted armored torso dome + backpack + antenna mast
    add_box(bm_b, (0, 0.1, 0), (0.98, 0.78, 0.92), bevel=0.16)
    add_box(bm_d, (0, -0.45, 0.08), (0.64, 0.36, 0.68), bevel=0.08)
    add_cyl(bm_d, (0.36, -0.25, 0.78), 0.025, 0.85, segs=8)
    add_box(bm_g, (0, 0.42, 0.12), (0.76, 0.12, 0.22), bevel=0.03)
    make_obj("mech_torso", bm_b, m_bod, parent=head, smooth_angle=45.0)
    make_obj("mech_pack", bm_d, m_dk, parent=head)
    make_obj("mech_visor", bm_g, m_gl, parent=head)

    # Reverse-jointed hydraulic legs + arms
    for side, sx in [("l", -0.46), ("r", 0.46)]:
        lg = make_pivot(f"leg_{side}", (sx, 1.56, 0), parent=root)
        bm_l, bm_ld = bmesh.new(), bmesh.new()
        add_box(bm_l, (0, -0.10, -0.38), (0.28, 0.36, 0.78), bevel=0.06, rot_euler=(-0.22, 0, 0))
        add_box(bm_ld, (0, 0.12, -1.04), (0.22, 0.26, 0.78), bevel=0.04, rot_euler=(0.24, 0, 0))
        add_box(bm_l, (0, 0.08, -1.46), (0.34, 0.62, 0.18), bevel=0.05)
        make_obj(f"mech_leg_{side}", bm_l, m_bod, parent=lg)
        make_obj(f"mech_shin_{side}", bm_ld, m_dk, parent=lg)

        ar = make_pivot(f"arm_{side}", (sx * 1.48, 2.02, 0.05), parent=root)
        bm_a = bmesh.new()
        add_box(bm_a, (0, 0.12, -0.34), (0.22, 0.26, 0.62), bevel=0.05)
        make_obj(f"mech_arm_{side}", bm_a, m_dk, parent=ar)

    export_glb("robot_mech_walker.glb")


def build_hover_drone():
    clear_scene()
    root = make_pivot("robot_drone", (0, 0, 0))
    m_bod = make_mat("drone_shell", (0.88, 0.92, 0.96), metallic=0.45, roughness=0.22, coat=0.8)
    m_dk = make_mat("drone_frame", (0.12, 0.14, 0.18), metallic=0.85, roughness=0.35)
    m_gl = make_mat("drone_eye", (1.0, 0.26, 0.44), emission=(1.0, 0.26, 0.44), emission_strength=9.0)

    bm_b, bm_d, bm_g = bmesh.new(), bmesh.new(), bmesh.new()
    add_sphere(bm_b, (0, 0, 0), (0.58, 0.92, 0.34))
    add_box(bm_d, (0, -0.2, -0.32), (0.48, 0.68, 0.28), bevel=0.06)
    add_sphere(bm_g, (0, 0.78, -0.10), (0.16, 0.14, 0.16))
    for sx in [-0.72, 0.72]:
        add_box(bm_d, (sx * 0.65, 0, 0.06), (0.68, 0.18, 0.12), bevel=0.03)
        add_cyl(bm_b, (sx, 0, 0.10), 0.42, 0.18, segs=18)
    make_obj("drone_body", bm_b, m_bod, parent=root, smooth_angle=55.0)
    make_obj("drone_frame", bm_d, m_dk, parent=root)
    make_obj("drone_eye", bm_g, m_gl, parent=root)

    for side, sx in [("l", -0.72), ("r", 0.72)]:
        rp = make_pivot(f"rotor_{side}", (sx, 0, 0.12), parent=root)
        bm_r = bmesh.new()
        add_box(bm_r, (0, 0, 0), (0.72, 0.08, 0.02))
        add_box(bm_r, (0, 0, 0), (0.08, 0.72, 0.02))
        make_obj(f"rotor_blade_{side}", bm_r, m_dk, parent=rp)
    export_glb("robot_drone.glb")


# ---------------------------------------------------------------------------
# 3. High-Detail Articulated Cyberpunk Tokyo Citizen (Zero Stick Figures!)
# ---------------------------------------------------------------------------
def build_cyber_citizen():
    clear_scene()
    root = make_pivot("prop_pedestrian", (0, 0, 0))
    m_skin = make_mat("ped_skin", (0.88, 0.74, 0.64), roughness=0.68)
    m_hair = make_mat("ped_hair", (0.09, 0.08, 0.10), roughness=0.58)
    m_top = make_mat("ped_jacket", (0.20, 0.28, 0.44), roughness=0.72)
    m_bot = make_mat("ped_pants", (0.12, 0.14, 0.18), roughness=0.78)
    m_vis = make_mat("ped_visor", (0.14, 0.94, 1.0), emission=(0.14, 0.94, 1.0), emission_strength=4.5)

    # Tapered athletic torso + high techwear collar + backpack
    bm_t = bmesh.new()
    add_box(bm_t, (0, 0, 1.18), (0.40, 0.23, 0.56), bevel=0.09)
    add_cyl(bm_t, (0, 0, 1.46), 0.12, 0.14, segs=12, r2=0.14)  # raised tech collar
    make_obj("torso", bm_t, m_top, parent=root, smooth_angle=52.0)

    bm_pk = bmesh.new()
    add_box(bm_pk, (0, -0.18, 1.20), (0.26, 0.14, 0.36), bevel=0.05)
    make_obj("backpack", bm_pk, m_bot, parent=root, smooth_angle=42.0)

    bm_hd = bmesh.new()
    add_sphere(bm_hd, (0, 0.01, 1.63), (0.105, 0.115, 0.125))
    make_obj("head", bm_hd, m_skin, parent=root, smooth_angle=60.0)

    bm_vs = bmesh.new()
    add_box(bm_vs, (0, 0.105, 1.64), (0.18, 0.05, 0.055), bevel=0.018)
    make_obj("visor", bm_vs, m_vis, parent=root)

    bm_hr = bmesh.new()
    add_sphere(bm_hr, (0, -0.025, 1.68), (0.122, 0.130, 0.105))
    make_obj("hair", bm_hr, m_hair, parent=root, smooth_angle=58.0)

    for side, sx in [("l", -0.105), ("r", 0.105)]:
        lg = make_pivot(f"leg_{side}", (sx, 0.90, 0), parent=root)
        bm_lg, bm_bt = bmesh.new(), bmesh.new()
        add_cyl(bm_lg, (0, 0, -0.22), 0.088, 0.44, segs=10, r2=0.070)
        add_cyl(bm_lg, (0, -0.01, -0.62), 0.068, 0.42, segs=10, r2=0.055)
        add_box(bm_bt, (0, 0.05, -0.84), (0.11, 0.24, 0.11), bevel=0.03)
        make_obj(f"leg_mesh_{side}", bm_lg, m_bot, parent=lg, smooth_angle=50.0)
        make_obj(f"boot_mesh_{side}", bm_bt, m_hair, parent=lg, smooth_angle=45.0)

        ar = make_pivot(f"arm_{side}", (sx * 2.42, 1.40, 0), parent=root)
        bm_ar = bmesh.new()
        add_cyl(bm_ar, (0, 0, -0.16), 0.062, 0.30, segs=10, r2=0.054)
        add_cyl(bm_ar, (0, 0.02, -0.44), 0.052, 0.28, segs=10, r2=0.042)
        make_obj(f"arm_mesh_{side}", bm_ar, m_top, parent=ar, smooth_angle=50.0)

    export_glb("prop_pedestrian.glb")


# ---------------------------------------------------------------------------
# 4. Wildlife: Sika Park Deer, White Cyber-Cranes & Swimming Koi Fish
# ---------------------------------------------------------------------------
def build_sika_deer():
    clear_scene()
    root = make_pivot("wildlife_sika_deer", (0, 0, 0))
    m_coat = make_mat("deer_coat", (0.68, 0.46, 0.28), roughness=0.78)
    m_ant = make_mat("deer_antlers", (0.78, 0.72, 0.62), roughness=0.65)
    m_wht = make_mat("deer_spots", (0.94, 0.90, 0.84), roughness=0.72)

    bm_b, bm_w = bmesh.new(), bmesh.new()
    add_sphere(bm_b, (0, 0, 0.96), (0.28, 0.68, 0.26))
    add_sphere(bm_w, (0, -0.66, 0.94), (0.14, 0.12, 0.14))
    make_obj("deer_body", bm_b, m_coat, parent=root, smooth_angle=58.0)
    make_obj("deer_tail", bm_w, m_wht, parent=root, smooth_angle=58.0)

    nk = make_pivot("neck_pivot", (0, 0.48, 1.08), parent=root)
    bm_n, bm_a = bmesh.new(), bmesh.new()
    add_cyl(bm_n, (0, 0.16, 0.32), 0.12, 0.68, segs=10, rot_euler=(0.45, 0, 0), r2=0.085)
    add_sphere(bm_n, (0, 0.34, 0.62), (0.10, 0.22, 0.10))
    for sx in [-1, 1]:
        add_cyl(bm_n, (sx * 0.10, 0.24, 0.72), 0.04, 0.16, segs=6, rot_euler=(-0.3, sx * 0.5, 0), r2=0.015)
        add_cyl(bm_a, (sx * 0.12, 0.26, 0.88), 0.022, 0.38, segs=6, rot_euler=(-0.25, sx * 0.38, 0), r2=0.008)
        add_cyl(bm_a, (sx * 0.20, 0.32, 0.94), 0.016, 0.20, segs=6, rot_euler=(0.35, sx * 0.65, 0), r2=0.006)
    make_obj("deer_head", bm_n, m_coat, parent=nk, smooth_angle=55.0)
    make_obj("deer_antlers", bm_a, m_ant, parent=nk)

    for (nm, sx, sy) in [("fl", -0.15, 0.42), ("fr", 0.15, 0.42), ("rl", -0.15, -0.44), ("rr", 0.15, -0.44)]:
        lp = make_pivot(f"leg_{nm}", (sx, sy, 0.84), parent=root)
        bm_l = bmesh.new()
        add_cyl(bm_l, (0, 0, -0.42), 0.048, 0.84, segs=8, r2=0.032)
        make_obj(f"deer_leg_{nm}", bm_l, m_coat, parent=lp)
    export_glb("wildlife_sika_deer.glb")


def build_crane():
    clear_scene()
    root = make_pivot("wildlife_crane", (0, 0, 0))
    m_w = make_mat("crane_white", (0.96, 0.97, 0.99), roughness=0.55)
    m_r = make_mat("crane_crest", (0.90, 0.14, 0.16), roughness=0.5)
    m_b = make_mat("crane_beak", (0.12, 0.14, 0.18), roughness=0.45)

    bm_w, bm_r, bm_b = bmesh.new(), bmesh.new(), bmesh.new()
    add_sphere(bm_w, (0, 0, 0), (0.20, 0.56, 0.16))
    add_cyl(bm_w, (0, 0.72, 0.04), 0.06, 0.74, segs=8, rot_euler=(math.pi * 0.5, 0, 0), r2=0.045)
    add_sphere(bm_r, (0, 1.08, 0.08), (0.055, 0.07, 0.055))
    add_cyl(bm_b, (0, 1.28, 0.05), 0.032, 0.34, segs=6, rot_euler=(math.pi * 0.5, 0, 0), r2=0.008)
    for sx in [-0.06, 0.06]:
        add_cyl(bm_b, (sx, -0.78, -0.02), 0.018, 0.76, segs=6, rot_euler=(math.pi * 0.5, 0, 0))
    make_obj("crane_body", bm_w, m_w, parent=root, smooth_angle=58.0)
    make_obj("crane_crest", bm_r, m_r, parent=root)
    make_obj("crane_beak", bm_b, m_b, parent=root)

    for side, sx in [("l", -1.0), ("r", 1.0)]:
        wp = make_pivot(f"wing_{side}", (sx * 0.18, 0.05, 0.04), parent=root)
        bm_wg = bmesh.new()
        add_box(bm_wg, (sx * 0.68, -0.05, 0), (1.35, 0.44, 0.04), rot_euler=(0, 0, -sx * 0.12))
        add_box(bm_wg, (sx * 1.48, -0.18, 0), (0.68, 0.28, 0.03), rot_euler=(0, 0, -sx * 0.26))
        make_obj(f"crane_wing_{side}", bm_wg, m_w, parent=wp)
    export_glb("wildlife_crane.glb")


def build_koi():
    clear_scene()
    root = make_pivot("wildlife_koi", (0, 0, 0))
    m_k = make_mat("koi_orange", (0.98, 0.44, 0.12), metallic=0.2, roughness=0.28, coat=0.8)
    m_w = make_mat("koi_white", (0.98, 0.96, 0.94), metallic=0.15, roughness=0.25, coat=0.8)
    bm_b, bm_f = bmesh.new(), bmesh.new()
    add_sphere(bm_b, (0, 0, 0), (0.14, 0.44, 0.15))
    for sx in [-1, 1]:
        add_box(bm_f, (sx * 0.22, 0.10, -0.02), (0.28, 0.18, 0.02), rot_euler=(0, 0, -sx * 0.35))
    make_obj("koi_body", bm_b, m_k, parent=root, smooth_angle=58.0)
    make_obj("koi_fins", bm_f, m_w, parent=root)

    tp = make_pivot("tail_fin", (0, -0.40, 0), parent=root)
    bm_t = bmesh.new()
    add_box(bm_t, (0, -0.18, 0), (0.04, 0.34, 0.22), rot_euler=(0.1, 0, 0))
    make_obj("koi_tail", bm_t, m_w, parent=tp)
    export_glb("wildlife_koi.glb")


def main():
    print("=== NEO-SHUTO AAA Dragons, Robots, Citizens & Wildlife Pipeline ===")
    build_cyber_dragon()
    build_mech_walker()
    build_hover_drone()
    build_cyber_citizen()
    build_sika_deer()
    build_crane()
    build_koi()
    print("=== Creatures & robots complete! ===")


if __name__ == "__main__":
    main()
