"""
Procedural high-detail PBR texture and Indian-inspired Tokyo signage generator.
Generates 100% original textures from scratch using numpy + Pillow + Windows fonts.
Output: public/game/textures/
"""

import os
import math
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "public", "game", "textures")
os.makedirs(OUT_DIR, exist_ok=True)

rng = np.random.default_rng(2026)
py_rng = random.Random(2026)

FONT_BOLD_CANDIDATES = [
    r"C:\Windows\Fonts\YuGothB.ttc",
    r"C:\Windows\Fonts\msgothic.ttc",
    r"C:\Windows\Fonts\ARIALUNI.ttf",
]
FONT_MED_CANDIDATES = [
    r"C:\Windows\Fonts\YuGothM.ttc",
    r"C:\Windows\Fonts\YuGothR.ttc",
    r"C:\Windows\Fonts\msgothic.ttc",
]
FONT_LATIN_BOLD = r"C:\Windows\Fonts\arialbd.ttf"


def load_font(size: int, bold: bool = True, latin_only: bool = False) -> ImageFont.FreeTypeFont:
    candidates = [FONT_LATIN_BOLD] if latin_only else (FONT_BOLD_CANDIDATES if bold else FONT_MED_CANDIDATES)
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size, index=0)
            except Exception:
                pass
    return ImageFont.load_default()


def tileable_fbm(size: int, octaves: int = 5, base_freq: int = 4, seed: int = 1) -> np.ndarray:
    """Fast seamlessly tileable fractal Brownian motion in [0, 1]."""
    r = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 0.5
    norm = 0.0
    for i in range(octaves):
        freq = base_freq * (2 ** i)
        if freq > size // 2:
            break
        grid = r.random((freq, freq), dtype=np.float32)
        pil_g = Image.fromarray((grid * 255).astype(np.uint8), mode="L")
        # Wrap padding for seamless resize
        padded = Image.new("L", (freq + 2, freq + 2))
        arr_p = np.pad(grid, 1, mode="wrap")
        pil_p = Image.fromarray((arr_p * 255).astype(np.uint8), mode="L")
        # Resize larger and crop central region to preserve periodicity
        up = pil_p.resize((size + int(2 * size / freq), size + int(2 * size / freq)), Image.Resampling.BICUBIC)
        crop_pad = int(size / freq)
        cropped = up.crop((crop_pad, crop_pad, crop_pad + size, crop_pad + size))
        acc += (np.asarray(cropped, dtype=np.float32) / 255.0) * amp
        norm += amp
        amp *= 0.52
    return np.clip(acc / max(norm, 1e-5), 0.0, 1.0)


def height_to_normal(height: np.ndarray, strength: float = 4.0) -> Image.Image:
    """Tileable Sobel-like derivative heightfield -> tangent-space normal map."""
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
# 1. Asphalt & Road Textures
# ---------------------------------------------------------------------------
def build_asphalt():
    print("  -> asphalt PBR set")
    S = 1024
    macro = tileable_fbm(S, octaves=4, base_freq=4, seed=11)
    mid = tileable_fbm(S, octaves=4, base_freq=16, seed=17)
    fine = rng.normal(0.5, 0.16, (S, S)).astype(np.float32).clip(0, 1)
    specks = (rng.random((S, S)) > 0.965).astype(np.float32)

    # Mineral aggregate darkening
    lum = 0.15 + 0.08 * macro + 0.07 * mid + 0.09 * fine + 0.11 * specks
    # Subtle sealed tar cracks
    crack_img = Image.new("L", (S, S), 0)
    cdraw = ImageDraw.Draw(crack_img)
    for _ in range(18):
        x, y = py_rng.randint(0, S - 1), py_rng.randint(0, S - 1)
        for _step in range(py_rng.randint(15, 45)):
            nx = x + py_rng.randint(-18, 18)
            ny = y + py_rng.randint(-18, 18)
            cdraw.line([(x, y), (nx, ny)], fill=180, width=py_rng.choice([1, 2]))
            cdraw.line([(x - S, y), (nx - S, ny)], fill=180, width=1)
            cdraw.line([(x + S, y), (nx + S, ny)], fill=180, width=1)
            cdraw.line([(x, y - S), (nx, ny - S)], fill=180, width=1)
            cdraw.line([(x, y + S), (nx, ny + S)], fill=180, width=1)
            x, y = nx % S, ny % S
    cracks = np.asarray(crack_img.filter(ImageFilter.GaussianBlur(0.8)), dtype=np.float32) / 255.0
    lum = np.clip(lum * (1.0 - cracks * 0.48), 0.05, 0.6)

    # Cool blue-slate Tokyo asphalt tone
    r = lum * 0.94
    g = lum * 0.97
    b = lum * 1.05
    albedo = np.stack([r, g, b], axis=-1)
    save_jpg(Image.fromarray((albedo * 255).clip(0, 255).astype(np.uint8)), "asphalt_albedo.jpg", 90)

    height = 0.55 * fine + 0.30 * mid + 0.15 * specks - 0.5 * cracks
    save_png(height_to_normal(height, strength=4.2), "asphalt_normal.png")

    # Roughness: worn aggregate slightly smoother, cracks rougher
    rough = np.clip(0.58 + 0.25 * (1.0 - macro) + 0.18 * fine - 0.16 * specks + 0.2 * cracks, 0.22, 0.95)
    save_jpg(Image.fromarray((rough * 255).astype(np.uint8), mode="L"), "asphalt_roughness.jpg", 88)

    # Puddle mask (smooth organic pools)
    puddle_raw = tileable_fbm(S, octaves=4, base_freq=3, seed=42)
    puddle_raw2 = tileable_fbm(S, octaves=3, base_freq=6, seed=77)
    puddle = np.clip((puddle_raw * 0.72 + puddle_raw2 * 0.28 - 0.42) * 3.2, 0.0, 1.0)
    puddle_img = Image.fromarray((puddle * 255).astype(np.uint8), mode="L").filter(ImageFilter.GaussianBlur(2.0))
    save_jpg(puddle_img, "asphalt_puddle.jpg", 90)

    # Road boulevard tile (lanes running along V / Y)
    base_alb = Image.fromarray((albedo * 255).clip(0, 255).astype(np.uint8))
    # Subtle longitudinal tire wear bands across 4 lanes
    arr = np.asarray(base_alb, dtype=np.float32)
    xs = np.linspace(0, 1, S)[None, :]
    wear = np.zeros((1, S), dtype=np.float32)
    for lc in [0.125, 0.375, 0.625, 0.875]:
        wear += np.exp(-((xs - (lc - 0.045)) / 0.025) ** 2)
        wear += np.exp(-((xs - (lc + 0.045)) / 0.025) ** 2)
    arr = arr * (1.0 - 0.14 * wear[:, :, None])
    road = Image.fromarray(arr.clip(0, 255).astype(np.uint8))
    dr = ImageDraw.Draw(road)
    white = (228, 232, 238)
    yellow = (232, 178, 38)
    # Outer white shoulder lines
    dr.rectangle([20, 0, 32, S], fill=white)
    dr.rectangle([S - 32, 0, S - 20, S], fill=white)
    # Double yellow center line (Japanese major avenue)
    dr.rectangle([S // 2 - 14, 0, S // 2 - 4, S], fill=yellow)
    dr.rectangle([S // 2 + 4, 0, S // 2 + 14, S], fill=yellow)
    # Dashed white lane dividers
    for lx in [S // 4, (3 * S) // 4]:
        for y in range(28, S, 128):
            dr.rectangle([lx - 5, y, lx + 5, y + 62], fill=white)
    # Subtle weathering overlay onto lines
    line_arr = np.asarray(road, dtype=np.float32)
    grit = 0.82 + 0.18 * mid[:, :, None]
    line_arr = line_arr * grit
    save_jpg(Image.fromarray(line_arr.clip(0, 255).astype(np.uint8)), "road_boulevard.jpg", 92)

    # Expressway road (darker porous drainage asphalt, crisp dashed lanes, Japanese stencil)
    exp_arr = (albedo * 0.78 * 255).clip(0, 255) * (1.0 - 0.12 * wear[:, :, None])
    exp = Image.fromarray(exp_arr.clip(0, 255).astype(np.uint8))
    ed = ImageDraw.Draw(exp)
    ed.rectangle([16, 0, 30, S], fill=(235, 235, 235))
    ed.rectangle([S - 30, 0, S - 16, S], fill=(235, 235, 235))
    for lx in [S // 3, (2 * S) // 3]:
        for y in range(20, S, 128):
            ed.rectangle([lx - 5, y, lx + 5, y + 58], fill=(235, 238, 240))
    # Painted 60 speed stencil in middle lane (subtle authentic Japanese highway)
    f_st = load_font(96, bold=True)
    ed.text((S // 2 - 58, 400), "60", font=f_st, fill=(215, 218, 222))
    save_jpg(exp, "road_expressway.jpg", 92)

    # Shibuya scramble crosswalk RGBA decal
    cw = Image.new("RGBA", (1024, 512), (0, 0, 0, 0))
    cwd = ImageDraw.Draw(cw)
    stripe_count = 16
    step = 1024 // stripe_count
    for i in range(stripe_count):
        x0 = i * step + 10
        x1 = x0 + step - 24
        cwd.rectangle([x0, 24, x1, 488], fill=(238, 240, 244, 228))
    # Weathered scuffs
    cw_arr = np.asarray(cw, dtype=np.float32)
    scuff = tileable_fbm(512, octaves=3, base_freq=8, seed=91)
    scuff_w = np.tile(scuff, (1, 2))
    cw_arr[:, :, 3] = cw_arr[:, :, 3] * np.clip(0.65 + 0.55 * scuff_w, 0.25, 1.0)
    save_png(Image.fromarray(cw_arr.astype(np.uint8), mode="RGBA"), "scramble_crosswalk.png")


# ---------------------------------------------------------------------------
# 2. Sidewalk PBR (Japanese interlocking tiles + yellow tactile braille strip)
# ---------------------------------------------------------------------------
def build_sidewalk():
    print("  -> sidewalk PBR set")
    S = 512
    grid_n = 8
    tile = S // grid_n
    alb = np.full((S, S, 3), 132.0, dtype=np.float32)
    hgt = np.full((S, S), 0.72, dtype=np.float32)
    noise = tileable_fbm(S, octaves=4, base_freq=8, seed=29)
    fine = rng.normal(0.0, 1.0, (S, S)).astype(np.float32)

    for gy in range(grid_n):
        for gx in range(grid_n):
            v = py_rng.uniform(-14, 14)
            y0, y1 = gy * tile, (gy + 1) * tile
            x0, x1 = gx * tile, (gx + 1) * tile
            alb[y0:y1, x0:x1, 0] += v
            alb[y0:y1, x0:x1, 1] += v + 1
            alb[y0:y1, x0:x1, 2] += v + 4
            # Joint grooves
            alb[y0:y0 + 2, x0:x1] *= 0.52
            alb[y0:y1, x0:x0 + 2] *= 0.52
            hgt[y0:y0 + 3, x0:x1] = 0.22
            hgt[y0:y1, x0:x0 + 3] = 0.22

    alb += (noise[:, :, None] - 0.5) * 26.0 + fine[:, :, None] * 4.0

    # Iconic yellow tactile paving strip near curb edge
    tx0, tx1 = 36, 94
    alb[:, tx0:tx1, 0] = 228 + (noise[:, tx0:tx1] - 0.5) * 24
    alb[:, tx0:tx1, 1] = 188 + (noise[:, tx0:tx1] - 0.5) * 20
    alb[:, tx0:tx1, 2] = 34 + (noise[:, tx0:tx1] - 0.5) * 14
    for rx in range(tx0 + 8, tx1 - 6, 12):
        hgt[:, rx:rx + 5] = 0.96
        alb[:, rx:rx + 5] *= 1.06

    save_jpg(Image.fromarray(alb.clip(0, 255).astype(np.uint8)), "sidewalk_albedo.jpg", 90)
    save_png(height_to_normal(hgt + fine * 0.025, strength=3.6), "sidewalk_normal.png")
    rough = np.clip(0.55 + (1.0 - noise) * 0.28 + (hgt < 0.3) * 0.25, 0.25, 0.95)
    save_jpg(Image.fromarray((rough * 255).astype(np.uint8), mode="L"), "sidewalk_roughness.jpg", 88)


# ---------------------------------------------------------------------------
# 3. Building Facades (Albedo + Emissive + Roughness + Normal)
# ---------------------------------------------------------------------------
def build_facade_set(name: str, style: str):
    S = 1024
    alb = Image.new("RGB", (S, S), (48, 52, 60))
    emi = Image.new("RGB", (S, S), (0, 0, 0))
    rgh = Image.new("L", (S, S), 170)
    hgt = np.full((S, S), 0.72, dtype=np.float32)

    ad = ImageDraw.Draw(alb)
    ed = ImageDraw.Draw(emi)
    rd = ImageDraw.Draw(rgh)

    if style == "glass":
        cols, rows = 12, 16
        base_col = (34, 48, 68)
        mullion_col = (68, 78, 92)
        spandrel_col = (24, 34, 48)
        lit_prob = 0.44
        palettes = [
            (255, 224, 175), (210, 232, 255), (255, 206, 148),
            (180, 225, 255), (255, 240, 212), (255, 188, 128),
        ]
    elif style == "concrete":
        cols, rows = 8, 12
        base_col = (118, 118, 116)
        mullion_col = (84, 86, 88)
        spandrel_col = (102, 102, 100)
        lit_prob = 0.36
        palettes = [
            (255, 210, 145), (255, 194, 122), (225, 235, 248), (255, 230, 180)
        ]
    elif style == "tile":
        cols, rows = 10, 14
        base_col = (146, 124, 106)
        mullion_col = (70, 62, 58)
        spandrel_col = (128, 108, 92)
        lit_prob = 0.42
        palettes = [
            (255, 212, 148), (255, 192, 118), (205, 236, 255), (255, 228, 175),
            (255, 145, 95),
        ]
    else:  # arcade
        cols, rows = 6, 10
        base_col = (44, 42, 58)
        mullion_col = (72, 68, 90)
        spandrel_col = (34, 32, 48)
        lit_prob = 0.72
        palettes = [
            (255, 95, 175), (85, 225, 255), (255, 200, 90), (255, 235, 205),
            (150, 255, 195), (195, 120, 255),
        ]

    ad.rectangle([0, 0, S, S], fill=base_col)
    cw = S / cols
    rh = S / rows

    for ry in range(rows):
        y0 = int(ry * rh)
        y1 = int((ry + 1) * rh)
        # Floor spandrel band
        band_h = max(8, int(rh * (0.28 if style != "glass" else 0.26)))
        ad.rectangle([0, y0, S, y0 + band_h], fill=spandrel_col)
        hgt[y0:y0 + band_h, :] = 0.85 if style == "concrete" else 0.78
        if style == "concrete":
            # Balcony slab lip
            ad.rectangle([0, y0 + band_h - 6, S, y0 + band_h], fill=(142, 142, 138))
            hgt[y0 + band_h - 6:y0 + band_h, :] = 0.96
            rd.rectangle([0, y0, S, y0 + band_h], fill=215)
        elif style == "tile":
            # Tile horizontal courses + subtle rain grime
            for ty in range(y0, y0 + band_h, 6):
                ad.line([(0, ty), (S, ty)], fill=(116, 98, 84), width=1)
            rd.rectangle([0, y0, S, y0 + band_h], fill=175)
        elif style == "arcade":
            # Horizontal neon accent strip on every 2nd floor (emissive only, subtle metal trim in daylight)
            if ry % 2 == 0:
                ncol = py_rng.choice([(255, 62, 158), (42, 215, 255), (255, 192, 42)])
                ed.rectangle([0, y0 + 2, S, y0 + 7], fill=ncol)
                ad.rectangle([0, y0 + 2, S, y0 + 7], fill=(82, 84, 98))
            rd.rectangle([0, y0, S, y0 + band_h], fill=140)
        else:
            rd.rectangle([0, y0, S, y0 + band_h], fill=65)

        floor_bias = py_rng.uniform(0.6, 1.35)
        for cx in range(cols):
            x0 = int(cx * cw)
            x1 = int((cx + 1) * cw)
            pad_x = int(cw * (0.08 if style == "glass" else 0.14))
            wx0, wx1 = x0 + pad_x, x1 - pad_x
            wy0, wy1 = y0 + band_h + 3, y1 - 5
            if wx1 <= wx0 or wy1 <= wy0:
                continue

            # Window glass recess
            glass_base = (
                py_rng.randint(18, 30),
                py_rng.randint(28, 44),
                py_rng.randint(44, 68),
            )
            ad.rectangle([wx0, wy0, wx1, wy1], fill=glass_base)
            rd.rectangle([wx0, wy0, wx1, wy1], fill=18)  # crisp glossy glass!
            hgt[wy0:wy1, wx0:wx1] = 0.28

            # Mullions
            ad.rectangle([x0, y0, x0 + 4, y1], fill=mullion_col)
            hgt[y0:y1, x0:x0 + 4] = 0.90

            # Lit interior room detail — placed strictly in emissive map so daytime windows stay clean architectural glass!
            if py_rng.random() < lit_prob * floor_bias:
                col = py_rng.choice(palettes)
                intensity = py_rng.uniform(0.45, 1.0)
                c_lit = tuple(int(c * intensity) for c in col)
                c_dim = tuple(int(c * intensity * 0.45) for c in col)
                ed.rectangle([wx0 + 2, wy0 + 2, wx1 - 2, wy1 - 2], fill=c_dim)
                ed.rectangle([wx0 + 2, wy0 + 2, wx1 - 2, wy0 + int((wy1 - wy0) * 0.55)], fill=c_lit)
                if py_rng.random() < 0.55:
                    bh = int((wy1 - wy0) * py_rng.uniform(0.18, 0.48))
                    ed.rectangle([wx0 + 2, wy0 + 2, wx1 - 2, wy0 + bh], fill=(22, 24, 30))
                if py_rng.random() < 0.4:
                    mx = (wx0 + wx1) // 2
                    ed.rectangle([mx - 2, wy0, mx + 2, wy1], fill=(16, 18, 24))
                # Subtle sky-like reflection gradient in albedo for crisp daytime skyscrapers
                ad.rectangle([wx0 + 2, wy0 + 2, wx1 - 2, wy0 + (wy1 - wy0) // 2],
                             fill=tuple(min(255, c + 20) for c in glass_base))
            else:
                # Subtle interior reflection gradient
                ad.rectangle([wx0 + 2, wy0 + 2, wx1 - 2, wy0 + (wy1 - wy0) // 2],
                             fill=tuple(min(255, c + 14) for c in glass_base))

    # Weathering grime pass
    grime = tileable_fbm(S, octaves=4, base_freq=6, seed=hash(name) % 9999)
    a_arr = np.asarray(alb, dtype=np.float32) * (0.86 + 0.18 * grime[:, :, None])
    save_jpg(Image.fromarray(a_arr.clip(0, 255).astype(np.uint8)), f"facade_{name}_albedo.jpg", 90)
    save_jpg(emi.filter(ImageFilter.GaussianBlur(0.6)), f"facade_{name}_emissive.jpg", 88)
    save_jpg(rgh, f"facade_{name}_roughness.jpg", 86)
    save_png(height_to_normal(hgt, strength=3.4), f"facade_{name}_normal.png")


# ---------------------------------------------------------------------------
# 4. Desi Vertical Neon Signs & Giant Tokyo Media Screens
# ---------------------------------------------------------------------------
def build_neon_signs():
    print("  -> Indian-inspired vertical neon signs & giant LED screens")
    vert_specs = [
        ("CHAI", "CHAI 24H", (195, 18, 28), (255, 240, 210), (255, 85, 65)),
        ("MASALA", "BOLLYWOOD", (18, 28, 128), (255, 255, 255), (0, 238, 255)),
        ("DESI", "DESI ARCADE", (118, 12, 138), (255, 230, 68), (255, 68, 210)),
        ("BAZAAR", "MASALA BITES", (24, 16, 12), (255, 198, 72), (255, 92, 28)),
        ("RANG", "COLOUR HOUSE", (12, 118, 86), (255, 255, 255), (90, 255, 190)),
        ("BHARAT", "BHARAT TECH", (10, 56, 148), (255, 255, 90), (88, 200, 255)),
        ("MELA", "BOLLYWOOD", (168, 18, 92), (255, 240, 120), (255, 110, 200)),
        ("GULAB", "CHAI HOUSE", (26, 20, 28), (255, 224, 168), (255, 150, 72)),
    ]
    for idx, (local, en, bg, fg, border) in enumerate(vert_specs):
        W, H = 256, 1024
        img = Image.new("RGB", (W, H), bg)
        d = ImageDraw.Draw(img)
        # Double neon border
        d.rectangle([8, 8, W - 9, H - 9], outline=border, width=10)
        d.rectangle([24, 24, W - 25, H - 25], outline=fg, width=3)
        # Subtle horizontal scanline glow
        arr = np.asarray(img, dtype=np.float32)
        yy = np.linspace(0, 1, H)[:, None, None]
        arr *= (0.86 + 0.25 * np.sin(yy * math.pi))
        img = Image.fromarray(arr.clip(0, 255).astype(np.uint8))
        d = ImageDraw.Draw(img)

        f_local = load_font(122, bold=True, latin_only=True)
        chars = list(local.replace(" ", ""))
        total_h = len(chars) * 142
        y_start = max(48, (H - 120 - total_h) // 2)
        for ci, ch in enumerate(chars):
            cy = y_start + ci * 142
            bbox = d.textbbox((0, 0), ch, font=f_local)
            tw = bbox[2] - bbox[0]
            tx = (W - tw) // 2
            # Outer neon halo stroke
            d.text((tx, cy), ch, font=f_local, fill=fg, stroke_width=4, stroke_fill=border)
        f_en = load_font(34, bold=True, latin_only=True)
        eb = d.textbbox((0, 0), en, font=f_en)
        d.rectangle([20, H - 102, W - 20, H - 36], fill=border)
        d.text(((W - (eb[2] - eb[0])) // 2, H - 88), en, font=f_en, fill=(10, 12, 18))
        save_jpg(img, f"sign_vert_{idx}.jpg", 90)

    # Giant curved LED screens (1024x512)
    screen_specs = [
        ("NAMASTE TOKYO", "DESI NIGHT DRIVE 2026", "LIVE NOW", (14, 10, 48), (255, 58, 152), (56, 224, 255)),
        ("BHARAT GT", "NEON EXPRESS UNLOCKED", "EXPERIENCE SPEED", (8, 22, 54), (42, 168, 255), (255, 212, 68)),
        ("MASALA ROTARY", "TOKYO SPECIAL EDITION", "TOKYO EDITION", (46, 6, 12), (255, 42, 58), (255, 240, 215)),
        ("DESI BEATS", "TOKYO NIGHT SOUND FEST", "MIDNIGHT FM 88.4", (18, 6, 42), (186, 68, 255), (68, 255, 198)),
    ]
    for idx, (title, local_sub, tag, bg, c1, c2) in enumerate(screen_specs):
        W, H = 1024, 512
        yy, xx = np.mgrid[0:H, 0:W]
        diag = (xx / W) * 0.7 + (yy / H) * 0.3
        grad = np.zeros((H, W, 3), dtype=np.float32)
        for ch in range(3):
            grad[:, :, ch] = bg[ch] * (1.0 - diag * 0.5) + c1[ch] * (0.28 * np.exp(-((diag - 0.65) / 0.35) ** 2))
            grad[:, :, ch] += c2[ch] * (0.22 * np.exp(-((xx / W - 0.82) / 0.25) ** 2))
        # Subtle speed streaks
        for si in range(9):
            sy = (si * 57 + 20) % H
            mask = (np.abs(yy - sy) < 3) & (xx > si * 60)
            grad[mask] = grad[mask] * 0.5 + np.array(c2) * 0.5
        img = Image.fromarray(grad.clip(0, 255).astype(np.uint8))
        d = ImageDraw.Draw(img)
        d.rectangle([14, 14, W - 15, H - 15], outline=c2, width=6)
        # Decorative sun/circle graphic
        d.ellipse([690, 86, 950, 346], fill=c1, outline=(255, 255, 255), width=6)
        d.line([(650, 220), (990, 220)], fill=c2, width=10)
        f_big = load_font(118, bold=True, latin_only=True)
        f_local = load_font(52, bold=True, latin_only=True)
        f_tag = load_font(34, bold=True, latin_only=True)
        d.text((54, 84), title, font=f_big, fill=(255, 255, 255), stroke_width=4, stroke_fill=c1)
        d.text((58, 254), local_sub, font=f_local, fill=c2)
        d.rectangle([58, 358, 430, 424], fill=c1)
        d.text((82, 372), tag, font=f_tag, fill=(255, 255, 255))
        save_jpg(img, f"screen_media_{idx}.jpg", 92)


# ---------------------------------------------------------------------------
# 5. Indian-Inspired Storefronts & Tokyo Ring Road Gantries
# ---------------------------------------------------------------------------
def build_storefronts():
    print("  -> desi storefronts & Tokyo highway gantries")
    specs = [
        ("CHAI STOP", "CHAI & SNACKS", (12, 162, 118), (242, 128, 26), (255, 250, 240)),
        ("MASALA KITCHEN", "STREET FOOD", (162, 22, 26), (28, 16, 16), (255, 215, 138)),
        ("DESI ROASTERY", "CHAI HOUSE", (36, 26, 22), (196, 142, 72), (255, 232, 190)),
        ("BHARAT TECH", "ELECTRONICS", (18, 62, 152), (255, 214, 34), (242, 248, 255)),
    ]
    for idx, (local, en, c_main, c_acc, c_lit) in enumerate(specs):
        W, H = 1024, 384
        img = Image.new("RGB", (W, H), (22, 24, 30))
        d = ImageDraw.Draw(img)
        # Top fascia signboard
        d.rectangle([0, 0, W, 118], fill=c_main)
        d.rectangle([0, 96, W, 118], fill=c_acc)
        if idx == 0:  # Indian tricolor band with a simple navy wheel
            d.rectangle([0, 82, W, 96], fill=(242, 128, 26))
            d.rectangle([0, 96, W, 110], fill=(248, 248, 248))
            d.rectangle([0, 110, W, 124], fill=(12, 162, 118))
            d.ellipse([496, 97, 528, 109], outline=(0, 0, 128), width=3)
        f_local = load_font(58, bold=True, latin_only=True)
        f_en = load_font(28, bold=True, latin_only=True)
        d.text((42, 16), local, font=f_local, fill=(255, 255, 255))
        d.text((640, 34), en, font=f_en, fill=c_lit)
        # Bright interior window displays
        for bx in [36, 368, 700]:
            d.rectangle([bx, 148, bx + 288, 360], fill=c_lit)
            # Interior shelves / silhouettes
            for sy in [202, 252, 302]:
                d.rectangle([bx + 12, sy, bx + 276, sy + 10], fill=(140, 130, 125))
                for ix in range(bx + 18, bx + 260, 26):
                    icol = py_rng.choice([(220, 62, 62), (48, 152, 224), (240, 188, 42), (72, 184, 96), (228, 224, 212)])
                    d.rectangle([ix, sy - 26, ix + 18, sy], fill=icol)
            # Glass mullions
            d.rectangle([bx, 148, bx + 288, 360], outline=(48, 52, 62), width=8)
            d.line([(bx + 144, 148), (bx + 144, 360)], fill=(48, 52, 62), width=6)
        save_jpg(img, f"storefront_{idx}.jpg", 92)

    # Tokyo Ring Expressway overhead green gantries (1024x320)
    gantries = [
        ("C1", "TOKYO RING ROAD", "SHIBUYA  ↑  EXIT 300m"),
        ("4", "SHINJUKU · GINZA", "SHINJUKU   1.2 km  ↑"),
        ("B", "TOKYO BAY ROAD", "BAYSHORE / ODAIBA  →"),
        ("C1", "TOWER · GINZA", "TOKYO TOWER / GINZA  ←"),
    ]
    for idx, (shield, local, en) in enumerate(gantries):
        W, H = 1024, 320
        img = Image.new("RGB", (W, H), (0, 108, 62))
        d = ImageDraw.Draw(img)
        d.rectangle([14, 14, W - 15, H - 15], outline=(245, 248, 246), width=10)
        # Route shield badge
        d.rounded_rectangle([48, 68, 200, 252], radius=24, fill=(245, 248, 246), outline=(255, 255, 255), width=2)
        d.rounded_rectangle([60, 80, 188, 240], radius=18, fill=(0, 86, 52))
        f_sh = load_font(78, bold=True, latin_only=True)
        sb = d.textbbox((0, 0), shield, font=f_sh)
        d.text((124 - (sb[2] - sb[0]) // 2, 114), shield, font=f_sh, fill=(255, 255, 255))

        f_local = load_font(74, bold=True, latin_only=True)
        f_en = load_font(44, bold=True, latin_only=True)
        d.text((238, 72), local, font=f_local, fill=(255, 255, 255))
        d.text((242, 186), en, font=f_en, fill=(235, 248, 238))
        save_jpg(img, f"gantry_{idx}.jpg", 92)


# ---------------------------------------------------------------------------
# 6. Props, Concrete, Vending Machine, Plates, Particles
# ---------------------------------------------------------------------------
def build_props():
    print("  -> vending machine, concrete pier, plates, particles")
    # Vending machine front
    W, H = 320, 512
    vm = Image.new("RGB", (W, H), (225, 230, 236))
    d = ImageDraw.Draw(vm)
    d.rectangle([0, 0, W, 62], fill=(20, 92, 204))
    f_d = load_font(34, bold=True, latin_only=True)
    d.text((92, 14), "DRINK", font=f_d, fill=(255, 255, 255))
    # Lit display box
    d.rectangle([18, 74, W - 18, 318], fill=(246, 250, 255), outline=(140, 148, 160), width=4)
    can_cols = [(220, 38, 42), (38, 152, 232), (242, 188, 32), (26, 168, 92), (108, 62, 34), (242, 108, 156), (48, 52, 66)]
    for ry in range(3):
        sy = 96 + ry * 72
        d.rectangle([26, sy + 48, W - 26, sy + 60], fill=(18, 48, 102) if ry == 0 else (204, 38, 46))
        for cx in range(7):
            bx = 34 + cx * 37
            col = py_rng.choice(can_cols)
            d.rounded_rectangle([bx, sy + 2, bx + 26, sy + 44], radius=5, fill=col)
            d.rectangle([bx + 4, sy + 16, bx + 22, sy + 24], fill=(245, 245, 245))
    # Dispenser bay
    d.rounded_rectangle([24, 360, W - 24, 468], radius=12, fill=(32, 36, 44))
    d.rectangle([38, 376, W - 38, 412], fill=(62, 68, 80))
    # Coin slot panel
    d.rectangle([232, 328, 294, 352], fill=(24, 28, 36))
    save_jpg(vm, "vending_front.jpg", 92)

    # Concrete pier + rain streaks
    S = 512
    c_n = tileable_fbm(S, octaves=4, base_freq=6, seed=108)
    streaks = tileable_fbm(S, octaves=3, base_freq=16, seed=119)
    streaks_v = np.mean(streaks, axis=0, keepdims=True)
    lum = 0.56 + 0.16 * c_n - 0.14 * streaks_v
    conc = np.stack([lum * 0.98, lum * 0.99, lum * 1.02], axis=-1).clip(0, 1) * 255
    c_img = Image.fromarray(conc.astype(np.uint8))
    cd = ImageDraw.Draw(c_img)
    # Panel seams & tie holes
    for sy in [128, 256, 384]:
        cd.line([(0, sy), (S, sy)], fill=(96, 98, 102), width=2)
    for hy in range(64, S, 128):
        for hx in range(64, S, 128):
            cd.ellipse([hx - 4, hy - 4, hx + 4, hy + 4], fill=(82, 84, 88))
    # Bottom hazard diagonal stripes
    hy0 = S - 56
    cd.rectangle([0, hy0, S, S], fill=(235, 190, 28))
    for sx in range(-64, S + 64, 48):
        cd.polygon([(sx, S), (sx + 24, S), (sx + 58, hy0), (sx + 34, hy0)], fill=(26, 28, 32))
    save_jpg(c_img, "concrete_pier.jpg", 90)
    save_png(height_to_normal(c_n, strength=2.4), "concrete_pier_normal.png")

    # Carbon fiber weave
    CS = 256
    yy, xx = np.mgrid[0:CS, 0:CS]
    cell = ((xx // 8) + (yy // 8)) % 2
    sub = np.where(cell == 0, np.sin((xx % 8) / 8 * math.pi), np.sin((yy % 8) / 8 * math.pi))
    cf = (16 + 34 * sub).clip(0, 255).astype(np.uint8)
    save_jpg(Image.fromarray(np.stack([cf, cf, cf + 4], axis=-1)), "carbon_fiber.jpg", 92)

    # License plates
    for idx, (top, num, bg, fg) in enumerate([
        ("TOKYO 300", "MH 12 AB 26", (242, 245, 240), (14, 78, 42)),
        ("TOKYO 330", "DL 08 XY 88", (242, 245, 240), (14, 78, 42)),
    ]):
        pl = Image.new("RGB", (512, 256), bg)
        pd = ImageDraw.Draw(pl)
        pd.rectangle([8, 8, 504, 248], outline=fg, width=6)
        pd.text((130, 24), top, font=load_font(54, bold=True), fill=fg)
        pd.text((48, 108), num, font=load_font(96, bold=True), fill=fg)
        save_jpg(pl, f"license_plate_{idx}.jpg", 92)

    # Soft radial puff / flare / Indian marigold petal sprites
    PS = 128
    yy, xx = np.mgrid[-1:1:complex(PS), -1:1:complex(PS)]
    r = np.sqrt(xx * xx + yy * yy)

    # Smoke / spray puff
    puff_n = tileable_fbm(PS, octaves=3, base_freq=4, seed=55)
    alpha = np.clip(np.maximum(0.0, 1.0 - r) ** 1.7 * (0.65 + 0.55 * puff_n), 0.0, 1.0)
    puff = np.zeros((PS, PS, 4), dtype=np.uint8)
    puff[:, :, :3] = 242
    puff[:, :, 3] = (alpha * 220).astype(np.uint8)
    save_png(Image.fromarray(puff, mode="RGBA"), "smoke_puff.png")

    # Light flare glow
    flare_a = np.clip(np.exp(-(r * r) * 5.2), 0.0, 1.0)
    flare = np.zeros((PS, PS, 4), dtype=np.uint8)
    flare[:, :, :3] = 255
    flare[:, :, 3] = (flare_a * 255).astype(np.uint8)
    save_png(Image.fromarray(flare, mode="RGBA"), "light_flare.png")

    # Saffron-and-gold marigold petal
    pet = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pet)
    pd.ellipse([9, 10, 55, 55], fill=(255, 153, 35, 245))
    pd.ellipse([18, 18, 46, 48], fill=(255, 198, 62, 235))
    pd.ellipse([26, 25, 38, 41], fill=(255, 234, 132, 245))
    save_png(pet.filter(ImageFilter.GaussianBlur(0.7)), "marigold_petal.png")

    # Tileable multi-ring rain ripple normal map
    RS = 256
    yy, xx = np.mgrid[0:RS, 0:RS] / RS
    rip = np.zeros((RS, RS), dtype=np.float32)
    for _ in range(14):
        cx, cy = py_rng.random(), py_rng.random()
        dx = np.abs(xx - cx)
        dx = np.minimum(dx, 1.0 - dx)
        dy = np.abs(yy - cy)
        dy = np.minimum(dy, 1.0 - dy)
        dist = np.sqrt(dx * dx + dy * dy)
        rad = py_rng.uniform(0.05, 0.16)
        ring = np.sin((dist - rad) * 90.0) * np.exp(-((dist - rad) / 0.022) ** 2)
        rip += ring * 0.55
    save_png(height_to_normal(rip, strength=5.0), "ripple_normal.png")


def main():
    print(f"Generating textures into {OUT_DIR}")
    build_asphalt()
    build_sidewalk()
    for n, s in [("glass", "glass"), ("concrete", "concrete"), ("tile", "tile"), ("arcade", "arcade")]:
        print(f"  -> facade_{n} PBR set")
        build_facade_set(n, s)
    build_neon_signs()
    build_storefronts()
    build_props()
    files = os.listdir(OUT_DIR)
    print(f"Done! Generated {len(files)} texture files.")


if __name__ == "__main__":
    main()
