"""Rebuild the museum's photo samples. Run from any directory with Python 3,
numpy, Pillow (with WebP support), and opencv-python-headless installed.
All coordinates index the full sRGB display WebP, not the exhibition thumbnail.
"""
import base64
import io
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "data/catalog.js").read_text().split("=", 1)[1].strip().rstrip(";"))
REGIONS = json.loads((ROOT / "tools/regions.json").read_text())
ZONES = json.loads((ROOT / "tools/wing-zones.json").read_text())
# Curatorial selections include small markings the dominant clusters can
# miss, e.g. the monarch's cream spots and the birdwing's yellow abdomen.
PICKS = {
    "17fc205824ddf1e6118a": ([(900, 236), (1032, 264), (796, 755), (284, 204), (820, 496)], [55, 38, 7]),
    "0d16bea2a9dbd66aadb9": ([(916, 332), (276, 232), (512, 756), (1032, 396), (416, 568)], [57, 35, 8]),
    "ba4ad9e5d0ac7fb71ae8": ([(388, 272), (1020, 224), (117, 109), (296, 312), (464, 524)], [60, 33, 7]),
    "c38882625582585f5e86": ([(328, 316), (268, 192), (264, 167), (484, 536), (1004, 380)], [63, 30, 7]),
    "7e5a90bc3109a49e3318": ([(928, 464), (1104, 176), (839, 642), (1096, 272), (624, 672)], [58, 33, 9]),
    "cf7e120bf2bff9cd9f1d": ([(1204, 336), (252, 232), (264, 772), (312, 352), (1108, 248)], [60, 31, 9]),
    "9b35b10c2fe5a663c3f5": ([(1012, 336), (544, 924), (387, 576), (1176, 716), (976, 704)], [56, 30, 14]),
    "22acae8400d6e1286f8d": ([(420, 348), (522, 732), (708, 764), (1044, 428), (492, 652)], [60, 26, 14]),
    "a9bb2a9e164aaf512b7f": ([(1142, 77), (768, 434), (1223, 48), (252, 244), (492, 200)], [58, 32, 10]),
    "d62d344f324b01b84069": ([(244, 242), (1170, 173), (705, 584), (203, 149), (545, 585)], [65, 30, 5]),
    "f2358ad35f0e0739506e": ([(380, 306), (338, 134), (308, 194), (278, 104), (576, 280)], [56, 36, 8]),
    "03e464e49c58cbd3538e": ([(915, 446), (330, 422), (633, 866), (456, 500), (822, 788)], [58, 33, 9]),
    "f174462818a215f518a6": ([(630, 603), (576, 431), (523, 239), (1072, 286), (581, 681)], [53, 36, 11]),
    "f21ea0880dec9c7c8195": ([(95, 95), (167, 121), (309, 182), (159, 420), (641, 175)], [56, 34, 10]),
    "e7cd9cab226421fd6210": ([(1128, 413), (1104, 633), (721, 469), (1256, 281), (820, 621)], [59, 33, 8]),
    "573e320010b3c1bd7860": ([(602, 116), (268, 174), (620, 318), (682, 192), (302, 123)], [60, 32, 8]),
    "51e13de6895172d4af3c": ([(611, 598), (368, 569), (451, 591), (472, 675), (440, 584)], [64, 27, 9]),
    "b97e5cd8d92b76d2a176": ([(494, 467), (543, 778), (530, 862), (425, 551), (790, 471)], [67, 24, 9]),
    "3a9fcc58ca69b46e4d29": ([(614, 197), (678, 131), (363, 430), (256, 321), (690, 191)], [55, 38, 7]),
    "8272489f597e4893d111": ([(631, 633), (904, 648), (402, 958), (577, 441), (886, 501)], [58, 32, 10]),
    "42c9bca46803f6f20aa9": ([(544, 615), (562, 511), (575, 661), (768, 489), (815, 663)], [55, 32, 13]),
    "b0416bf9116be4458e0c": ([(570, 267), (622, 323), (932, 676), (582, 363), (618, 271)], [52, 35, 13]),
    "606173a744896e872ef0": ([(331, 364), (571, 244), (273, 183), (358, 379), (599, 202)], [53, 36, 11]),
}


def oklab(rgb):
    """Cartesian OKLCH components for perceptual distance (D65 sRGB)."""
    x = rgb.astype(float) / 255
    linear = np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
    lms = linear @ np.array([
        [.4122214708, .5363325363, .0514459929],
        [.2119034982, .6806995451, .1073969566],
        [.0883024619, .2817188376, .6299787005],
    ]).T
    return np.cbrt(lms) @ np.array([
        [.2104542553, .793617785, -.0040720468],
        [1.9779984951, -2.428592205, .4505937099],
        [.0259040371, .7827717662, -.808675766],
    ]).T


def foreground(rgb, photo):
    h, w = rgb.shape[:2]
    # On difficult mounts (e.g. shadows, detached labels, white-on-white
    # wings) sample only reviewed patches, in percent of the specimen box.
    if photo["key"] in ZONES:
        patches = np.zeros((h, w), dtype=bool)
        for l, t, r, b in ZONES[photo["key"]]:
            patches[round(h*t/100):round(h*b/100), round(w*l/100):round(w*r/100)] = True
        return patches
    if photo.get("wallMask"):
        alpha = Image.open(io.BytesIO(base64.b64decode(photo["wallMask"].split(",")[1]))).convert("RGBA")
        return cv2.resize(np.asarray(alpha)[:, :, 3], (w, h)) > 246

    # Work inside each reviewed specimen box. Model the paper locally, since
    # its centre and corners often have quite different lighting.
    smooth = cv2.GaussianBlur(rgb, (3, 3), 0).astype(np.float32)
    y, x = np.mgrid[-1:1:complex(h), -1:1:complex(w)]
    edge = (abs(x) > .94) | (abs(y) > .94)
    basis = np.stack([np.ones_like(x), x, y], axis=2)
    fit = edge
    for _ in range(3):
        background = basis @ np.linalg.lstsq(basis[fit], smooth[fit], rcond=None)[0]
        delta = np.linalg.norm(smooth - background, axis=2)
        fit = edge & (delta < max(20, np.percentile(delta[edge], 74)))
    saturation = np.ptp(smooth, axis=2)
    texture = cv2.dilate(smooth, np.ones((5, 5), np.uint8)) - cv2.erode(smooth, np.ones((5, 5), np.uint8))
    detail = texture.max(axis=2)
    vivid = saturation > np.maximum(25, np.ptp(background, axis=2) + 16)
    seed = (delta > 35) & ((detail > 17) | vivid | (delta > 120))
    connected = cv2.morphologyEx(seed.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    # Keep large central silhouettes, avoiding isolated letters, rulers and shadows.
    _, labels, stats, centers = cv2.connectedComponentsWithStats(connected)
    size = stats[1:, cv2.CC_STAT_AREA]
    cx, cy = (centers[1:] / [w, h]).T
    score = size * np.exp(-6 * ((cx - .5)**2 + (cy - .47)**2))
    components = np.flatnonzero(score > score.max(initial=0) * .15) + 1
    body = np.isin(labels, components).astype(np.uint8)
    outlines = cv2.findContours(body, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]
    cv2.drawContours(body, outlines, -1, 1, cv2.FILLED)
    core = cv2.erode(body, np.ones((5, 5), np.uint8)).astype(bool)
    solid = cv2.blur(seed.astype(np.float32), (9, 9))
    mask = core & ((solid > .59) | (vivid & (delta > 30))) & (x*x + y*y < 1.28)
    if mask.sum() < 100:
        raise ValueError(f"Review specimen bounds for {photo['key']}")
    return mask


def pick_colors(rgb, mask):
    # Equal-area grid samples. Keep their original RGB values and coordinates.
    yy, xx = np.nonzero(mask)
    stride = max(1, len(xx) // 8000)
    coords = np.column_stack([xx[::stride], yy[::stride]])
    samples = oklab(rgb[coords[:, 1], coords[:, 0]])
    # Weight chromatic differences a little more than lightness within a wing.
    vectors = (samples * [.78, 1.25, 1.25]).astype(np.float32)
    cv2.setRNGSeed(42)
    _, labels, means = cv2.kmeans(vectors, 14, None, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_MAX_ITER, 24, .0002),
                                  3, cv2.KMEANS_PP_CENTERS)
    labels = labels.ravel()
    count = np.bincount(labels, minlength=len(means)) / len(labels)
    chroma = np.linalg.norm(means[:, 1:], axis=1)
    # Prefer large chromatic fields, then a contrasting support, then small
    # chromatic markings. Never assign an averaged or synthetic RGB to a point.
    selected = []
    distances = np.linalg.norm(means[:, None] - means[None, :], axis=2)
    primary = count**.72 * (1 + 6 * chroma)
    selected.append(int(primary.argmax()))
    for slot in range(1, 5):
        separation = distances[:, selected].min(axis=1)
        strength = 16 if slot == 2 else 6
        score = separation * count**(.12 if slot == 2 else .33) * (1 + strength * chroma)
        score[count < .0015] *= .22
        score[selected] = -1
        selected.append(int(score.argmax()))
    chosen = []
    for group in selected:
        members = np.flatnonzero(labels == group)
        dist = np.linalg.norm(vectors[members] - means[group], axis=1)
        if chosen:
            spacing = np.linalg.norm(coords[members, None] - np.array(chosen), axis=2).min(axis=1)
            dist += np.maximum(.0, 1 - spacing / 24) * .075
        chosen.append(coords[members[dist.argmin()]])
    # These are suggested design proportions, not measured wing surface areas.
    coverage = np.bincount(distances[:, selected[:3]].argmin(axis=1), weights=count, minlength=3)
    base = round(51 + 19 * coverage[0])
    accent = round(5 + 18 * min(coverage[2], .48))
    return chosen, [base, 100 - base - accent, accent]


def build(photo):
    key = photo["key"]
    with Image.open(ROOT / photo["src"]) as image:
        full = np.asarray(image.convert("RGB"))
    h, w = full.shape[:2]
    left, top, right, bottom = REGIONS.get(key, [0, 0, 1, 1])
    if key in PICKS:
        positions, weights = PICKS[key]
    else:
        step = max(1, int(max(w * (right - left), h * (bottom - top)) / 310))
        x, y = int(w * left), int(h * top)
        grid = np.ascontiguousarray(full[y:int(h * bottom):step, x:int(w * right):step])
        samples, weights = pick_colors(grid, foreground(grid, photo))
        positions = [(int(x + u * step), int(y + v * step)) for u, v in samples]
    points = [["#" + bytes(full[y, x]).hex().upper(), x, y] for x, y in positions]
    assert len({p[0] for p in points}) == len(points) == 5, key
    assert sum(weights) == 100 and min(weights) > 0
    result = dict(points=points, weights=weights)
    if key in PICKS:
        result["picked"] = True
    if photo["wallCropped"]:
        result["crop"] = REGIONS[key]
    return result


if __name__ == "__main__":
    cv2.setNumThreads(1)
    samples = {p["key"]: build(p) for record in DATA["records"] for p in record["photos"] if p["hasImage"]}
    lines = [f'  "{key}": ' + json.dumps(value, separators=(",", ":")) for key, value in samples.items()]
    (ROOT / "journal/swatches.js").write_text("window.FIELD_SWATCHES = {\n" + ",\n".join(lines) + "\n};\n")
    print(len(samples), "photographs,", sum(len(row["points"]) for row in samples.values()), "points")
