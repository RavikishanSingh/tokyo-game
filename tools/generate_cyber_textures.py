"""
TOKYO // HORIZON — Procedural Cyberpunk & Indian-Inspired PBR Texture Generator
Generates crisp alpha-tested foliage cards, hanging overgrown vines, moss basalt cliffs,
anodized cyber armor panels, dragon scales, waterfall foam, riverbeds, and desi holographic ads.
Output: public/game/textures/
"""

import os
import math
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "public", "game", "textures")
os.makedirs(OUT_DIR, exist_ok=True)

rng = np.random.default_rng(2077)
py_rng = random.Random(2077)

FONT_BOLD_CANDIDATES = [
    r"C:\Windows\Fonts\YuGothB.ttc",
    r"C:\Windows\Fonts\msgothic.ttc",
    r"C:\Windows\Fonts\ARIALUNI.ttf",
]
FONT_LATIN_BOLD = r"C:\Windows\Fonts\arialbd.ttf"


def load_font(size: int, latin_only: bool = False) -> ImageFont.FreeTypeFont:
    candidates = [FONT_LATIN_BOLD] if latin_only else FONT_BOLD_CANDIDATES
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size, index=0)
            except Exception:
                pass
    return ImageFont.load_default()


def tileable_fbm(size: int, octaves: int = 5, base_freq: int = 4, seed: int = 1) -> np.ndarray:
    r = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 0.5
    norm = 0.0
    for i in range(octaves):
        freq = base_freq * (2 ** i)
        if freq > size // 2:
            break
        grid = r.random((freq, freq), dtype=np.float32)
        arr_p = np.pad(grid, 1, mode="wrap")
        pil_p = Image.fromarray((arr_p * 255).astype(np.uint8), mode="L")
        pad = int(size / freq)
        up = pil_p.resize((size + 2 * pad, size + 2 * pad), Image.Resampling.BICUBIC)
        cropped = up.crop((pad, pad, pad + size, pad + size))
        acc += (np.asarray(cropped, dtype=np.float32) / 255.0) * amp
        norm += amp
        amp *= 0.52
    return np.clip(acc / max(norm, 1e-5), 0.0, 1.0)


def height_to_normal(height: np.ndarray, strength: float = 4.0) -> Image.Image:
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    dz = np.ones_like(height)
    inv_len = 1.0 / np.sqrt(dx * dx + dy * dy + dz * dz + 1e-8)
    nx = (-dx * inv_len * 0.5 + 0.5) * 255.0
    ny = (dy * inv_len * 0.5 + 0.5) * 255.0
    nz = (dz * inv_len * 0.5 + 0.5) * 255.0
    rgb = np.stack([nx, ny, nz], axis=-1).clip(0, 255).astype(np.uint8)
    return Image.fromarray(rgb, mode="RGB")


def save_jpg(img: Image.Image, name: str, quality: int = 92):
    img.convert("RGB").save(os.path.join(OUT_DIR, name), quality=quality, optimize=True)


def save_png(img: Image.Image, name: str):
    img.save(os.path.join(OUT_DIR, name), optimize=True)


# ---------------------------------------------------------------------------
# 1. Alpha-Tested Botanical Foliage Cards (Zero Lollipop Spheres!)
# ---------------------------------------------------------------------------
def draw_leaf_shape(draw: ImageDraw.ImageDraw, cx, cy, length, width, angle, fill, outline=None):
    ca, sa = math.cos(angle), math.sin(angle)
    pts = []
    for i in range(12):
        t = (i / 12.0) * 2 * math.pi
        lx = math.cos(t) * length * 0.5
        ly = math.sin(t) * width * 0.5 * (0.65 + 0.35 * math.cos(t))
        wx = cx + lx * ca - ly * sa
        wy = cy + lx * sa + ly * ca
        pts.append((wx, wy))
    draw.polygon(pts, fill=fill, outline=outline)


def build_marigold_card():
    S = 512
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # Branching flowering tree frame with dense Indian marigold blooms
    twigs = [
        [(256, 490), (248, 360), (190, 240), (115, 130)],
        [(248, 360), (315, 250), (390, 145)],
        [(220, 300), (140, 285), (75, 230)],
        [(275, 310), (365, 290), (435, 245)],
        [(248, 360), (255, 200), (245, 95)],
    ]
    for tw in twigs:
        for i in range(len(tw) - 1):
            w = max(2, 8 - i * 2)
            d.line([tw[i], tw[i + 1]], fill=(68, 44, 46, 255), width=w)
    # Lush overlapping marigold flower heads in saffron and gold
    palette = [
        (255, 139, 20, 255), (255, 171, 28, 255), (242, 111, 12, 255),
        (255, 198, 48, 255), (232, 151, 15, 255),
    ]
    for _ in range(135):
        ang = py_rng.uniform(0, 2 * math.pi)
        rad = py_rng.uniform(0, 215) ** 0.94 * 1.15
        cx = 256 + math.cos(ang) * min(205, rad)
        cy = 240 + math.sin(ang) * min(195, rad)
        if math.hypot(cx - 256, cy - 245) > 225:
            continue
        col = py_rng.choice(palette)
        sz = py_rng.uniform(13, 28)
        base_a = py_rng.uniform(0, 6.28)
        for p in range(9):
            pa = base_a + p * (2 * math.pi / 9)
            px = cx + math.cos(pa) * sz * 0.48
            py = cy + math.sin(pa) * sz * 0.48
            draw_leaf_shape(d, px, py, sz * 0.72, sz * 0.46, pa, col)
        # Bright marigold center
        d.ellipse([cx - 3.5, cy - 3.5, cx + 3.5, cy + 3.5], fill=(255, 220, 65, 255))
    save_png(img, "leaf_marigold_card.png")


def build_ginkgo_card():
    S = 512
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for tw in [[(256, 495), (252, 340), (185, 210), (120, 120)], [(252, 340), (340, 215), (415, 125)], [(252, 340), (256, 150)]]:
        d.line(tw, fill=(66, 56, 38, 255), width=6)
    palette = [
        (232, 198, 42, 255), (218, 178, 28, 255), (192, 196, 46, 255),
        (244, 214, 72, 255), (146, 178, 48, 255),
    ]
    for _ in range(130):
        ang = py_rng.uniform(0, 2 * math.pi)
        rad = py_rng.uniform(0, 195)
        cx = 256 + math.cos(ang) * rad
        cy = 240 + math.sin(ang) * rad * 0.92
        col = py_rng.choice(palette)
        sz = py_rng.uniform(22, 42)
        a = py_rng.uniform(-math.pi, math.pi)
        # Iconic fan-shaped bilobed ginkgo leaf
        pts = [(cx, cy)]
        for k in range(-4, 5):
            la = a + k * 0.17
            r = sz * (0.78 if k == 0 else 1.0 - abs(k) * 0.03)
            pts.append((cx + math.cos(la) * r, cy + math.sin(la) * r))
        d.polygon(pts, fill=col, outline=(120, 108, 24, 210))
    save_png(img, "leaf_ginkgo_card.png")


def build_lush_card():
    S = 512
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    palette = [
        (26, 98, 52, 255), (38, 128, 62, 255), (54, 152, 72, 255),
        (18, 76, 44, 255), (76, 172, 82, 255), (32, 112, 68, 255),
    ]
    for _ in range(160):
        ang = py_rng.uniform(0, 2 * math.pi)
        rad = py_rng.uniform(0, 200)
        cx = 256 + math.cos(ang) * rad
        cy = 256 + math.sin(ang) * rad
        col = py_rng.choice(palette)
        la = py_rng.uniform(0, 6.28)
        draw_leaf_shape(d, cx, cy, py_rng.uniform(44, 86), py_rng.uniform(22, 42), la, col, outline=(14, 52, 28, 180))
    save_png(img, "leaf_lush_card.png")


def build_fern_card():
    S = 512
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # Central curving fern rachis stem
    stem_pts = []
    for i in range(28):
        t = i / 27.0
        x = 256 + math.sin(t * 2.2) * 28
        y = 500 - t * 470
        stem_pts.append((x, y))
    for i in range(len(stem_pts) - 1):
        d.line([stem_pts[i], stem_pts[i + 1]], fill=(38, 108, 48, 255), width=max(2, int(9 * (1 - i / 30))))
    # Paired pinnae leaflets tapering smoothly to apex
    for i in range(3, 27):
        t = i / 27.0
        sx, sy = stem_pts[i]
        span = math.sin(t * math.pi * 0.94) * 185 + 16
        for side in [-1, 1]:
            ang = (-0.28 + t * 0.15) if side > 0 else (math.pi + 0.28 - t * 0.15)
            col = (
                int(32 + t * 44),
                int(114 + t * 62),
                int(48 + t * 24),
                255,
            )
            draw_leaf_shape(d, sx + side * span * 0.45, sy - 6, span, 22 * (1 - t * 0.42), ang, col)
    save_png(img, "leaf_fern_card.png")


def build_vine_curtain():
    W, H = 512, 1024
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    leaf_cols = [(22, 92, 48, 255), (34, 126, 62, 255), (52, 158, 76, 255), (18, 72, 42, 255), (72, 178, 92, 255)]
    glow_cols = [(48, 245, 222, 255), (112, 255, 198, 255)]
    for si in range(14):
        sx = int(28 + (si / 13.0) * (W - 56) + py_rng.uniform(-12, 12))
        max_len = int(py_rng.uniform(420, 995))
        pts = []
        x = sx
        for y in range(0, max_len, 24):
            x += py_rng.uniform(-9, 9)
            pts.append((x, y))
        for i in range(len(pts) - 1):
            d.line([pts[i], pts[i + 1]], fill=(32, 74, 38, 255), width=4)
            lx, ly = pts[i]
            for side in [-1, 1]:
                if py_rng.random() < 0.85:
                    col = py_rng.choice(leaf_cols)
                    ang = (0.65 if side > 0 else math.pi - 0.65) + py_rng.uniform(-0.4, 0.4)
                    draw_leaf_shape(d, lx + side * py_rng.uniform(10, 26), ly + py_rng.uniform(-6, 10),
                                    py_rng.uniform(30, 56), py_rng.uniform(18, 30), ang, col)
            # Subtle bioluminescent spore buds
            if py_rng.random() < 0.08:
                gc = py_rng.choice(glow_cols)
                d.ellipse([lx - 5, ly - 5, lx + 5, ly + 5], fill=gc)
    save_png(img, "vine_curtain.png")


# ---------------------------------------------------------------------------
# 2. Mossy Basalt Cliff, Forest Floor & Bark PBR
# ---------------------------------------------------------------------------
def build_nature_surfaces():
    # High-res 1024px stratified volcanic basalt cliff rock (zero woodgrain stripes!)
    S = 1024
    strata = tileable_fbm(S, octaves=6, base_freq=5, seed=201)
    mid = tileable_fbm(S, octaves=5, base_freq=14, seed=205)
    fine = tileable_fbm(S, octaves=4, base_freq=42, seed=209)
    grit = rng.normal(0.0, 0.045, (S, S)).astype(np.float32)
    yy = np.linspace(0, 1, S)[:, None]
    # Natural horizontal volcanic strata ledges perturbed smoothly by FBM
    bands = 0.5 + 0.5 * np.sin((yy * 18.0 + strata * 3.8 + mid * 0.9) * math.pi)
    ledge_dark = np.clip((0.28 - bands) * 2.2, 0.0, 1.0) * (0.4 + 0.6 * mid)
    rock_h = np.clip(strata * 0.42 + bands * 0.16 + mid * 0.24 + fine * 0.16 + grit - ledge_dark * 0.25 + 0.08, 0.0, 1.0)
    # Rich mossy patches clinging softly to horizontal strata & rock hollows
    moss_raw = tileable_fbm(S, octaves=5, base_freq=7, seed=223) + (1.0 - bands) * 0.12 + mid * 0.08
    moss_mask = np.clip((moss_raw - 0.52) * 3.8, 0.0, 1.0)
    rk_r = (0.15 + 0.18 * rock_h) * (1.0 - ledge_dark * 0.35)
    rk_g = (0.16 + 0.19 * rock_h) * (1.0 - ledge_dark * 0.35)
    rk_b = (0.19 + 0.21 * rock_h) * (1.0 - ledge_dark * 0.30)
    ms_r = 0.10 + 0.09 * mid + 0.04 * fine
    ms_g = 0.20 + 0.20 * mid + 0.07 * fine
    ms_b = 0.09 + 0.08 * mid + 0.03 * fine
    alb = np.stack([
        rk_r * (1 - moss_mask) + ms_r * moss_mask,
        rk_g * (1 - moss_mask) + ms_g * moss_mask,
        rk_b * (1 - moss_mask) + ms_b * moss_mask,
    ], axis=-1)
    save_jpg(Image.fromarray((alb * 255).clip(0, 255).astype(np.uint8)), "moss_rock_albedo.jpg", 92)
    save_png(height_to_normal(rock_h + moss_mask * 0.12, strength=6.2), "moss_rock_normal.png")
    rough = np.clip(0.58 + 0.30 * moss_mask + 0.14 * (1 - fine), 0.32, 0.96)
    save_jpg(Image.fromarray((rough * 255).astype(np.uint8), mode="L"), "moss_rock_roughness.jpg", 88)

    S = 512

    # Lush mossy forest floor
    g_n = tileable_fbm(S, octaves=5, base_freq=8, seed=307)
    g_f = tileable_fbm(S, octaves=4, base_freq=24, seed=313)
    gf_r = 0.08 + 0.12 * g_n + 0.06 * g_f
    gf_g = 0.22 + 0.24 * g_n + 0.10 * g_f
    gf_b = 0.09 + 0.10 * g_n + 0.04 * g_f
    save_jpg(Image.fromarray((np.stack([gf_r, gf_g, gf_b], axis=-1) * 255).clip(0, 255).astype(np.uint8)), "grass_moss_albedo.jpg", 90)
    save_png(height_to_normal(g_n * 0.6 + g_f * 0.4, strength=3.4), "grass_moss_normal.png")

    # Gnarled dark mossy tree bark
    b_n = tileable_fbm(S, octaves=4, base_freq=6, seed=401)
    ridges = 0.5 + 0.5 * np.sin((np.linspace(0, 1, S)[None, :] * 32.0 + b_n * 4.5) * math.pi)
    b_moss = np.clip((tileable_fbm(S, octaves=3, base_freq=5, seed=419) - 0.58) * 3.0, 0, 1)
    br = (0.16 + 0.14 * ridges) * (1 - b_moss) + 0.10 * b_moss
    bg = (0.12 + 0.11 * ridges) * (1 - b_moss) + 0.26 * b_moss
    bb = (0.10 + 0.09 * ridges) * (1 - b_moss) + 0.10 * b_moss
    save_jpg(Image.fromarray((np.stack([br, bg, bb], axis=-1) * 255).clip(0, 255).astype(np.uint8)), "bark_albedo.jpg", 90)
    save_png(height_to_normal(ridges * 0.7 + b_n * 0.3, strength=4.2), "bark_normal.png")

    # Segmented bamboo culm texture
    BW, BH = 256, 512
    yy, xx = np.mgrid[0:BH, 0:BW]
    grad = 0.5 + 0.5 * np.sin((xx / BW) * math.pi)
    node = np.exp(-(((yy % 128) - 64) / 5.0) ** 2)
    bm_r = (0.20 + 0.18 * grad) * (1 - node * 0.45)
    bm_g = (0.48 + 0.24 * grad) * (1 - node * 0.35)
    bm_b = (0.18 + 0.10 * grad) * (1 - node * 0.45)
    save_jpg(Image.fromarray((np.stack([bm_r, bm_g, bm_b], axis=-1) * 255).clip(0, 255).astype(np.uint8)), "bark_bamboo.jpg", 90)

    # Smooth emerald river cobble bed
    c_cell = tileable_fbm(S, octaves=5, base_freq=10, seed=509)
    cb_r = 0.06 + 0.18 * c_cell
    cb_g = 0.16 + 0.26 * c_cell
    cb_b = 0.14 + 0.24 * c_cell
    save_jpg(Image.fromarray((np.stack([cb_r, cb_g, cb_b], axis=-1) * 255).clip(0, 255).astype(np.uint8)), "river_bed_albedo.jpg", 90)

    # Aerated vertical waterfall foam texture (seamless!)
    wn1 = tileable_fbm(S, octaves=4, base_freq=6, seed=601)
    # Stretch vertically for falling streaks
    pil_st = Image.fromarray((wn1 * 255).astype(np.uint8), mode="L").resize((S, S * 4), Image.Resampling.BICUBIC)
    st_arr = np.asarray(pil_st.crop((0, 0, S, S)), dtype=np.float32) / 255.0
    wn2 = tileable_fbm(S, octaves=3, base_freq=12, seed=617)
    foam = np.clip((st_arr * 0.72 + wn2 * 0.28) * 1.35 - 0.18, 0, 1)
    wf = np.zeros((S, S, 4), dtype=np.uint8)
    wf[:, :, 0] = (170 + 85 * foam).clip(0, 255).astype(np.uint8)
    wf[:, :, 1] = (232 + 23 * foam).clip(0, 255).astype(np.uint8)
    wf[:, :, 2] = 255
    wf[:, :, 3] = (foam * 240).clip(0, 255).astype(np.uint8)
    save_png(Image.fromarray(wf, mode="RGBA"), "waterfall_foam.png")


# ---------------------------------------------------------------------------
# 3. Cyberpunk Armor Plating, Dragon Scales & Holographic Kanji Ads
# ---------------------------------------------------------------------------
def build_cyber_materials():
    S = 512
    # Brushed titanium cyber-armor plating with recessed seams & subtle diagnostic LEDs
    alb = Image.new("RGB", (S, S), (46, 52, 64))
    emi = Image.new("RGB", (S, S), (0, 0, 0))
    rgh = Image.new("L", (S, S), 110)
    hgt = np.full((S, S), 0.78, dtype=np.float32)
    ad = ImageDraw.Draw(alb)
    ed = ImageDraw.Draw(emi)
    rd = ImageDraw.Draw(rgh)

    # Panel grid
    panels = [
        (0, 0, 256, 170), (256, 0, 512, 170),
        (0, 170, 170, 360), (170, 170, 380, 360), (380, 170, 512, 360),
        (0, 360, 320, 512), (320, 360, 512, 512),
    ]
    for (x0, y0, x1, y1) in panels:
        shade = py_rng.randint(-12, 16)
        ad.rectangle([x0 + 3, y0 + 3, x1 - 3, y1 - 3], fill=(48 + shade, 54 + shade, 68 + shade))
        rd.rectangle([x0 + 3, y0 + 3, x1 - 3, y1 - 3], fill=py_rng.randint(75, 130))
        hgt[y0:y0 + 3, x0:x1] = 0.25
        hgt[y0:y1, x0:x0 + 3] = 0.25
        # Corner rivets
        for (rx, ry) in [(x0 + 11, y0 + 11), (x1 - 11, y0 + 11), (x0 + 11, y1 - 11), (x1 - 11, y1 - 11)]:
            ad.ellipse([rx - 3, ry - 3, rx + 3, ry + 3], fill=(92, 102, 118))
            hgt[max(0, ry - 3):min(S, ry + 3), max(0, rx - 3):min(S, rx + 3)] = 0.95
    # Subtle glowing cyber diagnostic strips
    for (lx0, ly, lx1, col) in [(22, 152, 92, (28, 224, 245)), (280, 344, 345, (255, 86, 168)), (340, 488, 430, (255, 198, 62))]:
        ed.rectangle([lx0, ly, lx1, ly + 5], fill=col)
        ad.rectangle([lx0, ly, lx1, ly + 5], fill=col)
    # Brushed horizontal metal micro-grain
    brush = rng.normal(0, 6.0, (S, 1)).astype(np.float32) + rng.normal(0, 2.5, (S, S)).astype(np.float32)
    a_arr = np.asarray(alb, dtype=np.float32) + brush[:, :, None]
    save_jpg(Image.fromarray(a_arr.clip(0, 255).astype(np.uint8)), "cyber_panel_albedo.jpg", 92)
    save_jpg(emi, "cyber_panel_emissive.jpg", 88)
    save_jpg(rgh, "cyber_panel_roughness.jpg", 86)
    save_png(height_to_normal(hgt, strength=4.2), "cyber_panel_normal.png")

    # Hexagonal anodized mechanical dragon scales
    alb_d = Image.new("RGB", (S, S), (24, 30, 42))
    h_d = np.full((S, S), 0.35, dtype=np.float32)
    dd = ImageDraw.Draw(alb_d)
    r = 28
    dx_s = r * 1.65
    dy_s = r * 1.45
    for row in range(-1, int(S / dy_s) + 2):
        for col in range(-1, int(S / dx_s) + 2):
            cx = col * dx_s + (row % 2) * (dx_s * 0.5)
            cy = row * dy_s
            pts = [(cx + math.cos(math.pi / 3 * k + 0.52) * r * 0.88, cy + math.sin(math.pi / 3 * k + 0.52) * r * 0.88) for k in range(6)]
            sh = py_rng.randint(-6, 12)
            dd.polygon(pts, fill=(30 + sh, 40 + sh, 58 + sh), outline=(12, 16, 24))
            # Highlight top bevel edge
            dd.line([pts[3], pts[4], pts[5]], fill=(72 + sh, 96 + sh, 128 + sh), width=2)
            y0, y1 = max(0, int(cy - r * 0.7)), min(S, int(cy + r * 0.7))
            x0, x1 = max(0, int(cx - r * 0.7)), min(S, int(cx + r * 0.7))
            h_d[y0:y1, x0:x1] = 0.88
    save_jpg(alb_d, "dragon_armor_albedo.jpg", 92)
    save_png(height_to_normal(h_d, strength=5.2), "dragon_armor_normal.png")

    # Holographic floating desi billboards
    holo_specs = [
        ("NAMASTE TOKYO", "DESI NIGHT DRIVE", (0, 245, 224), (255, 58, 164)),
        ("BHARAT SKYWAY", "TOKYO DRIFT ZONE", (255, 198, 62), (42, 212, 255)),
    ]
    for idx, (local, en, c1, c2) in enumerate(holo_specs):
        W, H = 512, 256
        img = Image.new("RGBA", (W, H), (8, 16, 28, 148))
        d = ImageDraw.Draw(img)
        # Scanlines
        for y in range(0, H, 6):
            d.line([(0, y), (W, y)], fill=(*c1, 36), width=1)
        d.rectangle([8, 8, W - 9, H - 9], outline=(*c1, 235), width=5)
        d.rectangle([18, 18, W - 19, H - 19], outline=(*c2, 185), width=2)
        f_local = load_font(82, latin_only=True)
        f_en = load_font(28, latin_only=True)
        d.text((34, 42), local, font=f_local, fill=(255, 255, 255, 255), stroke_width=3, stroke_fill=(*c1, 255))
        d.text((40, 174), en, font=f_en, fill=(*c2, 255))
        save_png(img, f"holo_deshi_ad_{idx}.png")


def main():
    print(f"Generating Tokyo cyberpunk & Indian-inspired textures into {OUT_DIR}")
    build_marigold_card()
    build_ginkgo_card()
    build_lush_card()
    build_fern_card()
    build_vine_curtain()
    build_nature_surfaces()
    build_cyber_materials()
    print(f"Done! Total textures in folder: {len(os.listdir(OUT_DIR))}")


if __name__ == "__main__":
    main()
