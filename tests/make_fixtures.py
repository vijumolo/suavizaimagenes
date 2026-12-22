from __future__ import annotations

import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "tests" / "fixtures"
EXAMPLES = ROOT / "ejemplos"
WIN_FONTS = Path("C:/Windows/Fonts")


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(WIN_FONTS / name), size=size)


def add_grain(image: Image.Image, sigma: float = 3.0, seed: int = 5) -> Image.Image:
    array = np.asarray(image).astype(np.float32)
    rng = np.random.default_rng(seed)
    noise = rng.normal(0, sigma, array.shape[:2])[..., None]
    array[..., :3] = np.clip(array[..., :3] + noise, 0, 255)
    return Image.fromarray(np.uint8(array), mode=image.mode)


def gradient_rows(
    width: int,
    height: int,
    stops: list[tuple[float, tuple[int, int, int]]],
    horizontal: bool = False,
) -> np.ndarray:
    t = np.linspace(0.0, 1.0, height if not horizontal else width)
    positions = [stop[0] for stop in stops]
    channels = [
        np.interp(t, positions, [stop[1][channel] for stop in stops])
        for channel in range(3)
    ]
    row = np.stack(channels, axis=-1).astype(np.float32)
    if horizontal:
        return np.repeat(row[None, :, :], height, axis=0)
    return np.repeat(row[:, None, :], width, axis=1)


def make_sunset() -> None:
    width, height = 2400, 1600
    horizon = 1040
    rng = random.Random(12)
    rng_np = np.random.default_rng(12)

    sky = gradient_rows(
        width,
        horizon,
        [
            (0.0, (23, 35, 59)),
            (0.26, (57, 63, 92)),
            (0.5, (133, 86, 99)),
            (0.7, (215, 119, 88)),
            (0.86, (245, 164, 97)),
            (1.0, (251, 200, 132)),
        ],
    )

    yy, xx = np.mgrid[0:horizon, 0:width].astype(np.float32)
    sun_x, sun_y, sun_r = 1670.0, 838.0, 112.0
    distance = np.sqrt((xx - sun_x) ** 2 + (yy - sun_y) ** 2)
    glow = np.exp(-((distance / 390.0) ** 2))
    sky += glow[..., None] * np.array([58, 46, 18], dtype=np.float32)
    sky = np.clip(sky, 0, 255)

    sky_image = Image.fromarray(np.uint8(sky), "RGB")
    array = np.asarray(sky_image).astype(np.float32)
    sun_layer = Image.new("RGBA", (width, horizon), (0, 0, 0, 0))
    sun_draw = ImageDraw.Draw(sun_layer)
    sun_draw.ellipse(
        (sun_x - sun_r, sun_y - sun_r, sun_x + sun_r, sun_y + sun_r),
        fill=(255, 241, 198, 255),
    )
    core_r = sun_r * 0.74
    sun_draw.ellipse(
        (sun_x - core_r, sun_y - core_r, sun_x + core_r, sun_y + core_r),
        fill=(255, 248, 220, 255),
    )
    sun_layer = sun_layer.filter(ImageFilter.GaussianBlur(0.7))
    sky_rgba = Image.fromarray(np.uint8(array), "RGB").convert("RGBA")
    sky_rgba.alpha_composite(sun_layer)
    scene = Image.new("RGB", (width, height), (0, 0, 0))
    scene.paste(sky_rgba.convert("RGB"), (0, 0))
    draw = ImageDraw.Draw(scene, "RGBA")

    # Estrellas muy discretas en la parte alta.
    for _ in range(95):
        sx = rng.randrange(40, width - 40)
        sy = rng.randrange(30, 520)
        alpha = rng.randrange(55, 145)
        radius = rng.choice([1, 1, 1, 2])
        draw.ellipse((sx - radius, sy - radius, sx + radius, sy + radius), fill=(255, 240, 215, alpha))

    # Pájaros lejanos.
    for bx, by, size in [(660, 400, 26), (730, 365, 20), (808, 415, 18), (1210, 290, 24), (1270, 318, 16)]:
        draw.arc((bx - size, by - size * 0.55, bx, by + size * 0.55), 205, 342, fill=(31, 38, 53, 210), width=5)
        draw.arc((bx, by - size * 0.55, bx + size, by + size * 0.55), 198, 335, fill=(31, 38, 53, 210), width=5)

    # Cordilleras con varias capas de profundidad.
    def ridge(base_y: float, amplitude: float, seed: int, step: int = 80) -> list[tuple[int, int]]:
        rng_local = random.Random(seed)
        points: list[tuple[int, int]] = [(-50, horizon + 70)]
        x = -50
        phase = rng_local.uniform(0, math.pi * 2)
        while x <= width + 100:
            y = base_y - math.sin(x / 410 + phase) * amplitude * 0.3
            y -= rng_local.uniform(0.1, 1.0) * amplitude * 0.75
            points.append((x, int(y)))
            x += rng_local.randrange(step // 2, int(step * 1.3))
        points.extend([(width + 80, horizon + 80), (-50, horizon + 80)])
        return points

    far = ridge(972, 145, 4, 84)
    far_layer = Image.new("RGBA", (width, horizon), (0, 0, 0, 0))
    ImageDraw.Draw(far_layer).polygon(far, fill=(104, 94, 122, 255))
    far_layer = far_layer.filter(ImageFilter.GaussianBlur(0.8))
    scene_rgba = scene.convert("RGBA")
    scene_rgba.alpha_composite(far_layer, (0, 0))
    scene = scene_rgba.convert("RGB")
    draw = ImageDraw.Draw(scene, "RGBA")
    draw.polygon(ridge(1010, 95, 9, 76), fill=(80, 84, 107))

    # Bruma cálida entre montañas.
    for i in range(6):
        y = 930 + i * 19
        draw.rounded_rectangle((0, y, width, y + 10), radius=12, fill=(244, 188, 138, 13))

    draw.polygon(ridge(1025, 72, 16, 62), fill=(47, 86, 82))
    draw.polygon(ridge(1035, 38, 24, 55), fill=(31, 68, 63))

    # Lago: reflejo del cielo con bandas horizontales.
    lake_top = horizon
    lake_height = height - lake_top
    lake = gradient_rows(
        width,
        lake_height,
        [
            (0.0, (180, 112, 94)),
            (0.12, (107, 95, 103)),
            (0.38, (48, 80, 86)),
            (0.72, (28, 61, 69)),
            (1.0, (15, 40, 48)),
        ],
    )
    lake_xx = np.arange(width, dtype=np.float32)[None, :]
    lake_yy = np.arange(lake_height, dtype=np.float32)[:, None]
    width_factor = 0.35 + 0.65 * np.clip((lake_yy / lake_height) * 1.7, 0, 1)
    reflected_glow = np.exp(-(((lake_xx - sun_x) / (165.0 * width_factor)) ** 2)) * np.exp(
        -((lake_yy / (lake_height * 0.68)) ** 1.4)
    )
    ripple = (np.sin(lake_yy * 0.24) * 0.5 + 0.5) * (np.sin(lake_yy * 0.063 + 1.2) * 0.5 + 0.5)
    lake += (reflected_glow * ripple)[..., None] * np.array([118, 82, 36], dtype=np.float32)
    lake += (np.sin(lake_yy * 0.16) * 2.6 + rng_np.normal(0, 22, lake_yy.shape))[..., None] * np.ones((1, width, 1), dtype=np.float32) * 0.55
    lake = np.clip(lake, 0, 255)
    scene.paste(Image.fromarray(np.uint8(lake), "RGB"), (0, lake_top))
    draw = ImageDraw.Draw(scene, "RGBA")

    # Destellos finos sobre el agua.
    for _ in range(95):
        ry = rng.randrange(lake_top + 30, height - 40)
        spread = 35 + (ry - lake_top) * 0.34
        rx = sun_x + rng.gauss(0, spread * 0.42)
        rw = rng.randrange(22, 150)
        alpha = rng.randrange(22, 96)
        draw.rounded_rectangle(
            (int(rx - rw / 2), ry, int(rx + rw / 2), ry + rng.choice([2, 3, 4, 5])),
            radius=3,
            fill=(255, 208, 145, alpha),
        )

    # Orilla y barca.
    shore = [(-20, height)]
    x = -20
    while x < 990:
        shore.append((x, int(1460 - 55 * math.exp(-((x - 300) / 330) ** 2) + math.sin(x / 74) * 10)))
        x += 34
    shore.append((950, height))
    draw.polygon(shore, fill=(22, 48, 46))
    draw.line([(0, 1418), (280, 1438), (560, 1426), (780, 1450)], fill=(96, 127, 112, 110), width=5)

    boat_x, boat_y = 1110, 1265
    draw.arc((boat_x - 130, boat_y + 34, boat_x + 130, boat_y + 86), 5, 175, fill=(16, 37, 40, 220), width=7)
    draw.line([(boat_x - 78, boat_y + 38), (boat_x + 80, boat_y + 38)], fill=(17, 37, 38, 240), width=11)
    draw.polygon([(boat_x - 60, boat_y + 38), (boat_x - 40, boat_y + 11), (boat_x + 52, boat_y + 11), (boat_x + 75, boat_y + 38)], fill=(18, 38, 40, 245))
    draw.line([(boat_x + 8, boat_y + 11), (boat_x + 8, boat_y - 93)], fill=(17, 36, 37, 245), width=5)
    draw.polygon([(boat_x + 12, boat_y - 88), (boat_x + 76, boat_y - 28), (boat_x + 12, boat_y - 28)], fill=(236, 187, 127, 240))
    draw.line([(boat_x - 10, boat_y + 12), (boat_x - 100, boat_y + 35)], fill=(17, 37, 38, 235), width=5)

    # Pinos en primer plano con silueta recortada y textura fina.
    def pine(base_x: int, base_y: int, tree_height: int, half_width: int, color: tuple[int, int, int]) -> None:
        trunk_w = max(8, int(tree_height * 0.035))
        draw.rectangle((base_x - trunk_w // 2, base_y - tree_height, base_x + trunk_w // 2, base_y), fill=color)
        tiers = 6
        for tier in range(tiers):
            top = base_y - tree_height + int(tree_height * 0.1 + tier * tree_height * 0.115)
            bottom = top + int(tree_height * 0.36)
            half = int(half_width * (0.26 + (tier + 1) / tiers * 0.82))
            points = [(base_x, top)]
            jags = 6
            for j in range(jags + 1):
                px = base_x + int(half * j / jags)
                py = bottom - int(j % 2) * int(tree_height * 0.022)
                points.append((px, py))
            points.append((base_x + half // 3, bottom))
            points.append((base_x, bottom + int(tree_height * 0.02)))
            points.append((base_x - half // 3, bottom))
            for j in range(jags, -1, -1):
                px = base_x - int(half * j / jags)
                py = bottom - int(j % 2) * int(tree_height * 0.022)
                points.append((px, py))
            draw.polygon(points, fill=color)
            # Agujas iluminadas muy finas.
            for _ in range(9):
                side = rng.choice([-1, 1])
                fx = base_x + side * rng.randrange(10, max(12, half))
                fy = rng.randrange(top + 20, max(top + 21, bottom - 8))
                draw.line([(fx, fy), (fx + side * rng.randrange(10, 28), fy - rng.randrange(8, 24))], fill=(71, 104, 91, 95), width=2)

    for px, py, th, hw, col in [
        (160, 1600, 920, 175, (15, 40, 39)),
        (390, 1600, 640, 130, (20, 49, 45)),
        (260, 1600, 510, 105, (24, 55, 50)),
        (590, 1600, 380, 86, (20, 49, 45)),
        (55, 1600, 520, 100, (15, 40, 39)),
        (760, 1600, 260, 62, (25, 55, 50)),
    ]:
        pine(px, py, th, hw, col)

    # Viñeta suave.
    scene_array = np.asarray(scene).astype(np.float32)
    vy, vx = np.mgrid[0:height, 0:width].astype(np.float32)
    norm = ((vx - width / 2) / (width / 2)) ** 2 + ((vy - height / 2) / (height / 2)) ** 2
    vignette = 1 - np.clip(norm - 0.62, 0, 1) * 0.24
    scene_array *= vignette[..., None]
    final = Image.fromarray(np.uint8(np.clip(scene_array, 0, 255)), "RGB")
    final = add_grain(final, sigma=3.1, seed=15)
    final.save(FIXTURES / "atardecer.jpg", quality=94, subsampling=0, optimize=True)
    final.save(EXAMPLES / "atardecer.jpg", quality=94, subsampling=0, optimize=True)


def make_poster() -> None:
    width, height = 1600, 2000
    rng = np.random.default_rng(3)
    paper = Image.new("RGB", (width, height), (243, 236, 221))
    arr = np.asarray(paper).astype(np.float32)
    grain = rng.normal(0, 2.6, (height, width, 1))
    arr = np.clip(arr + grain, 0, 255).astype(np.uint8)
    poster = Image.fromarray(arr, "RGB")
    draw = ImageDraw.Draw(poster, "RGBA")

    ink = (29, 49, 42)
    green = (42, 83, 69)
    terra = (190, 82, 50)
    gold = (224, 172, 98)
    cream = (247, 240, 225)

    # Marco fino editorial.
    draw.rectangle((58, 58, width - 58, height - 58), outline=(44, 66, 57, 78), width=3)

    # Cabecera.
    draw.rectangle((58, 58, width - 58, 182), fill=ink)
    draw.text((111, 98), "MAREA", font=font("georgiab.ttf", 52), fill=cream)
    draw.text((398, 117), "ESTUDIO DE IMAGEN", font=font("segoeuib.ttf", 23), fill=(224, 190, 137))
    draw.text((width - 335, 119), "Nº 01 — 2026", font=font("segoeui.ttf", 23), fill=cream)

    # Disco solar y ondas.
    draw.ellipse((1010, 232, 1530, 752), fill=(224, 172, 98, 235))
    for index, radius in enumerate((388, 444, 502)):
        draw.arc((1270 - radius, 492 - radius, 1270 + radius, 492 + radius), 170 + index * 4, 292 - index * 5, fill=(31, 79, 64, 130), width=4)

    # Titular principal.
    draw.text((118, 288), "Calma", font=font("georgiai.ttf", 430), fill=ink)
    draw.text((128, 752), "en cada", font=font("georgia.ttf", 214), fill=terra)
    draw.text((126, 1000), "detalle.", font=font("georgiai.ttf", 310), fill=green)

    # Línea editorial y texto.
    draw.line((120, 1365, 1000, 1365), fill=(188, 82, 51), width=5)
    draw.text((120, 1408), "Una guía pequeña para cuidar lo que miras.", font=font("segoeui.ttf", 34), fill=ink)
    draw.text((120, 1460), "Menos peso, la misma intención.", font=font("segoeuib.ttf", 34), fill=ink)

    # Tres columnas inferiores.
    columns = [
        ("01", "SUAVIZA", "Reescala con calma.\nConserva proporciones."),
        ("02", "ENFOCA", "Recupera presencia\nen bordes y texturas."),
        ("03", "DESCARGA", "Una a una o en ZIP.\nTodo ocurre aquí."),
    ]
    for i, (number, title, copy) in enumerate(columns):
        x = 120 + i * 300
        y = 1585
        draw.text((x, y), number, font=font("georgiai.ttf", 66), fill=terra)
        draw.text((x, y + 78), title, font=font("segoeuib.ttf", 24), fill=green)
        draw.multiline_text((x, y + 118), copy, font=font("segoeui.ttf", 22), fill=ink, spacing=8)

    # Círculo con ola, sello de la marca.
    cx, cy, radius = 1372, 1564, 110
    draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=green)
    for offset in (-28, 0, 28):
        points = []
        for step in range(0, 121, 5):
            px = cx - 72 + step
            py = cy + offset + math.sin(step / 120 * math.pi * 2) * 11
            points.append((px, py))
        draw.line(points, fill=cream, width=7, joint="curve")
    draw.ellipse((cx + 36, cy - 70, cx + 68, cy - 38), fill=gold)

    # Pie.
    draw.line((120, 1884, width - 120, 1884), fill=(31, 57, 48, 90), width=2)
    draw.text((120, 1906), "SUAVIZA EL TAMAÑO. CONSERVA EL DETALLE.", font=font("segoeuib.ttf", 21), fill=green)
    draw.text((width - 342, 1906), "MAREA · EDICIÓN LOCAL", font=font("segoeui.ttf", 20), fill=(91, 100, 89))

    poster = poster.filter(ImageFilter.GaussianBlur(0.15))
    poster.save(FIXTURES / "calma.png", optimize=True)
    poster.save(EXAMPLES / "calma.png", optimize=True)


def bezier(p0, p1, p2, p3, t: float) -> tuple[float, float]:
    u = 1 - t
    x = u**3 * p0[0] + 3 * u**2 * t * p1[0] + 3 * u * t**2 * p2[0] + t**3 * p3[0]
    y = u**3 * p0[1] + 3 * u**2 * t * p1[1] + 3 * u * t**2 * p2[1] + t**3 * p3[1]
    return x, y


def make_botanical() -> None:
    width, height = 1800, 1200
    scale = 2
    canvas = Image.new("RGBA", (width * scale, height * scale), (0, 0, 0, 0))
    rng = random.Random(11)

    def colored_layer(color: tuple[int, int, int], alpha: int) -> tuple[Image.Image, ImageDraw.ImageDraw]:
        layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        return layer, ImageDraw.Draw(layer)

    # Manchas gráficas translúcidas que dejan ver el fondo a cuadros.
    blob, blob_draw = colored_layer((159, 190, 170), 125)
    blob_draw.ellipse((810 * scale, 50 * scale, 1510 * scale, 760 * scale), fill=(159, 190, 170, 125))
    canvas.alpha_composite(blob)

    ring, ring_draw = colored_layer((210, 110, 72), 255)
    ring_draw.ellipse((1190 * scale, 620 * scale, 1680 * scale, 1110 * scale), outline=(210, 100, 64, 245), width=20 * scale)
    ring_draw.ellipse((1224 * scale, 654 * scale, 1646 * scale, 1076 * scale), outline=(244, 230, 208, 180), width=3 * scale)
    canvas.alpha_composite(ring)

    # Ramas secundarias.
    branches, branches_draw = colored_layer((37, 79, 64), 255)
    main_points = []
    for i in range(140):
        x, y = bezier((330, 1150), (620, 760), (940, 460), (1440, 150), i / 139)
        main_points.append((x * scale, y * scale))
    for width_index in range(len(main_points) - 1):
        t = width_index / (len(main_points) - 1)
        branch_width = int((26 - 19 * t) * scale)
        branches_draw.line([main_points[width_index], main_points[width_index + 1]], fill=(37, 79, 64, 255), width=branch_width)
        branches_draw.ellipse(
            (
                main_points[width_index][0] - branch_width / 2,
                main_points[width_index][1] - branch_width / 2,
                main_points[width_index][0] + branch_width / 2,
                main_points[width_index][1] + branch_width / 2,
            ),
            fill=(37, 79, 64, 255),
        )
    canvas.alpha_composite(branches)

    palette = [
        (29, 78, 65),
        (52, 104, 85),
        (91, 136, 113),
        (129, 164, 143),
        (79, 123, 103),
        (44, 93, 77),
    ]

    def make_leaf(length: int, breadth: int, color: tuple[int, int, int], alpha: int = 255) -> Image.Image:
        lw, lh = (length + 40) * scale, (breadth + 50) * scale
        leaf = Image.new("RGBA", (lw, lh), (0, 0, 0, 0))
        leaf_draw = ImageDraw.Draw(leaf)
        mx = lw / 2
        my = lh / 2
        rx = length * scale / 2
        ry = breadth * scale / 2
        leaf_draw.ellipse((mx - rx, my - ry, mx + rx, my + ry), fill=(*color, alpha))
        # Mitad superior ligeramente más clara.
        leaf_draw.pieslice((mx - rx, my - ry, mx + rx, my + ry), 180, 360, fill=(*color, alpha))
        highlight = (
            min(255, color[0] + 18),
            min(255, color[1] + 20),
            min(255, color[2] + 18),
            alpha,
        )
        leaf_draw.pieslice((mx - rx + 3 * scale, my - ry + 2 * scale, mx + rx - 3 * scale, my - 2 * scale), 180, 360, fill=highlight)
        rib_color = (216, 226, 204, max(90, int(alpha * 0.68)))
        leaf_draw.line([(mx - rx + 16 * scale, my), (mx + rx - 10 * scale, my)], fill=rib_color, width=max(2, 3 * scale))
        for side in (-1, 1):
            for index in range(5):
                bx = mx - rx * 0.58 + rx * 0.28 * index
                vein_len = ry * (1 - abs((bx - mx) / rx) ** 2) * 0.8
                tip_x = bx + rx * 0.22
                tip_y = my + side * vein_len
                leaf_draw.line([(bx, my), (tip_x, tip_y)], fill=rib_color, width=max(1, 2 * scale))
        return leaf.filter(ImageFilter.GaussianBlur(0.25))

    leaf_specs = []
    count = 24
    for i in range(count):
        t = 0.08 + i * (0.87 / (count - 1))
        x, y = bezier((330, 1150), (620, 760), (940, 460), (1440, 150), t)
        x2, y2 = bezier((330, 1150), (620, 760), (940, 460), (1440, 150), min(1, t + 0.012))
        tangent = math.degrees(math.atan2(y2 - y, x2 - x))
        for side in (-1, 1):
            angle = tangent + side * 47
            variation = rng.uniform(0.92, 1.08)
            length = int((245 - 112 * t) * variation)
            breadth = int((104 - 45 * t) * variation)
            color = palette[(i * 2 + (0 if side == 1 else 1)) % len(palette)]
            leaf_specs.append((x, y, angle, length, breadth, color, rng.random()))

    leaf_specs.sort(key=lambda spec: abs(spec[0] - 800) + abs(spec[1] - 650), reverse=True)
    for x, y, angle, length, breadth, color, _ in leaf_specs:
        leaf = make_leaf(length, breadth, color)
        rotated = leaf.rotate(-angle, resample=Image.Resampling.BICUBIC, expand=True)
        px = int(x * scale - rotated.width / 2)
        py = int(y * scale - rotated.height / 2)
        canvas.alpha_composite(rotated, (px, py))

    # Bayas doradas cerca del extremo.
    berries, berries_draw = colored_layer((225, 170, 88), 255)
    for bx, by, radius in [(1472, 172, 19), (1515, 208, 13), (1442, 228, 12), (1540, 166, 10), (1350, 239, 11)]:
        berries_draw.ellipse(
            ((bx - radius) * scale, (by - radius) * scale, (bx + radius) * scale, (by + radius) * scale),
            fill=(229, 176, 93, 255),
        )
        berries_draw.ellipse(
            ((bx - radius * 0.35) * scale, (by - radius * 0.45) * scale, (bx + radius * 0.05) * scale, (by - radius * 0.1) * scale),
            fill=(255, 233, 183, 220),
        )
    canvas.alpha_composite(berries)

    # Puntos editoriales.
    dots, dots_draw = colored_layer((38, 77, 64), 255)
    for row in range(3):
        for col in range(6):
            cx = (140 + col * 31) * scale
            cy = (900 + row * 31) * scale
            radius = 4 * scale
            dots_draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=(38, 77, 64, 195))
    canvas.alpha_composite(dots)

    final = canvas.resize((width, height), Image.Resampling.LANCZOS)
    final.save(FIXTURES / "hoja.png", optimize=True)
    final.save(EXAMPLES / "hoja.png", optimize=True)
    final.convert("RGB").save(FIXTURES / "hoja.webp", quality=91, method=6)


def make_extra_fixtures() -> None:
    # GIF animado pequeño (se procesa el primer fotograma si cambia de tamaño).
    frames = []
    for index, bg in enumerate([(34, 73, 61), (190, 88, 55), (235, 187, 111)]):
        frame = Image.new("RGB", (480, 360), bg)
        draw = ImageDraw.Draw(frame)
        draw.ellipse((120 + index * 40, 80, 300 + index * 40, 260), fill=(247, 240, 225))
        draw.text((38, 300), f"FOTOGRAMA {index + 1}", font=font("segoeuib.ttf", 24), fill=(255, 255, 255))
        frames.append(frame.convert("P", palette=Image.Palette.ADAPTIVE))
    frames[0].save(
        FIXTURES / "movimiento.gif",
        save_all=True,
        append_images=frames[1:],
        duration=350,
        loop=0,
        optimize=False,
    )

    # AVIF de prueba.
    poster = Image.open(FIXTURES / "calma.png")
    poster.resize((800, 1000), Image.Resampling.LANCZOS).save(FIXTURES / "calma.avif", quality=72)

    # Archivos inválidos para probar la validación.
    (FIXTURES / "notas.txt").write_text("Esto no es una imagen.", encoding="utf-8")
    (FIXTURES / "corrupta.jpg").write_bytes(b"esto no es un jpeg valido")
    (FIXTURES / "vacia.png").write_bytes(b"")


def make_exif_fixture() -> None:
    """Foto de móvil: píxeles 1200×800 con orientación EXIF 6 (se ve 800×1200)."""
    image = Image.new("RGB", (1200, 800), (238, 206, 158))
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, 1199, 120), fill=(30, 74, 62))
    draw.text((40, 33), "ARRIBA · EXIF 6", font=font("segoeuib.ttf", 44), fill="white")
    draw.polygon([(600, 190), (360, 380), (500, 380), (500, 620), (700, 620), (700, 380), (840, 380)], fill=(196, 78, 45))
    draw.rectangle((320, 660, 880, 700), fill=(30, 74, 62))
    exif = Image.Exif()
    exif[274] = 6
    image.save(FIXTURES / "rotada_exif.jpg", quality=93, exif=exif)


def main() -> None:
    FIXTURES.mkdir(parents=True, exist_ok=True)
    EXAMPLES.mkdir(parents=True, exist_ok=True)
    make_sunset()
    make_poster()
    make_botanical()
    make_extra_fixtures()
    make_exif_fixture()
    for path in sorted([*FIXTURES.glob("*"), *EXAMPLES.glob("*")]):
        if path.is_file():
            try:
                with Image.open(path) as image:
                    print(f"{path.relative_to(ROOT)}  {image.size}  {image.mode}  {path.stat().st_size / 1024:.0f} KB")
            except Exception:
                print(f"{path.relative_to(ROOT)}  (archivo de prueba inválido)")


if __name__ == "__main__":
    main()
