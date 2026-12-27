"""
NEO-SHUTO // VERDANT — Blender 5.3.1 AAA World, Architecture & Botanical Asset Pipeline
Replaces every flat box skyscraper, lollipop sphere tree, and primitive prop with rich custom geometry:
  - 6 Cyberpunk × Nature Megastructures (Exoskeleton Megatower, Terraced Sky-Garden Arcology,
    Curved Shibuya Nexus Flagship, Detailed Midrise Neon Tower, Arch Cyber Sky-Bridge,
    and Towering Verdant Cascade Waterfall Spire!)
  - Dramatic Natural Landscapes (Karst/Volcanic Mountain Amphitheater Ridge + Mossy Basalt Boulders
    + Ornate Japanese Cyber-Arch Footbridge)
  - Botanical Alpha-Tested Foliage Trees & Vegetation (ZERO spheres!):
    Sakura, Ginkgo, Ancient Banyan, Fern Shrub Cluster, Segmented Bamboo Grove
  - Upgraded Urban & Shrine Props: Cyber-Torii Gate, Arched Streetlight, Stone Toro Lantern,
    Armored Vending Kiosk, Signal Gantry, Neo-Tokyo Tower, and Heavy Truss Highway Gantry
"""

import os
import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "public", "game", "models")
os.makedirs(OUT_DIR, exist_ok=True)
py_rng = random.Random(2088)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color=(0.8, 0.8, 0.8), metallic=0.0, roughness=0.5,
             coat=0.0, emission=None, emission_strength=0.0):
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
    return mat


def set_smooth_weighted(obj, angle_deg=35.0):
    mesh = obj.data
    if not isinstance(mesh, bpy.types.Mesh):
        return
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mod = obj.modifiers.new(name="EdgeSplit", type="EDGE_SPLIT")
    mod.split_angle = math.radians(angle_deg)
    mod.use_edge_angle = True
    mod.use_edge_sharp = True


def box_uv(bm, scale=0.1):
    uv_l = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_l].uv = (co.x * scale, co.y * scale)
            elif ax >= ay:
                loop[uv_l].uv = (co.y * scale, co.z * scale)
            else:
                loop[uv_l].uv = (co.x * scale, co.z * scale)


def make_obj(name, bm, mat, parent=None, smooth_angle=35.0, uv_scale=0.08, auto_uv=True, recalc_normals=True):
    if auto_uv:
        box_uv(bm, uv_scale)
    if recalc_normals:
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


def add_cyl(bm, center, r1, depth, segs=16, rot_euler=(0, 0, 0), r2=None):
    if r2 is None:
        r2 = r1
    mat = Matrix.Translation(Vector(center)) @ Euler(rot_euler).to_matrix().to_4x4()
    return bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs,
        radius1=r1, radius2=r2, depth=depth, matrix=mat
    )["verts"]


def add_strut(bm, p0, p1, thick):
    v = Vector(p1) - Vector(p0)
    if v.length < 0.05:
        return
    mid = (Vector(p0) + Vector(p1)) * 0.5
    rot = v.normalized().to_track_quat("Z", "X").to_matrix().to_4x4()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation(mid) @ rot @ Matrix.Diagonal((thick, thick, v.length, 1.0)))


def add_foliage_card(bm, center, size_w, size_h, rot_euler=(0, 0, 0), bend=0.28):
    """Curved quad card with clean 0..1 UVs so alpha-tested botanical sprays catch volumetric light!"""
    uv_l = bm.loops.layers.uv.verify()
    xf = Matrix.Translation(Vector(center)) @ Euler(rot_euler).to_matrix().to_4x4()
    hw, hh = size_w * 0.5, size_h * 0.5
    # 3x2 slightly arched sheet for rich non-flat silhouette from every angle
    pts = [
        (-hw, -bend * 0.6, -hh, 0, 0),
        (0.0,  bend * 0.4, -hh, 0.5, 0),
        ( hw, -bend * 0.6, -hh, 1, 0),
        (-hw, -bend * 0.2,  hh, 0, 1),
        (0.0,  bend * 0.9,  hh, 0.5, 1),
        ( hw, -bend * 0.2,  hh, 1, 1),
    ]
    vs = [bm.verts.new(xf @ Vector((x, y, z))) for (x, y, z, _, _) in pts]
    for (i0, i1, i2, i3) in [(0, 1, 4, 3), (1, 2, 5, 4)]:
        f = bm.faces.new((vs[i0], vs[i1], vs[i2], vs[i3]))
        for lp, idx in zip(f.loops, [i0, i1, i2, i3]):
            lp[uv_l].uv = (pts[idx][3], pts[idx][4])


def add_torus(bm, center, major_r, minor_r, maj_segs=32, min_segs=10, rot_euler=(0, 0, 0)):
    """True hollow torus ring (eliminates solid glowing pancake cylinders!)."""
    xf = Matrix.Translation(Vector(center)) @ Euler(rot_euler).to_matrix().to_4x4()
    rings = []
    for i in range(maj_segs):
        theta = (2 * math.pi * i) / maj_segs
        ct, st = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(min_segs):
            phi = (2 * math.pi * j) / min_segs
            cp, sp = math.cos(phi), math.sin(phi)
            rr = major_r + minor_r * cp
            p = xf @ Vector((ct * rr, st * rr, minor_r * sp))
            ring.append(bm.verts.new(p))
        rings.append(ring)
    for i in range(maj_segs):
        r0 = rings[i]
        r1 = rings[(i + 1) % maj_segs]
        for j in range(min_segs):
            jn = (j + 1) % min_segs
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))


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
    print(f"  [WORLD GLB] {filename:<32} {os.path.getsize(path) / 1024:7.1f} KB")


# ---------------------------------------------------------------------------
# 1. Cyberpunk × Nature Megastructures
# ---------------------------------------------------------------------------
def build_megatower_cyber():
    """Brutalist-cyberpunk arcology skyscraper with diagonal steel exoskeleton & sky-gardens."""
    clear_scene()
    root = bpy.data.objects.new("bld_skyscraper_glass", None)
    bpy.context.collection.objects.link(root)

    m_fac = make_mat("facade_glass", (0.28, 0.36, 0.48), metallic=0.62, roughness=0.22)
    m_cy = make_mat("cyber_metal", (0.20, 0.22, 0.28), metallic=0.78, roughness=0.32)
    m_moss = make_mat("terrace_moss", (0.14, 0.34, 0.16), roughness=0.88)
    m_cyan = make_mat("crown_neon", (0.18, 0.90, 1.0), emission=(0.18, 0.90, 1.0), emission_strength=6.5)
    m_red = make_mat("aviation_beacon", (1.0, 0.14, 0.10), emission=(1.0, 0.14, 0.10), emission_strength=8.0)

    bm_f, bm_m, bm_g, bm_n, bm_r = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()

    # Heavy brutalist stepped podium
    add_box(bm_m, (0, 0, 5.5), (27.5, 27.5, 11.0), bevel=0.35)
    add_box(bm_g, (0, 0, 11.3), (25.5, 25.5, 0.9))
    add_box(bm_m, (0, 14.8, 4.6), (17.0, 4.2, 0.7), bevel=0.1)

    # Tapered chamfered main core + recessed mid-level sky-garden void
    add_box(bm_f, (0, 0, 29.0), (22.0, 22.0, 36.0), bevel=0.4)
    # Recessed lush garden sky-floor!
    add_box(bm_m, (0, 0, 48.0), (16.5, 16.5, 5.2))
    add_box(bm_g, (0, 0, 46.2), (23.2, 23.2, 1.1))
    add_box(bm_f, (0, 0, 68.0), (20.2, 20.2, 34.0), bevel=0.4)
    add_box(bm_f, (0, 0, 91.5), (15.0, 15.0, 13.0), bevel=0.35)

    # External diagonal steel diagrid exoskeleton trusses on all 4 facades
    for s in [-1, 1]:
        for z0 in [11, 29, 51, 69]:
            z1 = z0 + 18.0
            add_strut(bm_m, (-11.6, s * 11.6, z0), (11.6, s * 11.6, z1), 0.72)
            add_strut(bm_m, (11.6, s * 11.6, z0), (-11.6, s * 11.6, z1), 0.72)
            add_strut(bm_m, (s * 11.6, -11.6, z0), (s * 11.6, 11.6, z1), 0.72)
            add_strut(bm_m, (s * 11.6, 11.6, z0), (s * 11.6, -11.6, z1), 0.72)
        # Corner megacolumns
        for sx in [-1, 1]:
            add_box(bm_m, (sx * 11.7, s * 11.7, 48.0), (1.45, 1.45, 76.0), bevel=0.18)
            add_box(bm_n, (sx * 12.2, s * 12.2, 48.0), (0.28, 0.28, 72.0))

    # Holographic crown ring frame + comms spire
    add_box(bm_n, (0, 0, 98.5), (15.8, 15.8, 0.75))
    add_cyl(bm_m, (0, 0, 106.5), 0.48, 16.0, segs=8, r2=0.14)
    add_box(bm_r, (0, 0, 114.8), (1.0, 1.0, 1.0), bevel=0.2)
    # Rooftop greenery deck
    add_box(bm_g, (0, 0, 85.4), (19.6, 19.6, 0.9))

    make_obj("tower_facade", bm_f, m_fac, parent=root, smooth_angle=20.0, uv_scale=0.045)
    make_obj("tower_exoskeleton", bm_m, m_cy, parent=root, smooth_angle=22.0, uv_scale=0.07)
    make_obj("tower_garden_beds", bm_g, m_moss, parent=root, smooth_angle=25.0, uv_scale=0.12)
    make_obj("tower_neon_spines", bm_n, m_cyan, parent=root)
    make_obj("tower_beacons", bm_r, m_red, parent=root)
    export_glb("bld_skyscraper_glass.glb")


def build_arcology_garden():
    """Terraced Solarpunk × Cyberpunk vertical forest skyscraper with sweeping balconies & biodome."""
    clear_scene()
    root = bpy.data.objects.new("bld_skyscraper_setback", None)
    bpy.context.collection.objects.link(root)

    m_fac = make_mat("facade_concrete", (0.50, 0.50, 0.52), roughness=0.56)
    m_trim = make_mat("cyber_metal", (0.16, 0.19, 0.24), metallic=0.72, roughness=0.34)
    m_moss = make_mat("terrace_moss", (0.16, 0.40, 0.18), roughness=0.88)
    m_glow = make_mat("crown_neon", (0.18, 0.95, 0.80), emission=(0.18, 0.95, 0.80), emission_strength=5.5)

    bm_f, bm_t, bm_g, bm_n = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    tiers = [
        (0.0, 26.0, 22.0, 18.0),
        (1.0, 22.0, 18.5, 16.0),
        (2.0, 18.0, 15.0, 15.0),
        (3.0, 14.0, 11.5, 14.0),
    ]
    z = 0.0
    for ti, w, d, h in tiers:
        yc = -ti * 1.4
        add_box(bm_f, (0, yc, z + h * 0.5), (w, d, h), bevel=0.38)
        # Overhanging cantilevered sky-garden balcony slab + moss planter rim
        add_box(bm_t, (0, yc, z + h + 0.45), (w + 1.8, d + 1.8, 0.9), bevel=0.14)
        add_box(bm_g, (0, yc, z + h + 1.05), (w + 1.1, d + 1.1, 0.55))
        add_box(bm_n, (0, yc + d * 0.5 + 0.92, z + h + 0.45), (w * 0.82, 0.22, 0.25))
        z += h + 0.9
    # Rooftop glass biodome crown
    bmesh.ops.create_icosphere(bm_t, subdivisions=2, radius=5.2, matrix=Matrix.Translation((0, -4.2, z + 0.8)) @ Matrix.Diagonal((1.0, 0.85, 0.72, 1.0)))
    # External elevator shaft + pipe core
    add_box(bm_t, (11.2, 2.0, 24.0), (3.4, 3.8, 48.0), bevel=0.18)

    make_obj("setback_facade", bm_f, m_fac, parent=root, smooth_angle=22.0, uv_scale=0.05)
    make_obj("setback_trim", bm_t, m_trim, parent=root, smooth_angle=35.0, uv_scale=0.08)
    make_obj("setback_moss", bm_g, m_moss, parent=root, smooth_angle=25.0, uv_scale=0.12)
    make_obj("setback_crown", bm_n, m_glow, parent=root)
    export_glb("bld_skyscraper_setback.glb")


def build_midrise_neon():
    """Detailed Tokyo cyberpunk midrise commercial tower with recessed arcade, balconies, pipes & rooftop gear."""
    clear_scene()
    root = bpy.data.objects.new("bld_midrise_commercial", None)
    bpy.context.collection.objects.link(root)

    m_fac = make_mat("facade_tile", (0.52, 0.44, 0.38), roughness=0.58)
    m_shop = make_mat("cyber_metal", (0.16, 0.18, 0.22), metallic=0.58, roughness=0.42)
    m_moss = make_mat("terrace_moss", (0.14, 0.36, 0.16), roughness=0.9)
    m_awn = make_mat("awning_red", (0.76, 0.12, 0.14), roughness=0.68)
    m_neon = make_mat("neon_accent", (1.0, 0.32, 0.62), emission=(1.0, 0.32, 0.62), emission_strength=4.5)

    bm_f, bm_s, bm_g, bm_a, bm_n = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    # Ground plinth + recessed entrance bay pillars
    add_box(bm_s, (0, -0.8, 2.5), (18.4, 15.2, 5.0), bevel=0.16)
    for px in [-8.4, -3.2, 3.2, 8.4]:
        add_box(bm_s, (px, 7.6, 2.5), (0.85, 1.2, 5.0), bevel=0.08)
    # Main tower
    add_box(bm_f, (0, 0, 16.5), (18.0, 16.0, 23.0), bevel=0.25)
    # Swept overhang awning with glowing edge strip
    add_box(bm_a, (0, 8.8, 4.4), (17.6, 2.6, 0.55), bevel=0.12, rot_euler=(0.08, 0, 0))
    add_box(bm_n, (0, 10.05, 4.3), (17.2, 0.22, 0.18))
    # 3D balcony slabs + moss boxes every 2nd floor
    for rz in [8.5, 13.0, 17.5, 22.0]:
        add_box(bm_s, (0, 8.35, rz), (15.6, 1.15, 0.35), bevel=0.05)
        add_box(bm_g, (0, 8.65, rz + 0.38), (13.8, 0.55, 0.42))
        for ax in [-5.8, 5.8]:
            add_box(bm_s, (ax, 8.15, rz + 0.8), (1.3, 0.6, 0.85), bevel=0.05)
    # Vertical steel utility conduit pipes along sides
    for px in [-9.2, 9.2]:
        add_cyl(bm_s, (px, 4.2, 16.5), 0.22, 24.0, segs=8)
        add_cyl(bm_s, (px, -4.2, 16.5), 0.18, 24.0, segs=8)
    # Rooftop water tower, comms dish, HVAC & garden
    add_box(bm_s, (0, 0, 28.5), (18.8, 16.8, 1.0))
    add_box(bm_g, (0, 2.5, 29.2), (14.5, 6.2, 0.5))
    add_cyl(bm_s, (5.0, -3.5, 31.8), 2.1, 4.2, segs=14)
    add_box(bm_s, (-4.5, -3.2, 30.8), (4.4, 3.6, 3.4), bevel=0.12)
    add_cyl(bm_s, (-1.2, -5.0, 32.5), 0.18, 7.5, segs=8)
    add_box(bm_n, (0, 8.35, 28.5), (18.6, 0.24, 0.28))

    make_obj("midrise_facade", bm_f, m_fac, parent=root, smooth_angle=20.0, uv_scale=0.075)
    make_obj("midrise_shop", bm_s, m_shop, parent=root, smooth_angle=22.0, uv_scale=0.1)
    make_obj("midrise_moss", bm_g, m_moss, parent=root, smooth_angle=25.0, uv_scale=0.15)
    make_obj("midrise_awning", bm_a, m_awn, parent=root, smooth_angle=25.0)
    make_obj("midrise_neon", bm_n, m_neon, parent=root)
    export_glb("bld_midrise_commercial.glb")


def build_corner_flagship():
    """Curved Shibuya Nexus Flagship Tower with twin wrap LED screens, rooftop helipad & sky-halo."""
    clear_scene()
    root = bpy.data.objects.new("bld_corner_flagship", None)
    bpy.context.collection.objects.link(root)

    m_fac = make_mat("facade_arcade", (0.20, 0.22, 0.30), metallic=0.52, roughness=0.32)
    m_scr = make_mat("flagship_screen", (0.95, 0.95, 1.0), emission=(0.85, 0.92, 1.0), emission_strength=2.0)
    m_trim = make_mat("cyber_metal", (0.14, 0.16, 0.22), metallic=0.85, roughness=0.25)
    m_neon = make_mat("neon_ring", (1.0, 0.22, 0.62), emission=(1.0, 0.22, 0.62), emission_strength=7.0)
    m_moss = make_mat("terrace_moss", (0.14, 0.42, 0.20), roughness=0.88)

    bm_f, bm_t, bm_n, bm_g = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    add_box(bm_f, (0, -2.5, 19.0), (21.0, 18.0, 38.0), bevel=0.4)
    add_cyl(bm_f, (0, 6.2, 22.5), 8.4, 45.0, segs=28)
    # Trim bands cleanly ABOVE & BELOW the curved SHIBUYA SKY screen (z=10.5..25.5 stays 100% unobstructed!)
    for hz in [6.5, 26.8, 36.2, 44.5]:
        add_cyl(bm_t, (0, 6.2, hz), 8.9, 0.85, segs=28)
    # True hollow glowing neon halo rings (no solid pink pancake caps!)
    add_torus(bm_n, (0, 6.2, 45.2), 8.85, 0.34, 32, 10)
    add_torus(bm_n, (0, 6.2, 7.3), 8.95, 0.28, 32, 10)
    # Floating cantilevered crown garden deck + hollow sky-halo ring
    add_cyl(bm_g, (0, 6.2, 45.6), 7.8, 0.5, segs=24)
    add_torus(bm_n, (0, 6.2, 51.0), 6.2, 0.30, 32, 10)
    for px in [-5.8, 5.8]:
        add_strut(bm_t, (px, 6.2, 45.2), (px * 0.9, 6.2, 51.0), 0.45)

    # Curved front LED billboard panel with exact OUTWARD winding & upright left-to-right UVs!
    bm_s = bmesh.new()
    segs = 20
    r = 8.92
    z0, z1 = 10.5, 25.5
    uv_l = bm_s.loops.layers.uv.verify()
    vb, vt = [], []
    for i in range(segs + 1):
        t = i / segs
        ang = math.radians(30 + 120 * t)  # viewer at +Y looking -Y: 30deg (+X) = LEFT, 150deg (-X) = RIGHT!
        x = math.cos(ang) * r
        y = 6.2 + math.sin(ang) * r
        vb.append(bm_s.verts.new((x, y, z0)))
        vt.append(bm_s.verts.new((x, y, z1)))
    for i in range(segs):
        # Cross(vb[i+1]-vb[i], vt[i+1]-vb[i+1]) = tangent(-X) x up(+Z) = OUTWARD(+Y)!
        f = bm_s.faces.new((vb[i], vb[i + 1], vt[i + 1], vt[i]))
        t0, t1 = i / segs, (i + 1) / segs
        f.loops[0][uv_l].uv = (t0, 0.0)
        f.loops[1][uv_l].uv = (t1, 0.0)
        f.loops[2][uv_l].uv = (t1, 1.0)
        f.loops[3][uv_l].uv = (t0, 1.0)

    make_obj("flagship_body", bm_f, m_fac, parent=root, smooth_angle=50.0, uv_scale=0.055)
    make_obj("flagship_trim", bm_t, m_trim, parent=root, smooth_angle=45.0, uv_scale=0.1)
    make_obj("flagship_neon", bm_n, m_neon, parent=root, smooth_angle=52.0)
    make_obj("flagship_moss", bm_g, m_moss, parent=root, smooth_angle=35.0)
    make_obj("flagship_screen", bm_s, m_scr, parent=root, smooth_angle=55.0, auto_uv=False, recalc_normals=False)
    export_glb("bld_corner_flagship.glb")


def build_skybridge():
    """Arched steel-and-glass cyber skybridge spanning boulevards between megatowers."""
    clear_scene()
    root = bpy.data.objects.new("bld_skybridge", None)
    bpy.context.collection.objects.link(root)

    m_st = make_mat("cyber_metal", (0.20, 0.22, 0.28), metallic=0.82, roughness=0.30)
    m_gl = make_mat("bridge_glass", (0.14, 0.34, 0.48), metallic=0.45, roughness=0.08)
    m_ne = make_mat("bridge_neon", (0.18, 0.92, 1.0), emission=(0.18, 0.92, 1.0), emission_strength=6.0)
    m_ms = make_mat("terrace_moss", (0.14, 0.38, 0.16), roughness=0.9)

    bm_s, bm_g, bm_n, bm_m = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    span = 52.0
    add_box(bm_s, (0, 0, 0.0), (span, 6.2, 1.1), bevel=0.12)
    add_box(bm_s, (0, 0, 4.4), (span, 6.6, 0.8), bevel=0.1)
    add_box(bm_g, (0, 0, 2.2), (span - 2, 5.4, 3.6))
    for sy in [-3.15, 3.15]:
        add_box(bm_n, (0, sy, 0.15), (span, 0.24, 0.24))
        add_box(bm_n, (0, sy, 4.25), (span, 0.24, 0.24))
        add_box(bm_m, (0, sy * 0.98, 4.95), (span * 0.72, 0.8, 0.45))
        # Structural arch trusses spanning underside
        segs = 10
        for i in range(segs):
            t0 = (i / segs) - 0.5
            t1 = ((i + 1) / segs) - 0.5
            x0, x1 = t0 * span, t1 * span
            z0 = -6.5 * (t0 * 2) ** 2 + 2.2
            z1 = -6.5 * (t1 * 2) ** 2 + 2.2
            add_strut(bm_s, (x0, sy, z0), (x1, sy, z1), 0.55)
            add_strut(bm_s, (x0, sy, 0.0), (x0, sy, z0), 0.35)
    make_obj("skybridge_frame", bm_s, m_st, parent=root, smooth_angle=25.0)
    make_obj("skybridge_glass", bm_g, m_gl, parent=root, smooth_angle=25.0)
    make_obj("skybridge_neon", bm_n, m_ne, parent=root)
    make_obj("skybridge_moss", bm_m, m_ms, parent=root)
    export_glb("bld_skybridge.glb")


def build_waterfall_tower():
    """Monumental Verdant Cascade Megastructure with bronze spillways & mossy cliff buttresses."""
    clear_scene()
    root = bpy.data.objects.new("bld_waterfall_tower", None)
    bpy.context.collection.objects.link(root)

    m_rk = make_mat("moss_rock", (0.24, 0.28, 0.26), roughness=0.82)
    m_cy = make_mat("cyber_metal", (0.14, 0.16, 0.22), metallic=0.78, roughness=0.30)
    m_ms = make_mat("terrace_moss", (0.14, 0.42, 0.18), roughness=0.88)
    m_ne = make_mat("emerald_core", (0.12, 0.96, 0.78), emission=(0.12, 0.96, 0.78), emission_strength=6.5)

    bm_r, bm_c, bm_m, bm_n = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    # Colossal stepped dark brutalist core flanked by mossy basalt monolith fins
    add_box(bm_c, (0, -6.0, 48.0), (42.0, 26.0, 96.0), bevel=0.8)
    add_box(bm_r, (-20.0, -2.0, 40.0), (14.0, 28.0, 80.0), bevel=1.2)
    add_box(bm_r, ( 20.0, -2.0, 36.0), (14.0, 28.0, 72.0), bevel=1.2)
    # Tiered cantilevered spillway ledges projecting forward (+Y) where TSL waterfalls cascade!
    for (zw, ww, py) in [(26.0, 26.0, 12.0), (54.0, 22.0, 10.5), (78.0, 18.0, 9.5)]:
        add_box(bm_c, (0, py * 0.5, zw), (ww + 4.0, py + 8.0, 3.2), bevel=0.3)
        add_box(bm_m, (0, py * 0.4, zw + 1.8), (ww + 2.5, py + 5.0, 1.1))
        add_box(bm_n, (0, py + 3.8, zw - 0.8), (ww, 0.45, 0.45))
    # Crown spire & glowing hollow energy halo
    add_cyl(bm_c, (0, -6.0, 106.0), 6.0, 22.0, segs=12, r2=1.2)
    add_torus(bm_n, (0, -6.0, 96.5), 16.0, 0.62, 32, 10)

    make_obj("cascade_rock", bm_r, m_rk, parent=root, smooth_angle=35.0, uv_scale=0.04)
    make_obj("cascade_core", bm_c, m_cy, parent=root, smooth_angle=22.0, uv_scale=0.05)
    make_obj("cascade_moss", bm_m, m_ms, parent=root, smooth_angle=28.0)
    make_obj("cascade_neon", bm_n, m_ne, parent=root)
    export_glb("bld_waterfall_tower.glb")


# ---------------------------------------------------------------------------
# 2. Natural Landscapes: Mountain Amphitheater, Mossy Boulders, Cyber-Arch Bridge
# ---------------------------------------------------------------------------
def build_mountain_ridge():
    """Sculpted high-resolution ridged karst/volcanic mountain range with dramatic cliff spires."""
    clear_scene()
    root = bpy.data.objects.new("env_mountain_ridge", None)
    bpy.context.collection.objects.link(root)

    m_rk = make_mat("moss_rock", (0.28, 0.30, 0.32), roughness=0.84)
    bm = bmesh.new()
    nx, ny = 40, 24
    W, D = 270.0, 170.0
    verts = []
    for iy in range(ny):
        row = []
        v = iy / (ny - 1)
        for ix in range(nx):
            u = ix / (nx - 1)
            x = (u - 0.5) * W
            y = (v - 0.5) * D
            edge_fade = math.sin(u * math.pi) ** 0.72 * math.sin(v * math.pi) ** 0.82
            p1 = math.exp(-((u - 0.24) ** 2 / 0.026 + (v - 0.50) ** 2 / 0.12))
            p2 = math.exp(-((u - 0.76) ** 2 / 0.030 + (v - 0.45) ** 2 / 0.13))
            p3 = math.exp(-((u - 0.50) ** 2 / 0.048 + (v - 0.68) ** 2 / 0.11)) * 0.82
            # Multi-octave ridged volcanic crags (sharp natural peaks, never blurry blobs!)
            ridge1 = 1.0 - abs(math.sin(x * 0.045 + y * 0.032))
            ridge2 = 1.0 - abs(math.sin(x * 0.11 - y * 0.095 + 1.2))
            ridge3 = 1.0 - abs(math.cos(x * 0.22 + y * 0.18))
            crag = ridge1 * 0.16 + ridge2 * 0.09 + ridge3 * 0.04
            h = max(0.0, (p1 * 1.18 + p2 * 1.02 + p3 + crag) * 168.0 * edge_fade)
            if h > 8.0:
                # Subtle volcanic basalt strata steps
                h = h * 0.86 + math.floor(h / 14.0) * 14.0 * 0.14
            row.append(bm.verts.new((x, y, h - 1.5)))
        verts.append(row)
    for iy in range(ny - 1):
        for ix in range(nx - 1):
            bm.faces.new((verts[iy][ix], verts[iy][ix + 1], verts[iy + 1][ix + 1], verts[iy + 1][ix]))
    make_obj("mountain_mesh", bm, m_rk, parent=root, smooth_angle=34.0, uv_scale=0.022)
    export_glb("env_mountain_ridge.glb")


def build_rock_cluster():
    clear_scene()
    root = bpy.data.objects.new("env_rock_cluster", None)
    bpy.context.collection.objects.link(root)
    m_rk = make_mat("moss_rock", (0.28, 0.30, 0.30), roughness=0.86)
    bm = bmesh.new()
    specs = [((0, 0, 1.0), (2.4, 2.0, 1.4)), ((1.8, 0.9, 0.65), (1.3, 1.2, 0.95)), ((-1.6, 0.7, 0.8), (1.5, 1.3, 1.1))]
    for (c, sc) in specs:
        ret = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0, matrix=Matrix.Translation(c) @ Matrix.Diagonal((*sc, 1.0)))
        for i, v in enumerate(ret["verts"]):
            j = 0.88 + 0.20 * math.sin(v.co.x * 1.9 + i * 0.1) * math.cos(v.co.y * 1.7)
            v.co.x *= j
            v.co.y *= j
            if v.co.z < 0:
                v.co.z *= 0.25
    make_obj("rock_boulders", bm, m_rk, parent=root, smooth_angle=68.0, uv_scale=0.22)
    export_glb("env_rock_cluster.glb")


def build_arch_bridge():
    """Ornate vermilion & brushed-titanium Japanese arched footbridge spanning Sakura River."""
    clear_scene()
    root = bpy.data.objects.new("prop_arch_bridge", None)
    bpy.context.collection.objects.link(root)

    m_ver = make_mat("torii_vermilion", (0.86, 0.14, 0.08), roughness=0.35, coat=0.5)
    m_dk = make_mat("cyber_metal", (0.18, 0.20, 0.25), metallic=0.72, roughness=0.38)
    m_gl = make_mat("lantern_amber", (1.0, 0.78, 0.35), emission=(1.0, 0.74, 0.28), emission_strength=6.5)

    bm_v, bm_d, bm_g = bmesh.new(), bmesh.new(), bmesh.new()
    segs = 14
    span = 22.0
    width = 5.4
    for i in range(segs):
        t0, t1 = i / segs, (i + 1) / segs
        x0, x1 = (t0 - 0.5) * span, (t1 - 0.5) * span
        z0, z1 = math.sin(t0 * math.pi) * 2.4, math.sin(t1 * math.pi) * 2.4
        xm, zm = (x0 + x1) * 0.5, (z0 + z1) * 0.5
        ang = math.atan2(z1 - z0, x1 - x0)
        seg_l = math.hypot(x1 - x0, z1 - z0) + 0.08
        add_box(bm_d, (xm, 0, zm), (seg_l, width, 0.42), bevel=0.05, rot_euler=(0, -ang, 0))
        for sy in [-width * 0.5 + 0.18, width * 0.5 - 0.18]:
            add_box(bm_v, (xm, sy, zm + 0.98), (seg_l, 0.22, 0.20), rot_euler=(0, -ang, 0))
            add_box(bm_v, (xm, sy, zm + 0.52), (seg_l, 0.16, 0.12), rot_euler=(0, -ang, 0))
    for px in [-span * 0.48, -span * 0.24, 0.0, span * 0.24, span * 0.48]:
        t = (px / span) + 0.5
        pz = math.sin(t * math.pi) * 2.4
        for sy in [-width * 0.5 + 0.18, width * 0.5 - 0.18]:
            add_box(bm_v, (px, sy, pz + 0.65), (0.34, 0.34, 1.4), bevel=0.04)
            add_box(bm_g, (px, sy, pz + 1.48), (0.28, 0.28, 0.32), bevel=0.06)

    make_obj("bridge_red", bm_v, m_ver, parent=root, smooth_angle=35.0)
    make_obj("bridge_deck", bm_d, m_dk, parent=root, smooth_angle=30.0)
    make_obj("bridge_lanterns", bm_g, m_gl, parent=root)
    export_glb("prop_arch_bridge.glb")


# ---------------------------------------------------------------------------
# 3. Botanical Alpha-Card Trees, Ferns & Bamboo (ZERO Lollipop Spheres!)
# ---------------------------------------------------------------------------
def build_botanical_tree(filename, kind):
    clear_scene()
    root = bpy.data.objects.new(f"prop_tree_{kind}", None)
    bpy.context.collection.objects.link(root)

    m_bark = make_mat("tree_bark", (0.28, 0.20, 0.16), roughness=0.92)
    m_leaf = make_mat(f"leaf_{kind}", (0.98, 0.98, 0.98), roughness=0.68)

    bm_t, bm_l = bmesh.new(), bmesh.new()
    h = 4.6 if kind == "sakura" else (6.0 if kind == "ginkgo" else 6.8)
    # Flared gnarled root buttresses
    add_cyl(bm_t, (0, 0, h * 0.45), 0.36 if kind != "banyan" else 0.62, h * 0.95, segs=10, r2=0.18 if kind != "banyan" else 0.34)
    for ri in range(5):
        ra = ri * (2 * math.pi / 5) + 0.2
        add_strut(bm_t, (math.cos(ra) * 0.72, math.sin(ra) * 0.72, -0.05), (0, 0, 1.35), 0.20 if kind != "banyan" else 0.32)

    # Organic primary & secondary branching scaffold
    branch_tips = []
    n_prim = 6 if kind != "ginkgo" else 7
    for bi in range(n_prim):
        ba = (2 * math.pi * bi) / n_prim + py_rng.uniform(-0.22, 0.22)
        z0 = h * py_rng.uniform(0.55, 0.85)
        spread = (2.6 if kind == "sakura" else (1.7 if kind == "ginkgo" else 3.4)) * py_rng.uniform(0.8, 1.18)
        z1 = z0 + (1.6 if kind == "sakura" else (2.8 if kind == "ginkgo" else 2.2)) * py_rng.uniform(0.85, 1.2)
        p0 = (0, 0, z0)
        p1 = (math.cos(ba) * spread, math.sin(ba) * spread, z1)
        add_strut(bm_t, p0, p1, 0.16 if kind != "banyan" else 0.24)
        branch_tips.append(p1)
        # Secondary forked limbs
        for sj in [-0.55, 0.55]:
            sa = ba + sj + py_rng.uniform(-0.15, 0.15)
            p2 = (p1[0] + math.cos(sa) * 1.15, p1[1] + math.sin(sa) * 1.15, p1[2] + py_rng.uniform(0.5, 1.25))
            add_strut(bm_t, p1, p2, 0.09)
            branch_tips.append(p2)
    branch_tips.append((0, 0, h + (1.4 if kind != "ginkgo" else 2.8)))

    # Attach richer overlapping curved alpha-tested foliage cards at every branch cluster!
    card_sz = 2.85 if kind == "sakura" else (2.45 if kind == "ginkgo" else 3.65)
    for tip in branch_tips:
        for k in range(4):
            ox = py_rng.uniform(-0.55, 0.55)
            oy = py_rng.uniform(-0.55, 0.55)
            oz = py_rng.uniform(-0.35, 0.45)
            rx = py_rng.uniform(-0.48, 0.48)
            ry = py_rng.uniform(-0.35, 0.35)
            rz = k * (math.pi / 3) + py_rng.uniform(-0.25, 0.25)
            s = card_sz * py_rng.uniform(0.82, 1.22)
            add_foliage_card(bm_l, (tip[0] + ox, tip[1] + oy, tip[2] + oz), s, s * 0.92, (rx, ry, rz), bend=0.38)

    make_obj("tree_trunk", bm_t, m_bark, parent=root, smooth_angle=45.0, uv_scale=0.35)
    make_obj("tree_leaves", bm_l, m_leaf, parent=root, smooth_angle=65.0, auto_uv=False)
    export_glb(filename)


def build_fern_cluster():
    clear_scene()
    root = bpy.data.objects.new("prop_bush_fern", None)
    bpy.context.collection.objects.link(root)
    m_fern = make_mat("leaf_fern", (0.95, 0.98, 0.95), roughness=0.7)
    bm = bmesh.new()
    for i in range(10):
        ang = (2 * math.pi * i) / 10 + py_rng.uniform(-0.2, 0.2)
        tilt = py_rng.uniform(0.42, 0.98)
        cx = math.cos(ang) * 0.42
        cy = math.sin(ang) * 0.42
        add_foliage_card(bm, (cx, cy, 0.62), 0.95, 1.55, (tilt, 0, ang - math.pi * 0.5), bend=0.28)
    make_obj("fern_fronds", bm, m_fern, parent=root, smooth_angle=65.0, auto_uv=False)
    export_glb("prop_bush_fern.glb")


def build_bamboo_cluster():
    clear_scene()
    root = bpy.data.objects.new("prop_bamboo_cluster", None)
    bpy.context.collection.objects.link(root)
    m_culm = make_mat("bark_bamboo", (0.28, 0.62, 0.24), roughness=0.45)
    m_leaf = make_mat("leaf_banyan", (0.95, 0.98, 0.95), roughness=0.7)
    bm_c, bm_l = bmesh.new(), bmesh.new()
    for i in range(7):
        ox = py_rng.uniform(-1.1, 1.1)
        oy = py_rng.uniform(-1.1, 1.1)
        bh = py_rng.uniform(5.8, 9.6)
        tx = py_rng.uniform(-0.08, 0.08)
        ty = py_rng.uniform(-0.08, 0.08)
        add_cyl(bm_c, (ox, oy, bh * 0.5), 0.085, bh, segs=8, rot_euler=(tx, ty, 0), r2=0.045)
        for zf in [0.68, 0.85, 0.98]:
            add_foliage_card(bm_l, (ox + ty * bh * zf, oy - tx * bh * zf, bh * zf), 1.8, 1.6,
                             (py_rng.uniform(-0.4, 0.4), 0, py_rng.uniform(0, 6.28)), bend=0.25)
    make_obj("bamboo_culms", bm_c, m_culm, parent=root, smooth_angle=45.0, uv_scale=0.5)
    make_obj("bamboo_leaves", bm_l, m_leaf, parent=root, smooth_angle=65.0, auto_uv=False)
    export_glb("prop_bamboo_cluster.glb")


# ---------------------------------------------------------------------------
# 4. Upgraded Landmarks & Street Props
# ---------------------------------------------------------------------------
def build_torii_cyber():
    clear_scene()
    root = bpy.data.objects.new("landmark_torii_gate", None)
    bpy.context.collection.objects.link(root)

    m_ver = make_mat("torii_vermilion", (0.86, 0.12, 0.06), roughness=0.34, coat=0.55)
    m_blk = make_mat("torii_black", (0.05, 0.06, 0.08), roughness=0.45)
    m_gld = make_mat("torii_gold", (0.96, 0.78, 0.24), metallic=0.92, roughness=0.20)
    m_cyn = make_mat("torii_neon", (0.12, 0.94, 1.0), emission=(0.12, 0.94, 1.0), emission_strength=6.5)

    bm_v, bm_b, bm_g, bm_c = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    for sx in [-7.4, 7.4]:
        add_cyl(bm_b, (sx, 0, 1.0), 0.86, 2.0, segs=16)
        add_cyl(bm_v, (sx, 0, 6.4), 0.66, 10.8, segs=18, r2=0.52)
        add_cyl(bm_c, (sx, 0, 2.1), 0.72, 0.18, segs=16)
        add_cyl(bm_c, (sx, 0, 8.2), 0.59, 0.16, segs=16)
    add_box(bm_v, (0, 0, 8.7), (20.2, 0.68, 0.88), bevel=0.08)
    add_box(bm_b, (0, 0, 10.0), (1.45, 0.56, 2.0), bevel=0.06)
    add_box(bm_g, (0, 0.30, 10.0), (0.88, 0.12, 1.38), bevel=0.03)
    add_box(bm_v, (0, 0, 11.2), (23.0, 1.25, 1.02), bevel=0.1)
    add_box(bm_b, (0, 0, 11.9), (24.2, 1.56, 0.62), bevel=0.08)
    add_box(bm_c, (0, 0.72, 11.2), (21.6, 0.10, 0.12))
    add_box(bm_c, (0, -0.72, 11.2), (21.6, 0.10, 0.12))
    for sx in [-1, 1]:
        add_box(bm_b, (sx * 12.6, 0, 12.25), (2.9, 1.62, 0.66), bevel=0.08, rot_euler=(0, -sx * 0.28, 0))
    make_obj("torii_red", bm_v, m_ver, parent=root, smooth_angle=45.0)
    make_obj("torii_black", bm_b, m_blk, parent=root, smooth_angle=35.0)
    make_obj("torii_gold", bm_g, m_gld, parent=root, smooth_angle=35.0)
    make_obj("torii_neon", bm_c, m_cyn, parent=root)
    export_glb("landmark_torii_gate.glb")


def build_tokyo_tower_cyber():
    clear_scene()
    root = bpy.data.objects.new("landmark_tokyo_tower", None)
    bpy.context.collection.objects.link(root)

    m_red = make_mat("tower_red", (0.90, 0.16, 0.08), metallic=0.38, roughness=0.40, emission=(0.95, 0.18, 0.08), emission_strength=0.75)
    m_wht = make_mat("tower_white", (0.92, 0.94, 0.96), metallic=0.38, roughness=0.36)
    m_dk = make_mat("tower_deck_glass", (1.0, 0.80, 0.44), emission=(1.0, 0.78, 0.40), emission_strength=1.8)
    m_cy = make_mat("crown_neon", (0.18, 0.94, 1.0), emission=(0.18, 0.94, 1.0), emission_strength=5.5)

    bm_r, bm_w, bm_d, bm_c = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    def leg_r(z):
        t = z / 140.0
        return 26.0 * ((1.0 - t * 0.86) ** 1.65) + 1.8
    levels = [0, 18, 36, 54, 70, 86, 102, 118, 136]
    for li in range(len(levels) - 1):
        z0, z1 = levels[li], levels[li + 1]
        r0, r1 = leg_r(z0), leg_r(z1)
        bm = bm_r if (li % 2 == 0) else bm_w
        c0 = [(r0, r0, z0), (-r0, r0, z0), (-r0, -r0, z0), (r0, -r0, z0)]
        c1 = [(r1, r1, z1), (-r1, r1, z1), (-r1, -r1, z1), (r1, -r1, z1)]
        th = max(0.55, 1.72 - li * 0.13)
        for ci in range(4):
            cn = (ci + 1) % 4
            add_strut(bm, c0[ci], c1[ci], th)
            add_strut(bm, c1[ci], c1[cn], th * 0.72)
            add_strut(bm, c0[ci], c1[cn], th * 0.46)
            add_strut(bm, c0[cn], c1[ci], th * 0.46)
    add_box(bm_w, (0, 0, 5.2), (26.5, 26.5, 10.4), bevel=0.5)
    add_box(bm_w, (0, 0, 68.0), (21.5, 21.5, 7.6), bevel=0.45)
    add_box(bm_d, (0, 0, 68.2), (22.2, 22.2, 3.8), bevel=0.25)
    add_torus(bm_c, (0, 0, 72.2), 14.5, 0.34, 32, 10)
    add_box(bm_w, (0, 0, 116.0), (11.2, 11.2, 5.8), bevel=0.35)
    add_box(bm_d, (0, 0, 116.0), (11.8, 11.8, 2.9), bevel=0.2)
    add_torus(bm_c, (0, 0, 119.2), 8.2, 0.28, 28, 10)
    add_cyl(bm_w, (0, 0, 150.0), 1.45, 32.0, segs=12, r2=0.35)
    add_box(bm_c, (0, 0, 166.5), (1.6, 1.6, 1.6), bevel=0.3)

    make_obj("tower_red", bm_r, m_red, parent=root)
    make_obj("tower_white", bm_w, m_wht, parent=root)
    make_obj("tower_decks", bm_d, m_dk, parent=root)
    make_obj("tower_halo", bm_c, m_cy, parent=root)
    export_glb("landmark_tokyo_tower.glb")


def build_highway_gantry():
    """Heavy box-truss Shuto Expressway gantry with RIGHT-SIDE-UP left-to-right UVs."""
    clear_scene()
    root = bpy.data.objects.new("landmark_highway_gantry", None)
    bpy.context.collection.objects.link(root)
    m_st = make_mat("cyber_metal", (0.44, 0.48, 0.54), metallic=0.78, roughness=0.36)
    m_sg = make_mat("gantry_sign", (0.0, 0.42, 0.24), roughness=0.35)
    bm_s = bmesh.new()
    span, h = 16.6, 7.2
    for sx in [-span * 0.5, span * 0.5]:
        add_cyl(bm_s, (sx, 0, h * 0.5), 0.34, h, segs=14)
        add_box(bm_s, (sx, 0, 0.45), (1.1, 1.1, 0.9), bevel=0.08)
    add_box(bm_s, (0, 0, h - 0.32), (span + 0.8, 0.52, 0.48), bevel=0.05)
    add_box(bm_s, (0, 0, h + 0.58), (span + 0.8, 0.52, 0.38), bevel=0.05)
    for ix in range(-7, 8, 2):
        add_box(bm_s, (ix, 0, h + 0.12), (0.16, 0.16, 0.96))
    # Heavy box-truss Shuto Expressway gantry with sign panels cleanly OUTSIDE truss bars (zero z-fighting!)
    bm_p = bmesh.new()
    uv_l = bm_p.loops.layers.uv.verify()
    pw, ph, py, pz = 9.8, 3.1, 0.62, h - 0.15
    for side in [-1, 1]:
        yy = side * py
        if side < 0:
            # Facing -Y in Blender (+Z in Three.js, facing approaching northbound driver!)
            v = [bm_p.verts.new((-pw * 0.5, yy, pz - ph * 0.5)), bm_p.verts.new((pw * 0.5, yy, pz - ph * 0.5)),
                 bm_p.verts.new((pw * 0.5, yy, pz + ph * 0.5)), bm_p.verts.new((-pw * 0.5, yy, pz + ph * 0.5))]
        else:
            # Facing +Y in Blender (-Z in Three.js, facing approaching southbound driver!)
            v = [bm_p.verts.new((pw * 0.5, yy, pz - ph * 0.5)), bm_p.verts.new((-pw * 0.5, yy, pz - ph * 0.5)),
                 bm_p.verts.new((-pw * 0.5, yy, pz + ph * 0.5)), bm_p.verts.new((pw * 0.5, yy, pz + ph * 0.5))]
        f = bm_p.faces.new(v)
        f.loops[0][uv_l].uv = (0, 0)
        f.loops[1][uv_l].uv = (1, 0)
        f.loops[2][uv_l].uv = (1, 1)
        f.loops[3][uv_l].uv = (0, 1)
    make_obj("gantry_frame", bm_s, m_st, parent=root)
    make_obj("gantry_panel", bm_p, m_sg, parent=root, smooth_angle=15.0, auto_uv=False, recalc_normals=False)
    export_glb("landmark_highway_gantry.glb")


def build_vending_cyber():
    """Cyberpunk armored Japanese vending kiosk with awning canopy, bevels & lit display."""
    clear_scene()
    root = bpy.data.objects.new("prop_vending_machine", None)
    bpy.context.collection.objects.link(root)
    m_bod = make_mat("cyber_metal", (0.16, 0.19, 0.26), metallic=0.68, roughness=0.30)
    m_fr = make_mat("vm_front", (0.95, 0.97, 1.0), emission=(0.88, 0.94, 1.0), emission_strength=1.4)
    m_ac = make_mat("neon_accent", (0.12, 0.92, 1.0), emission=(0.12, 0.92, 1.0), emission_strength=5.5)
    bm_b, bm_f, bm_a = bmesh.new(), bmesh.new(), bmesh.new()
    add_box(bm_b, (0, 0, 1.02), (1.16, 0.78, 2.04), bevel=0.06)
    add_box(bm_b, (0, 0.18, 2.12), (1.28, 1.12, 0.12), bevel=0.03)
    add_box(bm_a, (0, 0.70, 2.10), (1.22, 0.08, 0.06))
    for sx in [-0.56, 0.56]:
        add_box(bm_a, (sx, 0.39, 1.02), (0.04, 0.05, 1.88))
    uv_l = bm_f.loops.layers.uv.verify()
    v = [bm_f.verts.new((-0.50, 0.40, 0.10)), bm_f.verts.new((0.50, 0.40, 0.10)),
         bm_f.verts.new((0.50, 0.40, 1.94)), bm_f.verts.new((-0.50, 0.40, 1.94))]
    f = bm_f.faces.new(v)
    f.loops[0][uv_l].uv = (0, 0)
    f.loops[1][uv_l].uv = (1, 0)
    f.loops[2][uv_l].uv = (1, 1)
    f.loops[3][uv_l].uv = (0, 1)
    make_obj("vm_body", bm_b, m_bod, parent=root, smooth_angle=35.0)
    make_obj("vm_front", bm_f, m_fr, parent=root, smooth_angle=15.0, auto_uv=False, recalc_normals=False)
    make_obj("vm_neon", bm_a, m_ac, parent=root)
    export_glb("prop_vending_machine.glb")


def build_traffic_light_cyber():
    """Sleek cantilevered Japanese cyber-traffic signal with hood visors & pedestrian beacon."""
    clear_scene()
    root = bpy.data.objects.new("prop_traffic_light", None)
    bpy.context.collection.objects.link(root)
    m_p = make_mat("cyber_metal", (0.28, 0.32, 0.38), metallic=0.80, roughness=0.34)
    m_box = make_mat("signal_housing", (0.12, 0.14, 0.18), metallic=0.5, roughness=0.42)
    m_r = make_mat("signal_red", (1.0, 0.12, 0.10), emission=(1.0, 0.12, 0.10), emission_strength=6.5)
    m_y = make_mat("signal_amber", (1.0, 0.72, 0.10), emission=(1.0, 0.72, 0.10), emission_strength=2.5)
    m_g = make_mat("signal_green", (0.10, 0.95, 0.56), emission=(0.10, 0.95, 0.56), emission_strength=6.5)
    bm_p, bm_b = bmesh.new(), bmesh.new()
    add_cyl(bm_p, (0, 0, 0.4), 0.24, 0.8, segs=12, r2=0.18)
    add_cyl(bm_p, (0, 0, 3.2), 0.14, 5.8, segs=12, r2=0.10)
    add_strut(bm_p, (0, 0, 5.1), (1.3, 0, 5.8), 0.08)
    add_box(bm_p, (2.3, 0, 5.8), (4.8, 0.16, 0.16), bevel=0.03)
    add_box(bm_b, (3.6, -0.20, 5.65), (1.42, 0.36, 0.50), bevel=0.08)
    # Pedestrian sub-signal box on lower pole
    add_box(bm_b, (0.36, -0.18, 3.4), (0.36, 0.24, 0.62), bevel=0.05)
    bm_r, bm_y, bm_g = bmesh.new(), bmesh.new(), bmesh.new()
    for (bm, lx) in [(bm_r, 4.02), (bm_y, 3.60), (bm_g, 3.18)]:
        add_cyl(bm, (lx, -0.39, 5.65), 0.135, 0.07, segs=16, rot_euler=(math.pi * 0.5, 0, 0))
        # Protective visor hood
        add_box(bm_b, (lx, -0.45, 5.79), (0.30, 0.18, 0.04), bevel=0.01)
    add_box(bm_r, (0.36, -0.31, 3.55), (0.18, 0.04, 0.18))
    add_box(bm_g, (0.36, -0.31, 3.25), (0.18, 0.04, 0.18))
    make_obj("signal_pole", bm_p, m_p, parent=root)
    make_obj("signal_box", bm_b, m_box, parent=root)
    make_obj("lens_red", bm_r, m_r, parent=root)
    make_obj("lens_amber", bm_y, m_y, parent=root)
    make_obj("lens_green", bm_g, m_g, parent=root)
    export_glb("prop_traffic_light.glb")


def build_cyber_bench():
    """Sculpted Japanese timber-and-concrete cyber planter bench with cyan underglow."""
    clear_scene()
    root = bpy.data.objects.new("prop_cyber_bench", None)
    bpy.context.collection.objects.link(root)
    m_st = make_mat("bench_concrete", (0.42, 0.44, 0.48), roughness=0.72)
    m_wd = make_mat("bench_wood", (0.46, 0.28, 0.16), roughness=0.62)
    m_ms = make_mat("terrace_moss", (0.16, 0.42, 0.18), roughness=0.88)
    m_ne = make_mat("bench_neon", (0.14, 0.92, 1.0), emission=(0.14, 0.92, 1.0), emission_strength=4.5)
    bm_s, bm_w, bm_m, bm_n = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    add_box(bm_s, (0, 0, 0.24), (3.4, 0.92, 0.48), bevel=0.06)
    add_box(bm_w, (-0.35, 0.12, 0.50), (2.2, 0.62, 0.08), bevel=0.02)
    add_box(bm_m, (1.2, 0, 0.52), (0.85, 0.78, 0.18), bevel=0.03)
    add_box(bm_n, (0, 0, 0.04), (3.1, 0.76, 0.05))
    make_obj("bench_stone", bm_s, m_st, parent=root)
    make_obj("bench_wood", bm_w, m_wd, parent=root)
    make_obj("bench_moss", bm_m, m_ms, parent=root)
    make_obj("bench_neon", bm_n, m_ne, parent=root)
    export_glb("prop_cyber_bench.glb")


def build_holo_lotus():
    """Floating glowing lotus flower & lily pad drifting across the emerald koi river."""
    clear_scene()
    root = bpy.data.objects.new("prop_holo_lotus", None)
    bpy.context.collection.objects.link(root)
    m_pad = make_mat("lotus_pad", (0.12, 0.44, 0.24), roughness=0.58)
    m_pet = make_mat("lotus_petal", (1.0, 0.58, 0.78), emission=(1.0, 0.48, 0.72), emission_strength=3.5)
    m_core = make_mat("lotus_core", (1.0, 0.90, 0.42), emission=(1.0, 0.88, 0.38), emission_strength=6.5)
    bm_p, bm_f, bm_c = bmesh.new(), bmesh.new(), bmesh.new()
    add_cyl(bm_p, (0, 0, 0.02), 0.78, 0.04, segs=16)
    for k in range(8):
        a = (2 * math.pi * k) / 8
        add_box(bm_f, (math.cos(a) * 0.26, math.sin(a) * 0.26, 0.16), (0.34, 0.18, 0.05), bevel=0.02, rot_euler=(0, -0.58, a))
    add_cyl(bm_c, (0, 0, 0.20), 0.12, 0.14, segs=10)
    make_obj("lotus_pad", bm_p, m_pad, parent=root)
    make_obj("lotus_petals", bm_f, m_pet, parent=root)
    make_obj("lotus_core", bm_c, m_core, parent=root)
    export_glb("prop_holo_lotus.glb")


def build_bus_shelter():
    """Sleek cantilevered titanium-and-glass Tokyo cyber transit shelter with holo banner."""
    clear_scene()
    root = bpy.data.objects.new("prop_bus_shelter", None)
    bpy.context.collection.objects.link(root)
    m_mt = make_mat("cyber_metal", (0.16, 0.19, 0.26), metallic=0.82, roughness=0.30)
    m_gl = make_mat("shelter_glass", (0.18, 0.42, 0.56), metallic=0.4, roughness=0.08)
    m_ne = make_mat("shelter_neon", (0.14, 0.92, 1.0), emission=(0.14, 0.92, 1.0), emission_strength=5.5)
    bm_m, bm_g, bm_n = bmesh.new(), bmesh.new(), bmesh.new()
    add_box(bm_m, (0, -0.78, 1.45), (5.2, 0.18, 2.9), bevel=0.04)
    add_box(bm_m, (0, 0.20, 2.92), (5.6, 2.35, 0.20), bevel=0.05, rot_euler=(-0.06, 0, 0))
    add_box(bm_g, (0, -0.68, 1.42), (4.6, 0.08, 2.2))
    add_box(bm_n, (0, 1.32, 2.98), (5.4, 0.12, 0.12))
    for sx in [-2.2, 2.2]:
        add_box(bm_m, (sx, 0, 1.45), (0.18, 1.6, 2.9), bevel=0.03)
    make_obj("shelter_metal", bm_m, m_mt, parent=root)
    make_obj("shelter_glass", bm_g, m_gl, parent=root)
    make_obj("shelter_neon", bm_n, m_ne, parent=root)
    export_glb("prop_bus_shelter.glb")


def build_toro_lantern():
    """Carved stone Japanese garden lantern glowing warm amber along river & shrine park."""
    clear_scene()
    root = bpy.data.objects.new("prop_toro_lantern", None)
    bpy.context.collection.objects.link(root)
    m_st = make_mat("lantern_stone", (0.48, 0.50, 0.46), roughness=0.88)
    m_gl = make_mat("lantern_amber", (1.0, 0.72, 0.28), emission=(1.0, 0.68, 0.22), emission_strength=6.0)
    bm_s, bm_g = bmesh.new(), bmesh.new()
    add_cyl(bm_s, (0, 0, 0.12), 0.42, 0.24, segs=6)
    add_cyl(bm_s, (0, 0, 0.72), 0.16, 1.0, segs=6, r2=0.14)
    add_cyl(bm_s, (0, 0, 1.28), 0.34, 0.16, segs=6)
    add_cyl(bm_g, (0, 0, 1.56), 0.22, 0.40, segs=6)
    add_cyl(bm_s, (0, 0, 1.88), 0.52, 0.28, segs=6, r2=0.14)
    add_cyl(bm_s, (0, 0, 2.08), 0.10, 0.18, segs=8, r2=0.02)
    make_obj("toro_stone", bm_s, m_st, parent=root, smooth_angle=25.0)
    make_obj("toro_glow", bm_g, m_gl, parent=root)
    export_glb("prop_toro_lantern.glb")


def build_streetlight_cyber():
    clear_scene()
    root = bpy.data.objects.new("prop_streetlight", None)
    bpy.context.collection.objects.link(root)
    m_pole = make_mat("lamp_pole", (0.16, 0.19, 0.24), metallic=0.84, roughness=0.32)
    m_bulb = make_mat("lamp_led", (1.0, 0.92, 0.76), emission=(1.0, 0.90, 0.72), emission_strength=9.0)
    m_cy = make_mat("lamp_accent", (0.14, 0.92, 1.0), emission=(0.14, 0.92, 1.0), emission_strength=5.5)
    bm_p, bm_l, bm_c = bmesh.new(), bmesh.new(), bmesh.new()
    add_cyl(bm_p, (0, 0, 0.55), 0.26, 1.1, segs=12, r2=0.18)
    add_cyl(bm_p, (0, 0, 4.4), 0.13, 7.6, segs=12, r2=0.09)
    add_strut(bm_p, (0, 0, 7.6), (0, 1.9, 8.6), 0.14)
    add_box(bm_p, (0, 2.1, 8.62), (0.38, 0.98, 0.20), bevel=0.05)
    add_box(bm_l, (0, 2.1, 8.50), (0.28, 0.80, 0.06))
    add_cyl(bm_c, (0, 0, 3.2), 0.14, 0.10, segs=12)
    make_obj("lamp_body", bm_p, m_pole, parent=root, smooth_angle=45.0)
    make_obj("lamp_glow", bm_l, m_bulb, parent=root)
    make_obj("lamp_accent", bm_c, m_cy, parent=root)
    export_glb("prop_streetlight.glb")


def main():
    print("=== NEO-SHUTO AAA World, Megastructure & Botanical Pipeline ===")
    build_megatower_cyber()
    build_arcology_garden()
    build_midrise_neon()
    build_corner_flagship()
    build_skybridge()
    build_waterfall_tower()
    build_mountain_ridge()
    build_rock_cluster()
    build_arch_bridge()
    build_botanical_tree("prop_tree_sakura.glb", "sakura")
    build_botanical_tree("prop_tree_ginkgo.glb", "ginkgo")
    build_botanical_tree("prop_tree_banyan.glb", "banyan")
    build_fern_cluster()
    build_bamboo_cluster()
    build_torii_cyber()
    build_tokyo_tower_cyber()
    build_highway_gantry()
    build_toro_lantern()
    build_streetlight_cyber()
    build_vending_cyber()
    build_traffic_light_cyber()
    build_cyber_bench()
    build_holo_lotus()
    build_bus_shelter()
    print("=== World assets complete! ===")


if __name__ == "__main__":
    main()
