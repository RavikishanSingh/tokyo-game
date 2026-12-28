"""
Procedural weathered residential, industrial and tunnel PBR texture generator.
100% from scratch (numpy + Pillow + Windows CJK fonts). Zero external assets!
Generates:
  - facade_danchi_{albedo,emissive,roughness,normal} (weathered Tokyo residential apartments)
  - industrial_metal_{albedo,roughness,normal} (corrugated rusted steel + grime + base moss)
  - container_{0,1,2}.jpg (corrugated shipping containers with fictional Indian freight marks)
  - tunnel_wall_{albedo,emissive,normal} (Tokyo Ring Expressway soot-stained tunnel + hazard strip)
  - asphalt_detail_overlay.png (tar repair patches & fine micro-cracks breaking road uniformity)
"""

import os
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "public", "game", "textures")
os.makedirs(OUT_DIR, exist_ok=True)


def get_font(size, jp=False):
    candidates = (
        ["C:/Windows/Fonts/YuGothB.ttc", "C:/Windows/Fonts/msgothic.ttc", "C:/Windows/Fonts/YuGothM.ttc"]
        if jp else
        ["C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arial.ttf"]
    )
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()


def tileable_noise(h, w, freq_y=8, freq_x=8, seed=42):
    rng = np.random.default_rng(seed)
    grid = rng.random((freq_y, freq_x), dtype=np.float32)
    img = Image.fromarray((grid * 255).astype(np.uint8), mode="L").resize((w, h), Image.Resampling.BICUBIC)
    return np.asarray(img, dtype=np.float32) / 255.0


def fbm(h, w, base_fy=4, base_fx=4, octaves=4, seed=1):
    out = np.zeros((h, w), dtype=np.float32)
    amp = 0.5
    norm = 0.0
    for i in range(octaves):
        out += tileable_noise(h, w, base_fy * (2 ** i), base_fx * (2 ** i), seed + i * 31) * amp
        norm += amp
        amp *= 0.5
    return out / norm


def height_to_normal(height_01, strength=2.6):
    gx = np.roll(height_01, -1, axis=1) - np.roll(height_01, 1, axis=1)
    gy = np.roll(height_01, -1, axis=0) - np.roll(height_01, 1, axis=0)
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(height_01)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack([(nx * inv_len * 0.5 + 0.5), (ny * inv_len * 0.5 + 0.5), (nz * inv_len * 0.5 + 0.5)], axis=-1)
    return Image.fromarray(np.clip(rgb * 255, 0, 255).astype(np.uint8), mode="RGB")


def generate_danchi_facade():
    W, H = 512, 512
    rng = np.random.default_rng(707)
    n_fine = fbm(H, W, 8, 8, 4, seed=11)
    n_streak = fbm(H, W, 3, 28, 3, seed=29)

    # Weathered pale-grey/beige Tokyo residential concrete base
    base = np.zeros((H, W, 3), dtype=np.float32)
    base[:, :, 0] = 154 + (n_fine - 0.5) * 34
    base[:, :, 1] = 152 + (n_fine - 0.5) * 32
    base[:, :, 2] = 144 + (n_fine - 0.5) * 30

    # Vertical rain soot / grime streaks
    grime = np.clip((n_streak - 0.35) * 1.4, 0.0, 1.0)
    base -= grime[:, :, None] * np.array([34, 33, 29], dtype=np.float32)

    albedo = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), mode="RGB")
    emissive = Image.new("RGB", (W, H), (0, 0, 0))
    rough = np.full((H, W), 0.84, dtype=np.float32) + (n_fine - 0.5) * 0.14
    height = np.full((H, W), 0.55, dtype=np.float32) + (n_fine - 0.5) * 0.06

    da = ImageDraw.Draw(albedo)
    de = ImageDraw.Draw(emissive)

    rows, cols = 4, 4
    cw, ch = W // cols, H // rows
    for r in range(rows):
        for c in range(cols):
            x0, y0 = c * cw, r * ch
            # Concrete slab seam & horizontal rain drip stain
            da.rectangle([x0, y0, x0 + cw, y0 + 10], fill=(116, 114, 108))
            da.rectangle([x0, y0 + 10, x0 + cw, y0 + 22], fill=(92, 91, 86))
            height[y0:y0 + 10, x0:x0 + cw] = 0.85

            # Recessed balcony opening
            bx0, by0, bx1, by1 = x0 + 12, y0 + 24, x0 + cw - 12, y0 + ch - 12
            da.rectangle([bx0, by0, bx1, by1], fill=(38, 42, 48))
            height[by0:by1, bx0:bx1] = 0.18
            rough[by0:by1, bx0:bx1] = 0.90

            # Sliding glass apartment window (dark matte daylight glass!)
            wx0, wy0, wx1, wy1 = bx0 + 8, by0 + 14, bx1 - 28, by1 - 28
            da.rectangle([wx0, wy0, wx1, wy1], fill=(34, 46, 56), outline=(112, 118, 124), width=2)
            # Mullion center bar
            midx = (wx0 + wx1) // 2
            da.line([(midx, wy0), (midx, wy1)], fill=(120, 124, 128), width=2)
            rough[wy0:wy1, wx0:wx1] = 0.18

            # Cozy varied interior lighting strictly inside emissive map!
            lit_roll = rng.random()
            if lit_roll < 0.42:
                if lit_roll < 0.25:
                    ec = (255, 198, 130)  # warm tungsten living room
                elif lit_roll < 0.36:
                    ec = (210, 232, 255)  # cool fluorescent kitchen
                else:
                    ec = (255, 132, 178)  # subtle cyberpunk room accent
                de.rectangle([wx0 + 3, wy0 + 3, wx1 - 3, wy1 - 3], fill=ec)
                # Curtain strip shadow
                de.rectangle([wx0 + 3, wy0 + 3, wx0 + 14, wy1 - 3], fill=tuple(int(v * 0.45) for v in ec))

            # Exterior AC outdoor unit + subtle rust drip
            ax0, ay0, ax1, ay1 = wx1 + 4, by1 - 54, bx1 - 4, by1 - 26
            da.rectangle([ax0, ay0, ax1, ay1], fill=(176, 174, 166), outline=(92, 92, 90), width=1)
            da.ellipse([ax0 + 3, ay0 + 4, ax0 + 17, ay0 + 18], fill=(42, 44, 46))
            height[ay0:ay1, ax0:ax1] = 0.48
            # Subtle vertical rust stain below AC bracket
            da.rectangle([ax0 + 4, ay1, ax0 + 8, by1 - 2], fill=(96, 66, 48))

            # Balcony concrete parapet wall + dark aluminum top rail
            py0 = by1 - 24
            da.rectangle([x0 + 8, py0, x0 + cw - 8, by1], fill=(138, 138, 132), outline=(88, 90, 88), width=1)
            da.rectangle([x0 + 8, py0 - 4, x0 + cw - 8, py0], fill=(70, 74, 80))
            height[py0:by1, x0 + 8:x0 + cw - 8] = 0.90
            rough[py0:by1, x0 + 8:x0 + cw - 8] = 0.86

            # Occasional damp moss patch near lower concrete edge
            if rng.random() < 0.35:
                da.rectangle([x0 + 10, by1 - 8, x0 + 48, by1], fill=(76, 94, 68))

    albedo.save(os.path.join(OUT_DIR, "facade_danchi_albedo.jpg"), quality=90)
    emissive.save(os.path.join(OUT_DIR, "facade_danchi_emissive.jpg"), quality=90)
    Image.fromarray(np.clip(rough * 255, 0, 255).astype(np.uint8), mode="L").save(
        os.path.join(OUT_DIR, "facade_danchi_roughness.jpg"), quality=88
    )
    height_to_normal(height, 4.2).save(os.path.join(OUT_DIR, "facade_danchi_normal.png"))
    print("  [TEX] facade_danchi_*")


def generate_industrial_metal():
    W, H = 512, 512
    x = np.linspace(0, 1, W, endpoint=False)[None, :]
    y = np.linspace(0, 1, H, endpoint=False)[:, None]

    # Sharp vertical corrugated metal ribs
    ribs = np.sin(x * math.pi * 2 * 24) * 0.5 + 0.5
    n_rust = fbm(H, W, 6, 8, 4, seed=91)
    n_grime = fbm(H, W, 4, 18, 3, seed=113)

    # Slate industrial blue-grey base
    col = np.zeros((H, W, 3), dtype=np.float32)
    col[:, :, 0] = 68 + ribs * 26
    col[:, :, 1] = 76 + ribs * 28
    col[:, :, 2] = 84 + ribs * 28

    # Rust oxidation streaks around seams & lower section
    bottom_bias = np.clip((y - 0.52) * 2.2, 0.0, 1.0)
    rust_mask = np.clip((n_rust - 0.54) * 2.8 + bottom_bias * 0.45, 0.0, 1.0)
    rust_col = np.array([108, 62, 38], dtype=np.float32)
    col = col * (1.0 - rust_mask[:, :, None] * 0.72) + rust_col[None, None, :] * (rust_mask[:, :, None] * 0.72)

    # Dark oil soot + dampness near bottom
    col -= np.clip((n_grime - 0.4) * 0.8 + bottom_bias * 0.35, 0.0, 0.55)[:, :, None] * 36.0

    # Creeping green industrial moss near base
    moss_mask = np.clip((y - 0.76) * 4.2 * (n_rust * 1.4), 0.0, 0.75)
    moss_col = np.array([48, 76, 46], dtype=np.float32)
    col = col * (1.0 - moss_mask[:, :, None]) + moss_col[None, None, :] * moss_mask[:, :, None]

    # Horizontal panel seam lines
    for row_y in [0, 170, 340]:
        col[row_y:row_y + 3, :, :] *= 0.52

    rough = np.clip(0.46 + rust_mask * 0.42 + moss_mask * 0.32 - ribs * 0.08, 0.25, 0.96)
    height = ribs * 0.65 + (n_rust - 0.5) * 0.12

    Image.fromarray(np.clip(col, 0, 255).astype(np.uint8), mode="RGB").save(
        os.path.join(OUT_DIR, "industrial_metal_albedo.jpg"), quality=90
    )
    Image.fromarray(np.clip(rough * 255, 0, 255).astype(np.uint8), mode="L").save(
        os.path.join(OUT_DIR, "industrial_metal_roughness.jpg"), quality=88
    )
    height_to_normal(height, 5.2).save(os.path.join(OUT_DIR, "industrial_metal_normal.png"))
    print("  [TEX] industrial_metal_*")


def generate_shipping_containers():
    specs = [
        ("container_0.jpg", (132, 42, 38), "MUMBAI CARGO", "BHARAT FREIGHT", "MH 482019-4"),
        ("container_1.jpg", (34, 72, 108), "DELHI LOGISTICS", "TOKYO DEPOT", "DL 709412-1"),
        ("container_2.jpg", (44, 82, 66), "BHARAT HEAVY", "DESI INDUSTRIES", "BH 118830-7"),
    ]
    W, H = 512, 256
    x = np.linspace(0, 1, W, endpoint=False)[None, :]
    ribs = np.sin(x * math.pi * 2 * 30) * 0.5 + 0.5
    f_local = get_font(34, jp=False)
    f_en = get_font(22, jp=False)
    f_sm = get_font(14, jp=False)

    for idx, (fname, rgb, local, en, code) in enumerate(specs):
        n = fbm(H, W, 4, 12, 3, seed=200 + idx * 17)
        arr = np.zeros((H, W, 3), dtype=np.float32)
        for ch in range(3):
            arr[:, :, ch] = rgb[ch] * (0.78 + 0.34 * ribs) + (n - 0.5) * 28.0
        # Edge scuffs / rust frame
        arr[:14, :, :] *= 0.72
        arr[-18:, :, :] *= 0.68
        rust = np.clip((n - 0.68) * 3.0, 0.0, 0.65)
        arr = arr * (1.0 - rust[:, :, None]) + np.array([104, 58, 36])[None, None, :] * rust[:, :, None]

        img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGB")
        draw = ImageDraw.Draw(img)
        draw.rectangle([4, 4, W - 5, H - 5], outline=(28, 30, 34), width=6)
        draw.text((34, 48), local, font=f_local, fill=(238, 240, 236))
        draw.text((34, 96), en, font=f_en, fill=(224, 228, 222))
        draw.text((W - 148, 26), code, font=f_sm, fill=(228, 224, 200))
        # Subtle industrial stripe
        draw.rectangle([34, 134, 240, 140], fill=(235, 196, 78))
        img.save(os.path.join(OUT_DIR, fname), quality=90)
        print(f"  [TEX] {fname}")


def generate_tunnel_wall():
    W, H = 512, 512
    n = fbm(H, W, 6, 8, 4, seed=404)
    y = np.linspace(0, 1, H)[:, None]

    # Off-white acoustic ceramic concrete tiles stained with exhaust soot
    base = np.zeros((H, W, 3), dtype=np.float32)
    base[:, :, 0] = 158 + (n - 0.5) * 26
    base[:, :, 1] = 158 + (n - 0.5) * 24
    base[:, :, 2] = 150 + (n - 0.5) * 24

    # Heavy soot band around tire/exhaust height (y = 0.45..0.85)
    soot = np.exp(-((y - 0.72) ** 2) / 0.08) * 0.46 + (1.0 - y) * 0.16
    base *= (1.0 - soot[:, :, None])

    albedo = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), mode="RGB")
    emissive = Image.new("RGB", (W, H), (0, 0, 0))
    height = np.full((H, W), 0.65, dtype=np.float32) + (n - 0.5) * 0.05

    da = ImageDraw.Draw(albedo)
    de = ImageDraw.Draw(emissive)

    # Tile grid joints
    for gx in range(0, W, 64):
        da.line([(gx, 0), (gx, H)], fill=(86, 86, 82), width=2)
        height[:, gx:gx + 2] = 0.25
    for gy in range(0, H, 64):
        da.line([(0, gy), (W, gy)], fill=(86, 86, 82), width=2)
        height[gy:gy + 2, :] = 0.25

    # Diagonal yellow/black hazard curb band at lower edge
    hy0, hy1 = H - 72, H - 16
    da.rectangle([0, hy0, W, hy1], fill=(24, 24, 24))
    for sx in range(-H, W + H, 44):
        da.polygon([(sx, hy1), (sx + 22, hy1), (sx + 48, hy0), (sx + 26, hy0)], fill=(214, 174, 34))
    da.rectangle([0, H - 16, W, H], fill=(64, 66, 68))

    # Recessed warm amber/cyan emergency safety guide strips in emissive map!
    for mx in [64, 192, 320, 448]:
        de.rectangle([mx - 12, H - 122, mx + 12, H - 110], fill=(255, 172, 64))
        da.rectangle([mx - 12, H - 122, mx + 12, H - 110], fill=(220, 165, 92))
    # Subtle top warm strip glow
    de.rectangle([0, 16, W, 24], fill=(255, 224, 176))

    albedo.save(os.path.join(OUT_DIR, "tunnel_wall_albedo.jpg"), quality=90)
    emissive.save(os.path.join(OUT_DIR, "tunnel_wall_emissive.jpg"), quality=90)
    height_to_normal(height, 3.6).save(os.path.join(OUT_DIR, "tunnel_wall_normal.png"))
    print("  [TEX] tunnel_wall_*")


def generate_asphalt_detail_overlay():
    """Subtle tar patch + micro-crack RGBA overlay tile to break road uniformity."""
    W, H = 512, 512
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rng = np.random.default_rng(909)

    # Dark bitumen repair patches
    for _ in range(5):
        px = int(rng.integers(24, W - 120))
        py = int(rng.integers(24, H - 120))
        pw = int(rng.integers(48, 125))
        ph = int(rng.integers(32, 92))
        shade = int(rng.integers(14, 28))
        draw.rectangle([px, py, px + pw, py + ph], fill=(shade, shade + 1, shade + 3, 125))
        draw.rectangle([px, py, px + pw, py + ph], outline=(10, 10, 12, 165), width=2)

    # Organic branched hairline cracks
    for _ in range(10):
        x = float(rng.integers(0, W))
        y = float(rng.integers(0, H))
        ang = float(rng.uniform(0, math.tau))
        pts = [(x, y)]
        for _step in range(int(rng.integers(8, 18))):
            ang += float(rng.uniform(-0.65, 0.65))
            dist = float(rng.uniform(8, 22))
            x += math.cos(ang) * dist
            y += math.sin(ang) * dist
            pts.append((x, y))
        draw.line(pts, fill=(8, 9, 12, 145), width=2)

    img = img.filter(ImageFilter.GaussianBlur(radius=0.5))
    img.save(os.path.join(OUT_DIR, "asphalt_detail_overlay.png"))
    print("  [TEX] asphalt_detail_overlay.png")


if __name__ == "__main__":
    print("=== Generating Prompt 3 Weathered/Industrial/Tunnel PBR Textures ===")
    generate_danchi_facade()
    generate_industrial_metal()
    generate_shipping_containers()
    generate_tunnel_wall()
    generate_asphalt_detail_overlay()
    print("=== Done ===")
