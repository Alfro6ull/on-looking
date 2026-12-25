"""Add the verified CC0 register to the specimen colour and motif libraries."""

import argparse
import json
from pathlib import Path
import runpy

import cv2
import numpy as np
from PIL import Image

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
register = runpy.run_path(str(TOOLS / "index-looking.py"))
palettes = runpy.run_path(str(TOOLS / "build-palettes.py"))
motifs = runpy.run_path(str(TOOLS / "build-motifs.py"))
cv2.setNumThreads(1)


# Normalized study windows for sheets with large labels or multiple mounts.
WINDOWS = {
    "sand": (0.32, 0.03, 0.86, 0.86),
    "scallop": (0.55, 0.15, 0.99, 0.84),
    "fern": (0.04, 0.08, 0.96, 0.70),
    "ginger": (0.09, 0.12, 0.68, 0.78),
    "maple": (0.05, 0.31, 0.95, 0.91),
    "pine": (0.04, 0.15, 0.47, 0.68),
    "sax": (0.08, 0.15, 0.57, 0.83),
    "monstera": (0.09, 0.13, 0.89, 0.64),
    "flying": (0.19, 0.22, 0.74, 0.65),
    "paua": (0.03, 0.06, 0.82, 0.74),
    "ginkgo": (0.06, 0.17, 0.84, 0.69),
    "chinaRose": (0.08, 0.16, 0.88, 0.62),
    "horse": (0.46, 0.24, 0.66, 0.61),
    "beetle": (0.36, 0.43, 0.59, 0.58),
    "si1164461": (0.30, 0.24, 0.66, 0.70),
    "si1057767": (0.29, 0.19, 0.81, 0.75),
    "si1097782": (0.25, 0.34, 0.69, 0.69),
    "si1053138": (0.31, 0.43, 0.62, 0.74),
    "si1164624": (0.27, 0.32, 0.68, 0.73),
    "si132158": (0.34, 0.43, 0.64, 0.71),
}


def masks(rgb, item):
    """Separate mounted materials from paper, scales and studio backgrounds."""
    h, w = rgb.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    u, v = (x + 0.5) / w, (y + 0.5) / h
    smooth = cv2.GaussianBlur(rgb, (5, 5), 0).astype(np.float32)
    sat = np.ptp(smooth, axis=2)
    frame = (u > 0.036) & (u < 0.964) & (v > 0.04) & (v < 0.96)
    photo = item["cat"] in ("动物", "植物", "矿物", "工艺")
    mounted = item.get("sourceData", "").find("/nmnheducation/") >= 0
    # The teaching collection is usually measured against bars on the right.
    if mounted:
        frame &= (u > 0.085) & (u < 0.835) & (v > 0.075) & (v < 0.925)
    if item["cat"] == "矿物":
        frame &= (v > 0.15) & (v < 0.82) & (u > 0.09) & (u < 0.91)
    box = WINDOWS.get(item["id"])
    if box:
        x0, y0, x1, y1 = box
        frame = (u > x0) & (u < x1) & (v > y0) & (v < y1)
    left = np.median(smooth[:, : max(2, w // 19)], axis=1)
    right = np.median(smooth[:, -max(2, w // 19) :], axis=1)
    paper = left if mounted else (left + right) * 0.5
    paper = cv2.GaussianBlur(paper[:, None, :], (1, 19), 5)
    delta = np.linalg.norm(smooth - paper, axis=2)
    if photo:
        mask = ((delta > (22 if mounted else 33)) | (sat > 32)) & frame
        if item["cat"] == "植物" and item["id"] != "si11220571":
            mask &= (smooth.mean(axis=2) < 210) | (sat > 42)
        if item["id"] == "si11220571":  # Pale red algae
            mask &= sat > 22
        if item["id"] in ("si11039524", "si10866406", "si10866433", "si10866546"):
            mask &= smooth.mean(axis=2) < 157
        # Discard small peripheral islands (labels, lettering, rulers).
        broad = cv2.dilate(mask.astype("uint8"), np.ones((7, 7), np.uint8))
        _, labels, stats, centers = cv2.connectedComponentsWithStats(broad)
        weighting = np.array([0.46 if mounted else 0.50, 0.50])
        distance = ((centers[1:] / [w, h] - weighting) ** 2).sum(axis=1)
        scores = stats[1:, cv2.CC_STAT_AREA] * np.exp(-10 * distance)
        body = np.isin(labels, np.flatnonzero(scores > scores.max(initial=0) * 0.07) + 1)
        mask &= body
    else:
        # The ground, sky or unprinted paper within a flat work is a real colour.
        mask = frame & (u > 0.06) & (u < 0.94) & (v > 0.06) & (v < 0.94)
        if np.mean(delta[mask] < 12) > 0.16:
            mask &= (delta > 14) | (sat > 28)
    if mask.sum() < 100:
        mask = frame & (delta > 10)
    assert mask.sum() > 60, item["id"]
    core = cv2.erode(mask.astype("uint8"), np.ones((3, 3), np.uint8)).astype(bool)
    if core.sum() > 0.38 * mask.sum():
        mask = core
    # For a painting or a print, the strongest connected tonal field provides
    # a useful motif contour. Retain the whole image for colour sampling.
    shape = mask
    if not photo or mask.mean() > 0.69:
        grey = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
        dark = grey < np.median(grey[mask])
        shape = mask & (dark if dark[mask].mean() > 0.15 else ~dark)
    bw = cv2.morphologyEx(shape.astype("uint8"), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    return mask, cv2.dilate(bw, np.ones((5, 5), np.uint8)) * 255


def derive(item):
    with Image.open(ROOT / item["src"]) as image:
        pixels = np.asarray(image.convert("RGB"))
    h, w = pixels.shape[:2]
    assert (w, h) == (item["width"], item["height"])
    scale = 408 / max(h, w)
    small = cv2.resize(pixels, (round(w * scale), round(h * scale)), interpolation=cv2.INTER_AREA)
    mask, silhouette = masks(small, item)
    # Cluster real pixels, so every returned HEX has a precise source coordinate.
    yy = np.minimum(h - 1, ((np.arange(small.shape[0]) + 0.5) / scale).astype(int))
    xx = np.minimum(w - 1, ((np.arange(small.shape[1]) + 0.5) / scale).astype(int))
    grid = pixels[yy[:, None], xx[None, :]]
    coords, weights = palettes["pick_colors"](grid, mask)
    points = [["#" + bytes(grid[y, x]).hex().upper(), int(xx[x]), int(yy[y])] for x, y in coords]
    assert len(set(p[0] for p in points)) == 5 and sum(weights) == 100, item["id"]
    features = motifs["features"](small, silhouette, [], points, scale, code=0)
    return dict(points=points, weights=weights), features


def check_pixels(swatches, catalog):
    """Check every swatch against the decoded picture at its full display size."""
    sources = {p["key"]: p["src"] for r in motifs["RECORDS"] for p in r["photos"] if p["hasImage"]}
    sources.update({d["sha256"][:20]: d["src"] for d in catalog.values() if not d.get("hall")})
    cards = {**motifs["POINTS"], **swatches}
    assert sources.keys() == cards.keys()
    for key, src in sources.items():
        with Image.open(ROOT / src) as image:
            rgb = image.convert("RGB")
            points = cards[key]["points"]
            assert len(points) == 5, key
            for color, x, y in points:
                assert 0 <= x < rgb.width and 0 <= y < rgb.height, (key, x, y)
                expected = "#" + bytes(rgb.getpixel((x, y))).hex().upper()
                assert color == expected, (key, src, x, y, color, expected)
    print(f"Checked {len(cards) * 5} colours on {len(cards)} images.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    js = (ROOT / "looking/catalog.js").read_text()
    catalog = json.loads(js.split("const DB = ", 1)[1].strip(" ;\n"))
    register["check_register"](catalog)
    swatches, shapes = {}, {}
    for item in catalog.values():
        key = item["sha256"][:20]
        if item.get("hall"):
            # The existing butterfly view has a different display resolution.
            assert key in motifs["POINTS"]
            continue
        assert key not in motifs["POINTS"] and key not in swatches
        assert item["licenseURL"] == register["CC0"]
        swatches[key], shapes[key] = derive(item)
    for filename, variable, values in [
        ("collection-swatches", "FIELD_SWATCHES", swatches),
        ("collection-motifs", "MUSEUM_MOTIFS", shapes),
    ]:
        header = "// Generated by tools/build-collection.py from looking/credits.csv (CC0).\n"
        rows = [f'  "{k}":' + json.dumps(v, default=float, separators=(",", ":")) for k, v in values.items()]
        text = header + "Object.assign(window." + variable + ", {\n" + ",\n".join(rows) + "\n});\n"
        path = ROOT / "looking" / (filename + ".js")
        if args.check:
            assert path.read_text() == text, filename
        else:
            path.write_text(text)
    if args.check:
        check_pixels(swatches, catalog)
    print(len(swatches), "additional photos with verified source pixels and motif features.")


if __name__ == "__main__":
    main()
