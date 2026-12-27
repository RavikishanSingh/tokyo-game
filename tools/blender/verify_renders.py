"""
Studio verification renderer using Blender 5.3.1 EEVEE / Workbench.
Imports exported .glb files + actual game textures and renders crisp 960x640 inspection PNGs
so every wheel rim, taillight, LED UV, dragon wing, halo ring, and mountain crag is visually verified!
"""
import os
import math
import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
MODEL_DIR = os.path.join(ROOT, "public", "game", "models")
TEX_DIR = os.path.join(ROOT, "public", "game", "textures")
OUT_DIR = os.path.join(r"C:\Users\RAVI KISHAN SINGH\.gemini\antigravity\brain\adad9512-9d32-4143-bd3d-3305ed78e024\scratch", "renders")
os.makedirs(OUT_DIR, exist_ok=True)


def setup_studio(engine="BLENDER_EEVEE", w=960, h=600, bg=(0.06, 0.08, 0.14)):
    scene = bpy.context.scene
    scene.render.engine = engine
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    if engine == "BLENDER_EEVEE" and hasattr(scene, "eevee"):
        scene.eevee.taa_render_samples = 16
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg_node = world.node_tree.nodes.get("Background")
    if bg_node:
        bg_node.inputs[0].default_value = (*bg, 1.0)
        bg_node.inputs[1].default_value = 1.25


def add_light(loc, energy, color=(1, 1, 1), kind="AREA", size=6.0, target=(0, 0, 0.6)):
    ld = bpy.data.lights.new("L", type=kind)
    ld.energy = energy
    ld.color = color
    if kind == "AREA":
        ld.size = size
    obj = bpy.data.objects.new("L", ld)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(loc)
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return obj


def set_camera(loc, target, lens=42):
    cd = bpy.data.cameras.new("Cam")
    cd.lens = lens
    cd.clip_end = 1500
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    cam.location = Vector(loc)
    direction = Vector(target) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam


def apply_tex(obj_name_substr, tex_file, emissive=False, alpha_clip=False):
    path = os.path.join(TEX_DIR, tex_file)
    if not os.path.exists(path):
        return
    img = bpy.data.images.load(path, check_existing=True)
    for obj in bpy.data.objects:
        if obj.type == "MESH" and obj_name_substr in obj.name:
            mat = bpy.data.materials.new(f"M_{tex_file}")
            mat.use_nodes = True
            nt = mat.node_tree
            bsdf = nt.nodes.get("Principled BSDF")
            tn = nt.nodes.new("ShaderNodeTexImage")
            tn.image = img
            nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
            if emissive:
                nt.links.new(tn.outputs["Color"], bsdf.inputs["Emission Color"])
                bsdf.inputs["Emission Strength"].default_value = 1.6
            if alpha_clip:
                nt.links.new(tn.outputs["Alpha"], bsdf.inputs["Alpha"])
                if hasattr(mat, "blend_method"):
                    try:
                        mat.blend_method = "CLIP"
                    except Exception:
                        pass
            obj.data.materials.clear()
            obj.data.materials.append(mat)


def render_glb(glb_file, out_name, cam_loc, target, lens=42, textures=None, bg=(0.08, 0.10, 0.16), light_scale=1.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup_studio(bg=bg)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODEL_DIR, glb_file))
    if textures:
        for (sub, tf, emi, ac) in textures:
            apply_tex(sub, tf, emi, ac)
    dist = (Vector(cam_loc) - Vector(target)).length
    add_light((cam_loc[0] + dist * 0.5, cam_loc[1] - dist * 0.3, cam_loc[2] + dist * 0.6), 400 * light_scale * (dist / 6.0) ** 2, (1.0, 0.96, 0.90), "AREA", dist * 0.6, target)
    add_light((cam_loc[0] - dist * 0.6, cam_loc[1] + dist * 0.5, cam_loc[2] + dist * 0.4), 260 * light_scale * (dist / 6.0) ** 2, (0.65, 0.85, 1.0), "AREA", dist * 0.5, target)
    set_camera(cam_loc, target, lens)
    bpy.context.scene.render.filepath = os.path.join(OUT_DIR, out_name)
    bpy.ops.render.render(write_still=True)
    print(f"  [RENDER] {out_name}")


def main():
    print("=== Rendering Blender 5.3.1 Visual Verification Proofs ===")
    # 1. Kitsune GT-R 3/4 side-rear (verify rims, rotors, calipers, quad halo taillights, swan-neck wing!)
    render_glb("car_kitsune_gtr.glb", "proof_gtr_side_rear.png", (4.4, -3.5, 1.45), (0.0, 0.0, 0.65), lens=44, bg=(0.08, 0.11, 0.18))
    # 2. Traffic Taxi rear 3/4 (verify taillights, plate, bumper, curved shell!)
    render_glb("traffic_taxi.glb", "proof_taxi_rear.png", (3.6, -4.4, 1.55), (0.0, -0.3, 0.72), lens=45, bg=(0.12, 0.14, 0.18))
    # 3. Cyber Dragon heroic view (verify wings, glowing membranes, horned skull, tail blades!)
    render_glb("creature_cyber_dragon.glb", "proof_dragon.png", (24.0, 22.0, 14.0), (0.0, 0.0, 0.5), lens=38, bg=(0.05, 0.07, 0.15), light_scale=1.2)
    # 4. Curved Shibuya Flagship Tower with real screen_media_0.jpg (verify SHIBUYA SKY upright + L-to-R + hollow halo!)
    render_glb("bld_corner_flagship.glb", "proof_flagship_screen.png", (0.0, 48.0, 26.0), (0.0, 6.2, 24.0), lens=36,
               textures=[("flagship_screen", "screen_media_0.jpg", True, False)], bg=(0.06, 0.08, 0.15))
    # 5. Shuto Highway Gantry from approaching northbound driver (-Y in Blender!) with real gantry_0.jpg
    render_glb("landmark_highway_gantry.glb", "proof_gantry_sign.png", (0.0, -16.0, 6.2), (0.0, 0.0, 6.8), lens=42,
               textures=[("gantry_panel", "gantry_0.jpg", True, False)], bg=(0.38, 0.52, 0.70), light_scale=0.6)
    # 6. Botanical Sakura Tree + new Vending Kiosk + Cyber Bus Shelter
    render_glb("prop_tree_sakura.glb", "proof_sakura_tree.png", (6.5, -8.5, 4.2), (0.0, 0.0, 3.8), lens=40,
               textures=[("tree_leaves", "leaf_sakura_card.png", False, True), ("tree_trunk", "bark_albedo.jpg", False, False)], bg=(0.45, 0.58, 0.75))
    render_glb("env_mountain_ridge.glb", "proof_mountain.png", (0.0, -240.0, 85.0), (0.0, 0.0, 42.0), lens=36,
               textures=[("mountain_mesh", "moss_rock_albedo.jpg", False, False)], bg=(0.48, 0.58, 0.72), light_scale=0.8)
    print(f"=== All proofs rendered into {OUT_DIR} ===")


if __name__ == "__main__":
    main()
