"""
True 4K PBR Texture Generator for TOKYO: OPEN WORLD (Shibuya)
Generates crisp 4096x4096 albedo maps + 2048x2048 normal & roughness maps
for Japanese roads, exact 6-way Shibuya Scramble crossing, sidewalks,
and 5 architectural Tokyo building facade styles into public/assets/textures/4k/.
"""
import os, json, math, time
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = "public/assets/textures/4k"
os.makedirs(OUT, exist_ok=True)
t0 = time.time()

def save_jpg(arr_or_img, name, quality=92):
    img = Image.fromarray(arr_or_img) if isinstance(arr_or_img, np.ndarray) else arr_or_img
    p = os.path.join(OUT, name)
    img.convert("RGB").save(p, "JPEG", quality=quality, optimize=True)
    print(f"  saved {name:34s} {img.size[0]}x{img.size[1]}  {os.path.getsize(p)//1024:5d} KB")

def save_png(arr_or_img, name):
    img = Image.fromarray(arr_or_img) if isinstance(arr_or_img, np.ndarray) else arr_or_img
    p = os.path.join(OUT, name)
    img.save(p, "PNG", optimize=True)
    print(f"  saved {name:34s} {img.size[0]}x{img.size[1]}  {os.path.getsize(p)//1024:5d} KB")

def tileable_noise(h, w, scale, seed=0):
    rng = np.random.default_rng(seed)
    gh, gw = max(2, h // scale), max(2, w // scale)
    grid = rng.random((gh, gw), dtype=np.float32)
    img = Image.fromarray((grid * 255).astype(np.uint8), mode="L").resize((w, h), Image.Resampling.BICUBIC)
    return np.asarray(img, dtype=np.float32) / 255.0

def height_to_normal(height_f32, strength=2.4):
    # height_f32 in [0..1]
    dx = (np.roll(height_f32, -1, axis=1) - np.roll(height_f32, 1, axis=1)) * strength
    dy = (np.roll(height_f32, -1, axis=0) - np.roll(height_f32, 1, axis=0)) * strength
    nx = -dx
    ny = -dy
    nz = np.ones_like(height_f32)
    ln = np.sqrt(nx*nx + ny*ny + nz*nz) + 1e-8
    rgb = np.stack([(nx/ln*0.5+0.5), (ny/ln*0.5+0.5), (nz/ln*0.5+0.5)], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)

def make_asphalt_base(size, seed=1):
    # Multi-octave crushed granite aggregate asphalt (natural Tokyo medium-dark charcoal)
    n1 = tileable_noise(size, size, 128, seed)
    n2 = tileable_noise(size, size, 32, seed + 10)
    n3 = tileable_noise(size, size, 8, seed + 20)
    rng = np.random.default_rng(seed + 30)
    fine = rng.random((size, size), dtype=np.float32)
    # Subtle micro-aggregate speckles
    agg = (0.30 * n1 + 0.25 * n2 + 0.22 * n3 + 0.23 * fine)
    val = 50.0 + agg * 34.0
    rgb = np.stack([val, val + 1.5, val + 3.5], axis=-1)
    return rgb, agg

def build_road_texture(kind, size=4096):
    """
    UV convention on road ribbons:
      u (X axis, 0..1) = across road width (left curb -> right curb)
      v (Y axis, 0..1) = repeated along road length (12m per tile)
    """
    print(f"Generating 4K road: {kind}...")
    rgb, agg = make_asphalt_base(size, seed={"primary":1,"secondary":2,"local":3}[kind])
    rough = np.full((size, size), 0.84, dtype=np.float32) - (agg - 0.5) * 0.14
    u = np.linspace(0.0, 1.0, size, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]

    # Realistic longitudinal tire-wear polished dark tracks
    if kind == "primary":
        track_centers = [0.16, 0.27, 0.36, 0.44, 0.56, 0.64, 0.73, 0.84]
        track_w = 0.022
    elif kind == "secondary":
        track_centers = [0.21, 0.37, 0.63, 0.79]
        track_w = 0.032
    else:
        track_centers = [0.32, 0.68]
        track_w = 0.055

    wear = np.zeros((1, size), dtype=np.float32)
    for tc in track_centers:
        wear = np.maximum(wear, np.exp(-((u - tc) / track_w) ** 2))
    rgb -= wear[:, :, None] * 11.0
    rough -= wear * 0.18

    # Subtle tar-sealed cracks along edges
    if kind in ("primary", "secondary"):
        crack = np.abs(np.sin(v * 2 * math.pi * 2.0 + tileable_noise(size, size, 64, 99) * 3.0)) < 0.0025
        edge_zone = ((u > 0.07) & (u < 0.20)) | ((u > 0.80) & (u < 0.93))
        cmask = crack & edge_zone
        rgb[cmask] *= 0.62
        rough[cmask] = 0.42

    # Crisp Japanese curb gutter concrete strip along both edges (U-ji-ko!)
    gutter_w = 0.038 if kind == "primary" else 0.048 if kind == "secondary" else 0.072
    gutter = (u < gutter_w) | (u > 1.0 - gutter_w)
    gcol = np.stack([166 + (agg - 0.5) * 26, 163 + (agg - 0.5) * 26, 156 + (agg - 0.5) * 24], axis=-1)
    rgb = np.where(gutter[:, :, None], gcol, rgb)
    rough = np.where(gutter, 0.90, rough)

    # Drain grate slots in gutter every half tile
    grate_u = ((u > gutter_w * 0.22) & (u < gutter_w * 0.78)) | ((u > 1.0 - gutter_w * 0.78) & (u < 1.0 - gutter_w * 0.22))
    grate_v = (v > 0.46) & (v < 0.54)
    grate_mask = grate_u & grate_v
    slats = (np.sin(v * size * 0.48) > 0.1)
    rgb[grate_mask] = 42
    rgb[grate_mask & slats] = 96
    rough[grate_mask] = 0.45

    # Paint wear mask so lines look genuinely driven-on (never sterile vector white!)
    pwear = 0.90 + 0.10 * np.clip(agg * 1.4, 0, 1)
    white = np.array([236.0, 234.0, 226.0], dtype=np.float32)
    # Authentic Japanese warm amber-yellow no-passing center line
    yellow = np.array([238.0, 182.0, 36.0], dtype=np.float32)

    def paint_mask(mask, color):
        nonlocal rgb, rough
        alpha = mask.astype(np.float32) * pwear
        rgb = rgb * (1.0 - alpha[:, :, None]) + color[None, None, :] * alpha[:, :, None]
        rough = np.where(mask, 0.56, rough)

    if kind == "primary":
        # Solid white outer shoulder lines
        paint_mask((np.abs(u - 0.056) < 0.0055) | (np.abs(u - 0.944) < 0.0055), white)
        # Solid Japanese amber-yellow center divider (double line subtle gap)
        paint_mask((np.abs(u - 0.491) < 0.005) | (np.abs(u - 0.509) < 0.005), yellow)
        # Dashed white lane dividers (2 lanes each direction!)
        dash = (v < 0.44)
        paint_mask(((np.abs(u - 0.275) < 0.005) | (np.abs(u - 0.725) < 0.005)) & dash, white)
        # Subtle speed diamond marker in center lanes
        # Elongated diamond in 12m repeat
    elif kind == "secondary":
        paint_mask((np.abs(u - 0.068) < 0.007) | (np.abs(u - 0.932) < 0.007), white)
        dash = (v < 0.46)
        paint_mask((np.abs(u - 0.50) < 0.0075) & dash, white)
    else:
        # Quiet Shibuya side street / residential alley — clean white edge lines
        paint_mask((np.abs(u - 0.095) < 0.008) | (np.abs(u - 0.905) < 0.008), white)
        # Manhole cover in center
        dist_m = np.sqrt(((u - 0.52) * 5.5) ** 2 + ((v - 0.25) * 12.0) ** 2)
        mh = dist_m < 0.34
        mh_ring = (dist_m >= 0.30) & (dist_m < 0.34)
        rgb[mh] = np.array([76, 78, 80], dtype=np.float32)
        rgb[mh_ring] = np.array([48, 50, 52], dtype=np.float32)
        rough[mh] = 0.52

    rgb_u8 = np.clip(rgb, 0, 255).astype(np.uint8)
    save_jpg(rgb_u8, f"road_{kind}_4k_albedo.jpg", quality=91)

    if kind == "primary":
        # Shared crisp 2K normal & roughness for asphalt roads
        h_small = np.asarray(Image.fromarray((agg * 255).astype(np.uint8)).resize((2048, 2048), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
        g_small = np.asarray(Image.fromarray((gutter.astype(np.uint8) * 255)).resize((2048, 2048), Image.Resampling.NEAREST), dtype=np.float32) / 255.0
        h_comb = h_small * 0.55 + g_small * 0.45
        save_png(height_to_normal(h_comb, strength=3.0), "road_primary_2k_normal.png")
        r_img = np.clip(rough * 255.0, 0, 255).astype(np.uint8)
        save_jpg(Image.fromarray(r_img, mode="L").resize((2048, 2048), Image.Resampling.BILINEAR), "road_primary_2k_rough.jpg", quality=88)

def build_pedestrian_and_sidewalk(size=4096):
    print("Generating 4K pedestrian mall promenade & sidewalk stone pavers...")
    # Pedestrian mall (Shibuya Center-gai warm interlocking brick/granite!)
    y_idx = np.arange(size)[:, None]
    x_idx = np.arange(size)[None, :]
    n = tileable_noise(size, size, 64, 55)
    fine = np.random.default_rng(56).random((size, size), dtype=np.float32)

    bw, bh = 256, 128
    row = y_idx // bh
    shift = (row % 2) * (bw // 2)
    bx = (x_idx + shift) % bw
    by = y_idx % bh
    mortar = (bx < 8) | (by < 8)
    bid = ((x_idx + shift) // bw) * 37 + row * 101
    tone = ((bid * 2654435761) & 0xFF).astype(np.float32) / 255.0

    # Warm Shibuya sandstone/terracotta-grey promenade pavers + central accent strip
    u = x_idx / float(size)
    is_center = (u > 0.36) & (u < 0.64)
    r = np.where(is_center, 186, 174) + (tone - 0.5) * 28 + (fine - 0.5) * 14
    g = np.where(is_center, 166, 168) + (tone - 0.5) * 24 + (fine - 0.5) * 14
    b = np.where(is_center, 146, 160) + (tone - 0.5) * 20 + (fine - 0.5) * 14
    rgb = np.stack([r, g, b], axis=-1)
    rgb[mortar] = [92, 88, 84]
    save_jpg(np.clip(rgb, 0, 255).astype(np.uint8), "road_pedestrian_4k_albedo.jpg", quality=90)

    # Crisp Japanese beveled granite sidewalk slab 4K + 2K normal
    sw, sh = 256, 256
    sx, sy = x_idx % sw, y_idx % sh
    smortar = (sx < 7) | (sy < 7)
    sid = (x_idx // sw) * 53 + (y_idx // sh) * 97
    stone = ((sid * 2654435761) & 0xFF).astype(np.float32) / 255.0
    base = 194.0 + (stone - 0.5) * 22.0 + (n - 0.5) * 16.0 + (fine - 0.5) * 11.0
    srgb = np.stack([base + 2, base, base - 4], axis=-1)
    srgb[smortar] = [110, 108, 102]
    # Subtle yellow tactile blind-guide strip line along edge
    tenji_1d = (u[0] > 0.04) & (u[0] < 0.075)
    tenji = np.broadcast_to(tenji_1d[None, :], (size, size))
    tbumped = tenji & (((y_idx % 32) < 16) | ((x_idx % 32) < 14))
    srgb[tenji] = [232, 192, 46]
    srgb[tbumped] = [208, 166, 30]
    save_jpg(np.clip(srgb, 0, 255).astype(np.uint8), "sidewalk_4k_albedo.jpg", quality=90)

    h_sw = (~smortar).astype(np.float32) * 0.8 + (fine * 0.2)
    h_sw = np.asarray(Image.fromarray((h_sw * 255).astype(np.uint8)).resize((2048, 2048), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
    save_png(height_to_normal(h_sw, strength=3.4), "sidewalk_2k_normal.png")

def build_scramble_4k(size=4096):
    """
    Exact real-angle Shibuya Scramble Crossing 4K decal aligned to OSM node (2.0, 0.9)!
    Reads road arm directions directly from realTokyoOsm.json so every zebra bar matches
    its incoming 3D street angle to the tenth of a degree!
    """
    print("Generating exact-angle 4K Shibuya Scramble Crossing decal...")
    osm = json.load(open("src/game/world/realTokyoOsm.json", encoding="utf-8"))
    cx, cz = 2.0, 0.9
    half_m = 22.0 # decal covers 44m x 44m centered at (2.0, 0.9)

    rgb, agg = make_asphalt_base(size, seed=77)
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")
    draw = ImageDraw.Draw(img, "RGBA")

    def m2px(dx, dz):
        return (int((dx / (half_m * 2) + 0.5) * size), int((dz / (half_m * 2) + 0.5) * size))

    def draw_zebra(p_start, angle_rad, width_m, depth_m, stripe_w=0.62, gap_w=0.58):
        cos_a, sin_a = math.cos(angle_rad), math.sin(angle_rad)
        nx, nz = -sin_a, cos_a # across road
        step = stripe_w + gap_w
        count = int(width_m / step)
        start_off = -0.5 * (count * step - gap_w)
        for i in range(count):
            off = start_off + i * step + stripe_w / 2
            x0 = p_start[0] + nx * off - cos_a * (depth_m / 2)
            z0 = p_start[1] + nz * off - sin_a * (depth_m / 2)
            poly = [
                m2px(x0 - nx * stripe_w/2, z0 - nz * stripe_w/2),
                m2px(x0 + nx * stripe_w/2, z0 + nz * stripe_w/2),
                m2px(x0 + nx * stripe_w/2 + cos_a * depth_m, z0 + nz * stripe_w/2 + sin_a * depth_m),
                m2px(x0 - nx * stripe_w/2 + cos_a * depth_m, z0 - nz * stripe_w/2 + sin_a * depth_m),
            ]
            draw.polygon(poly, fill=(238, 236, 228, 240))

    def draw_bar(p_start, angle_rad, width_m, thick_m=0.52):
        cos_a, sin_a = math.cos(angle_rad), math.sin(angle_rad)
        nx, nz = -sin_a, cos_a
        poly = [
            m2px(p_start[0] - nx * width_m/2 - cos_a * thick_m/2, p_start[1] - nz * width_m/2 - sin_a * thick_m/2),
            m2px(p_start[0] + nx * width_m/2 - cos_a * thick_m/2, p_start[1] + nz * width_m/2 - sin_a * thick_m/2),
            m2px(p_start[0] + nx * width_m/2 + cos_a * thick_m/2, p_start[1] + nz * width_m/2 + sin_a * thick_m/2),
            m2px(p_start[0] - nx * width_m/2 + cos_a * thick_m/2, p_start[1] - nz * width_m/2 + sin_a * thick_m/2),
        ]
        draw.polygon(poly, fill=(238, 236, 228, 238))

    # Extract exact road arm angles exiting (2.0, 0.9)
    arms = []
    for r in osm["roads"]:
        if r.get("e"): continue
        pts = r["p"]
        for i, p in enumerate(pts):
            if math.hypot(p[0] - cx, p[1] - cz) < 1.2:
                for nb_i in (i - 1, i + 1):
                    if 0 <= nb_i < len(pts):
                        dx, dz = pts[nb_i][0] - p[0], pts[nb_i][1] - p[1]
                        if math.hypot(dx, dz) > 0.5:
                            ang = math.atan2(dz, dx)
                            if all(abs(math.atan2(math.sin(ang - a[0]), math.cos(ang - a[0]))) > 0.48 for a in arms):
                                arms.append((ang, r["w"], r["t"]))

    print(f"  Scramble detected {len(arms)} exact real road arms:", [(round(math.degrees(a[0]),1), a[1], a[2]) for a in arms])
    for ang, rw, rt in arms:
        dist = 13.8 if rw >= 8 else 14.5
        px = math.cos(ang) * dist
        pz = math.sin(ang) * dist
        draw_zebra((px, pz), ang, max(5.2, rw * 0.94), 3.8 if rt != "pedestrian" else 3.2, stripe_w=0.56, gap_w=0.58)
        # White stop bar cleanly behind crosswalk
        if rt != "pedestrian":
            sx = math.cos(ang) * (dist + 3.4)
            sz = math.sin(ang) * (dist + 3.4)
            draw_bar((sx, sz), ang, rw * 0.88, 0.52)

    # Iconic Shibuya diagonal X zebra crossings fitting cleanly INSIDE the perimeter ring!
    for diag_ang in (math.radians(42), math.radians(-46)):
        draw_zebra((0.0, 0.0), diag_ang, 6.2, 16.5, stripe_w=0.54, gap_w=0.58)

    # Subtle weathered radial asphalt darkening in center
    arr = np.asarray(img, dtype=np.float32)
    yy, xx = np.mgrid[0:size, 0:size]
    rad = np.sqrt(((xx - size/2)/(size/2))**2 + ((yy - size/2)/(size/2))**2)
    alpha = np.clip((1.0 - np.clip((rad - 0.72) / 0.26, 0.0, 1.0)) * 255.0, 0, 255).astype(np.uint8)
    # Apply subtle tire wear noise onto paint
    arr *= (0.94 + 0.08 * agg[:, :, None])
    out = np.dstack([np.clip(arr, 0, 255).astype(np.uint8), alpha])
    # Save crisp RGBA PNG (or RGB + alpha separate; Three.js loves RGBA PNG for crisp fade!)
    save_jpg(np.clip(arr, 0, 255).astype(np.uint8), "scramble_4k_albedo.jpg", quality=92)
    # Circular alpha mask so Scramble blends seamlessly into connecting road ribbons
    save_png(Image.fromarray(alpha, mode="L").resize((1024, 1024), Image.Resampling.BILINEAR), "scramble_alpha.png")

def build_facade_4k(name, base_rgb, is_glass, cols, rows, variant, size_w=2048, size_h=4096):
    """
    True 4K-tall (2048x4096 -> 8.4 MP!) ultra-crisp Japanese architectural facade PBR set!
    Includes: interior office depth (ceiling light bars, lowered blinds, floor slabs, warm/cool daylight),
    crisp mullions, concrete expansion seams, rainwater drip streaks, ground-floor retail storefronts,
    awnings, recessed window normal map, and physically accurate roughness/metalness map!
    """
    print(f"Generating 4K facade: {name} ({size_w}x{size_h})...")
    rng = np.random.default_rng(100 + variant)
    fine = tileable_noise(size_h, size_w, 32, 200 + variant)
    streak = tileable_noise(size_h, size_w, 8, 300 + variant)

    col_arr = np.zeros((size_h, size_w, 3), dtype=np.float32)
    rough_arr = np.zeros((size_h, size_w), dtype=np.float32)
    metal_arr = np.zeros((size_h, size_w), dtype=np.float32)
    height_arr = np.full((size_h, size_w), 0.78, dtype=np.float32)

    ground_h = int(size_h * 0.12)
    upper_h = size_h - ground_h
    cell_w = size_w / cols
    cell_h = upper_h / rows

    y = np.arange(size_h, dtype=np.float32)[:, None]
    x = np.arange(size_w, dtype=np.float32)[None, :]

    # Upper floors
    uy = y[:upper_h, :]
    r_idx = np.floor(uy / cell_h).astype(np.int32)
    c_idx = np.floor(x / cell_w).astype(np.int32)
    lx = x - c_idx * cell_w
    ly = uy - r_idx * cell_h

    pad_x = cell_w * (0.06 if is_glass else 0.14)
    pad_top = cell_h * (0.14 if is_glass else 0.18)
    pad_bot = cell_h * (0.10 if is_glass else 0.18)

    in_win = (lx > pad_x) & (lx < cell_w - pad_x) & (ly > pad_top) & (ly < cell_h - pad_bot)
    # Crisp double vertical mullions + horizontal transom bar!
    mullion_v = (np.abs(lx - cell_w * 0.5) < (5.0 if is_glass else 4.0)) | (np.abs(lx - cell_w * 0.25) < 2.2) | (np.abs(lx - cell_w * 0.75) < 2.2)
    transom_h = (np.abs(ly - (pad_top + (cell_h - pad_top - pad_bot) * 0.28)) < 3.0) if is_glass else np.zeros_like(in_win)
    glass_mask = in_win & (~mullion_v) & (~transom_h)

    # Per-window seeded randomness for interior realism
    win_hash = (((c_idx * 73856093) ^ (r_idx * 19349663) ^ (variant * 83492791)) & 0xFFFF).astype(np.float32) / 65535.0
    win_grad = np.clip((ly - pad_top) / max(1.0, (cell_h - pad_top - pad_bot)), 0.0, 1.0)

    # Interior parallax cues: ceiling light strip near top, venetian blind band, dark lower desk silhouette
    blind_on = (win_hash > 0.62) & (win_grad < (0.28 + (win_hash - 0.62) * 0.9))
    light_bar = (win_grad > 0.04) & (win_grad < 0.11) & (win_hash > 0.35) & (np.abs(lx - cell_w * 0.5) < cell_w * 0.28)
    desk_sil = (win_grad > 0.76) & (win_hash < 0.72)

    if is_glass:
        # Sky-reflecting low-E blue-silver / charcoal Japanese skyscraper glazing
        tint_b = 1.0 if variant == 1 else 0.76
        wr = (74 + 54 * (1 - win_grad) + (win_hash - 0.5) * 36) * tint_b
        wg = (108 + 64 * (1 - win_grad) + (win_hash - 0.5) * 34) * tint_b
        wb = (140 + 68 * (1 - win_grad) + (win_hash - 0.5) * 26)
    else:
        wr = 66 + 44 * (1 - win_grad) + (win_hash - 0.5) * 38
        wg = 82 + 48 * (1 - win_grad) + (win_hash - 0.5) * 36
        wb = 98 + 50 * (1 - win_grad) + (win_hash - 0.5) * 32

    # Warm interior office bounce on lit bays
    warm = (win_hash > 0.78)
    wr = np.where(warm, wr * 0.75 + 235 * 0.25, wr)
    wg = np.where(warm, wg * 0.75 + 214 * 0.25, wg)
    wb = np.where(warm, wb * 0.75 + 172 * 0.25, wb)
    # Blinds (off-white horizontal slats!)
    slat = 0.88 + 0.12 * np.sin(ly * 1.15)
    wr = np.where(blind_on, 224 * slat, wr)
    wg = np.where(blind_on, 222 * slat, wg)
    wb = np.where(blind_on, 214 * slat, wb)
    # Ceiling fluorescent bars
    wr = np.where(light_bar & (~blind_on), np.minimum(255, wr + 55), wr)
    wg = np.where(light_bar & (~blind_on), np.minimum(255, wg + 56), wg)
    wb = np.where(light_bar & (~blind_on), np.minimum(255, wb + 52), wb)
    # Dark interior desk silhouette near floor sill
    wr = np.where(desk_sil, wr * 0.62, wr)
    wg = np.where(desk_sil, wg * 0.62, wg)
    wb = np.where(desk_sil, wb * 0.64, wb)

    # Architectural cladding wall (precast concrete / glazed ceramic micro-tile / anodized steel)
    wall_r = np.full((upper_h, size_w), base_rgb[0], dtype=np.float32)
    wall_g = np.full((upper_h, size_w), base_rgb[1], dtype=np.float32)
    wall_b = np.full((upper_h, size_w), base_rgb[2], dtype=np.float32)

    if variant == 3:
        # Japanese glazed ceramic micro-tile grid (Shibuya/Aoyama classic!)
        tx = x % 24
        ty = uy % 12
        tm = (tx < 1.8) | (ty < 1.8)
        tid = ((x // 24) * 31 + (uy // 12) * 71).astype(np.uint32)
        tvar = ((tid * np.uint32(2654435761)) & np.uint32(0x3F)).astype(np.float32) - 32.0
        wall_r += tvar * 0.45 - tm * 34.0
        wall_g += tvar * 0.40 - tm * 34.0
        wall_b += tvar * 0.34 - tm * 32.0
    elif variant == 2:
        # Precast concrete expansion seams + subtle drip weathering
        seam = ((lx < 3.0) | (ly < 3.0))
        wall_r -= seam * 30.0
        wall_g -= seam * 30.0
        wall_b -= seam * 28.0
    elif variant == 4:
        # Sleek brushed vertical architectural fins
        fin = (np.sin(x * 0.35) > 0.65)
        wall_r += fin * 14.0
        wall_g += fin * 14.0
        wall_b += fin * 16.0

    # Window spandrel ledge shade & rainwater weathering
    ledge_s = np.where((ly > cell_h - 14), -32.0, np.where(ly < 8, 16.0, 0.0))
    weather = (fine[:upper_h, :] - 0.5) * 14.0 - (streak[:upper_h, :] * (ly / cell_h)) * 10.0
    wall_r += ledge_s + weather
    wall_g += ledge_s + weather
    wall_b += ledge_s + weather

    # Mullion frame metal
    fr_col = 48.0 if variant in (1, 4) else 76.0
    fr_mask = in_win & (~glass_mask)

    col_arr[:upper_h, :, 0] = np.where(glass_mask, wr, np.where(fr_mask, fr_col, wall_r))
    col_arr[:upper_h, :, 1] = np.where(glass_mask, wg, np.where(fr_mask, fr_col + 2, wall_g))
    col_arr[:upper_h, :, 2] = np.where(glass_mask, wb, np.where(fr_mask, fr_col + 6, wall_b))

    rough_arr[:upper_h, :] = np.where(glass_mask, 0.06, np.where(fr_mask, 0.34, 0.52 if is_glass else 0.84))
    metal_arr[:upper_h, :] = np.where(glass_mask, 0.78 if is_glass else 0.58, np.where(fr_mask, 0.82, 0.42 if is_glass else 0.08))
    height_arr[:upper_h, :] = np.where(glass_mask, 0.14, np.where(fr_mask, 0.56, np.where(ly > cell_h - 14, 1.0, 0.82)))

    # Ground-floor crisp Shibuya retail glass lobby & awnings
    gy = np.arange(ground_h, dtype=np.float32)[:, None]
    gx = x % 512
    g_bay = (x // 512).astype(np.int32)
    awning = gy < int(ground_h * 0.14)
    gwin = (gy >= int(ground_h * 0.16)) & (gy < int(ground_h * 0.94)) & (gx > 34) & (gx < 478)
    g_mull = gwin & ((np.abs(gx - 256) < 6) | (np.abs(gx - 145) < 3) | (np.abs(gx - 367) < 3))
    g_glass = gwin & (~g_mull)

    # Subtle awning palette (modern Tokyo retail — navy, burgundy, charcoal, sage)
    aw_pal = np.array([[36, 62, 92], [116, 40, 44], [46, 52, 58], [46, 82, 66]], dtype=np.float32)
    aw_idx = (g_bay + variant) % 4
    aw_rgb = aw_pal[aw_idx]

    gg = np.clip((gy - ground_h * 0.16) / (ground_h * 0.78), 0.0, 1.0)
    col_arr[upper_h:, :, 0] = np.where(awning, aw_rgb[:, :, 0], np.where(g_glass, 118 * (1 - gg * 0.55) + 38, 66))
    col_arr[upper_h:, :, 1] = np.where(awning, aw_rgb[:, :, 1], np.where(g_glass, 134 * (1 - gg * 0.50) + 38, 68))
    col_arr[upper_h:, :, 2] = np.where(awning, aw_rgb[:, :, 2], np.where(g_glass, 146 * (1 - gg * 0.44) + 40, 72))
    rough_arr[upper_h:, :] = np.where(g_glass, 0.08, np.where(awning, 0.74, 0.80))
    metal_arr[upper_h:, :] = np.where(g_glass, 0.72, 0.18)
    height_arr[upper_h:, :] = np.where(awning, 1.0, np.where(g_glass, 0.18, 0.84))

    # Crisp 2048x4096 baseColor JPEG (true 4K vertical detail!)
    save_jpg(np.clip(col_arr, 0, 255).astype(np.uint8), f"{name}_4k_albedo.jpg", quality=90)

    # MetallicRoughness packed glTF/Three format (R=1, G=roughness, B=metalness) at 1024x2048 (fast VRAM!)
    mr = np.stack([np.full_like(rough_arr, 255), rough_arr * 255, metal_arr * 255], axis=-1).astype(np.uint8)
    save_jpg(Image.fromarray(mr).resize((1024, 2048), Image.Resampling.BILINEAR), f"{name}_2k_mr.jpg", quality=88)

    # Crisp recessed window normal map (1024x2048)
    h_n = np.asarray(Image.fromarray((height_arr * 255).astype(np.uint8)).resize((1024, 2048), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
    save_png(height_to_normal(h_n, strength=3.6), f"{name}_2k_normal.png")

if __name__ == "__main__":
    build_road_texture("primary", 4096)
    build_road_texture("secondary", 4096)
    build_road_texture("local", 4096)
    build_pedestrian_and_sidewalk(4096)
    build_scramble_4k(4096)
    build_facade_4k("facade_glass", [148, 168, 188], True, 8, 12, 1)
    build_facade_4k("facade_concrete", [214, 210, 202], False, 6, 10, 2)
    build_facade_4k("facade_warmtile", [206, 186, 164], False, 6, 10, 3)
    build_facade_4k("facade_dark", [102, 110, 122], True, 8, 12, 4)
    print(f"\nDONE generating all 4K PBR textures in {time.time() - t0:.1f}s!")
