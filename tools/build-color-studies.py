"""Build real-pixel swatches and count samples inside each selection, offline.

Run after build-collection.py. Use --check to compare the on-disk results.
The cutoffs are selection heuristics, not human preference scores.
"""

import argparse
import json
import runpy
from pathlib import Path
from itertools import combinations
from functools import lru_cache

import cv2
import numpy as np
from PIL import Image

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
build = runpy.run_path(str(TOOLS / "build-collection.py"))
pal = build["palettes"]
cv2.setNumThreads(1)


def area_info(i):
    full = np.asarray(Image.open(ROOT / i["src"]).convert("RGB"))
    h, w = full.shape[:2]
    box = i.get("crop", [0, 0, 1, 1])
    x0, y0, x1, y1 = (np.array(box) * [w, h, w, h]).round().astype(int)
    crop = full[y0:y1, x0:x1]
    nh, nw = crop.shape[:2]
    f = 408 / max(nh, nw)
    small = cv2.resize(
        crop, (round(nw * f), round(nh * f)), interpolation=cv2.INTER_AREA
    )
    mask = (
        pal["foreground"](small, i)
        if i.get("butterfly")
        else build["masks"](small, i)[0]
    )
    ny, nx = mask.shape
    u = (np.arange(nx) + 0.5) / nx
    v = (np.arange(ny) + 0.5) / ny
    x = x0 + (u * nw).astype(int)
    y = y0 + (v * nh).astype(int)
    pixels = full[y[:, None], x[None, :]]
    # Penalize flat lighting/background in staged shots. Keep the blank ground in artworks.
    gray = cv2.cvtColor(small, cv2.COLOR_RGB2GRAY)
    edge = cv2.morphologyEx(gray, cv2.MORPH_GRADIENT, np.ones((5, 5), np.uint8)).astype(
        "float32"
    )
    if i["cat"] in ("矿物", "工艺"):
        texture = cv2.blur(edge, (9, 9)) > np.clip(
            np.percentile(edge[mask], 35) * 0.8, 7, 22
        )
        if np.count_nonzero(mask & texture) > 0.20 * mask.sum():
            mask = mask & texture
    return full, mask, pixels, x, y, u, v


@lru_cache(None)
def combos(n):
    return np.array(list(combinations(range(n), min(3, n))))


def choose(pix, mask, x, y, cat):
    sy, sx = np.nonzero(mask)
    pts = pal["oklab"](pix[sy, sx])
    lab = pts.astype(np.float32)
    vec = lab * np.array([0.83, 1.31, 1.31], np.float32)
    n = min(18, max(3, len(vec) // 18))
    cv2.setRNGSeed(53)
    sub = vec[:: max(1, len(vec) // 6500)]
    _, _, means = cv2.kmeans(
        sub,
        n,
        None,
        (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_MAX_ITER, 20, 0.0003),
        3,
        cv2.KMEANS_PP_CENTERS,
    )
    err, idx = cv2.batchDistance(vec, means, cv2.CV_32F, normType=cv2.NORM_L2, K=1)
    idx = idx.ravel()
    support = np.bincount(idx, minlength=n) / len(idx)
    d = np.linalg.norm(means[:, None] - means[None, :], axis=2)
    C = np.linalg.norm(means[:, 1:], axis=1) / 1.31
    # Map local contacts at three distances; use only pairs within the mask.
    clusters = np.full(mask.shape, -1, dtype=np.int32)
    clusters[sy, sx] = idx
    near = np.zeros((n, n))
    for step in (1, 4, 12):
        for m in (clusters, clusters.T):
            a, b = m[step:], m[:-step]
            k = (a >= 0) & (b >= 0)
            near += np.bincount(a[k] * n + b[k], minlength=n * n).reshape(n, n)
    near += near.T.copy()
    contrast = (d * near).sum(1) / np.maximum(1, near.sum(1))
    kv = np.quantile(C[idx], 0.96)
    # Effective visual weight, with a separate track for nearly monochrome images.
    tonal = bool(kv < 0.035)
    sat = 0 if tonal else np.minimum(1.5, C / 0.12)
    saliency = 1 + 1.1 * np.minimum(contrast / 0.16, 1) + 2.1 * sat
    mass = support**0.76 * saliency
    mass[support < 0.003] *= 0.18
    mass /= mass.sum()
    # Evaluate complete sets of observed colors. Avoid one-pixel outliers, reward
    # separation and contact. Color fidelity matters more than max range.
    cand = np.flatnonzero(support >= max(0.002, 4 / len(vec)))
    if len(cand) < 3:
        cand = np.argsort(-support)[:3]
    sets = cand[combos(len(cand))]
    a, b, c = sets.T
    distances = np.minimum(np.minimum(d[a], d[b]), d[c])
    cover = 1 - (np.minimum(distances, 0.26) * mass).sum(axis=1) / 0.26
    spread = (
        np.minimum(1, d[a, b] / 0.19)
        + np.minimum(1, d[b, c] / 0.19)
        + np.minimum(1, d[c, a] / 0.19)
    ) / 3
    link = near / np.sqrt(np.maximum(1, near.sum(0)[:, None] * near.sum(0)[None, :]))
    connected = np.sqrt(link[a, b]) + np.sqrt(link[b, c]) + np.sqrt(link[c, a])
    connected /= max(1e-6, connected.max())
    signature = 0 if tonal else np.minimum(1.2, C[sets].max(axis=1) / max(0.08, kv))
    tie = 0.10 if cat == "织物" else 0.045
    score = cover + 0.115 * spread + tie * connected + 0.068 * signature
    score[
        np.minimum(np.minimum(d[a, b], d[a, c]), d[b, c]) < (0.04 if tonal else 0.062)
    ] -= 0.17
    chosen = sets[score.argmax()]
    # Real pixels, not centroids. Prefer positions supported by a local neighborhood.
    members = d[chosen].argmin(0)
    order = np.argsort(-np.bincount(members, weights=support, minlength=3))
    out = []
    for j in chosen[order]:
        local = cv2.blur((clusters == j).astype("float32"), (5, 5))
        rr = np.where(idx == j)[0]
        if not len(rr):
            continue
        winner = rr[(err[rr, 0] - 0.018 * local[sy[rr], sx[rr]]).argmin()]
        py, px = sy[winner], sx[winner]
        code = "#" + bytes(pix[py, px]).hex().upper()
        if code not in [t[0] for t in out]:
            out.append([code, int(x[px]), int(y[py])])
    return out, tonal


def aslab(row):
    return pal["oklab"](np.array([list(bytes.fromhex(c[0][1:])) for c in row]))


def coverage(lab, points):
    """Assign every valid sample to one of the displayed pixels, in choose()'s metric."""
    scale = np.array([0.83, 1.31, 1.31], dtype=np.float32)
    _, idx = cv2.batchDistance(
        np.float32(lab) * scale, np.float32(aslab(points)) * scale,
        cv2.CV_32F, normType=cv2.NORM_L2, K=1,
    )
    counts = np.bincount(idx.ravel(), minlength=len(points))
    assert len(counts) == len(points) and counts.sum() == len(lab) > 0
    return counts.tolist()


def search(mask, pix, u, v, anchors):
    ny, nx = mask.shape
    # A fixed lattice in normalized image coordinates. No names, manually drawn
    # boxes, genre labels, or manual palettes are used for ranking regions.
    m0 = mask.astype("float32")
    color = pal["oklab"](pix)
    L = color[:, :, 0]
    ab = color[:, :, 1:]
    chroma = np.linalg.norm(ab, axis=2)
    diff = np.minimum.reduce(
        [
            np.linalg.norm((color - q) * [0.58, 1.45, 1.45], axis=2)
            for q in aslab(anchors)
        ]
    )
    # Near-neighbor evidence at the subject scale. Clip outliers.
    interest = np.minimum(1.0, diff / 0.18) ** 1.6
    maxC = np.quantile(chroma[mask], 0.95)
    vivid = (
        (np.minimum(1.45, chroma / max(0.085, maxC)) ** 1.7)
        if maxC > 0.038
        else chroma * 0
    )
    heat = interest * (0.78 + 0.85 * vivid)
    ys, xs = np.nonzero(mask)
    bw, bh = (
        max(12, round(0.32 * (xs.max() - xs.min() + 1))),
        max(12, round(0.32 * (ys.max() - ys.min() + 1))),
    )
    bw, bh = min(bw, nx), min(bh, ny)
    top, left = np.meshgrid(
        np.unique(np.linspace(0, ny - bh, 31, dtype=int)),
        np.unique(np.linspace(0, nx - bw, 31, dtype=int)),
        indexing="ij",
    )
    right, bottom = left + bw, top + bh

    def area(z):
        a = cv2.integral(
            np.ascontiguousarray(z * m0, dtype=np.float32), sdepth=cv2.CV_64F
        )
        return a[bottom, right] - a[bottom, left] + a[top, left] - a[top, right]

    valid = area(1)
    support = valid / (bw * bh)

    def mean(z):
        return area(z) / np.maximum(1, valid)

    def std(z):
        return np.sqrt(np.maximum(0, mean(z * z) - mean(z) ** 2))

    richness = np.minimum(
        1, (std(L) + 1.6 * (std(ab[:, :, 0]) + std(ab[:, :, 1]))) / 0.32
    )
    importance = mean(heat)
    # Prefer a change in palette near contrast; avoid peripheral noise and very flat crops.
    score = (
        (importance + 0.065 * mean(vivid) + 0.04 * richness)
        * (0.22 + 0.78 * richness)
        * np.minimum(1, (support / 0.55) ** 0.45)
    )
    score[(valid < 75) | (support < min(0.22, support.max() * 0.62))] = -1
    if score.max() <= 0:
        return None
    p = score.argmax()
    x0, y0, x1, y1 = [int(a.ravel()[p]) for a in (left, top, right, bottom)]
    result = np.zeros_like(mask)
    result[y0:y1, x0:x1] = True
    return result & mask


def diffscore(loc, main):
    if not loc or not main:
        return 0
    return float(
        np.linalg.norm(aslab(loc)[:, None] - aslab(main)[None, :], axis=2).min(1).max()
    )


def study_images():
    catalog = json.loads(
        (ROOT / "looking/catalog.js")
        .read_text()
        .split("const DB = ", 1)[1]
        .strip(" ;\n")
    )
    build["register"]["check_register"](catalog)
    images = {d["sha256"][:20]: d for d in catalog.values() if not d.get("hall")}
    for record in pal["DATA"]["records"]:
        for photo in record["photos"]:
            if not photo["hasImage"]:
                continue
            key = photo["key"]
            crop = pal["REGIONS"][key] if photo["wallCropped"] else [0, 0, 1, 1]
            images[key] = dict(photo, butterfly=True, cat="动物", crop=crop)
    return images


def generate():
    journal = json.loads((ROOT / "journal/swatches.js").read_text().split("=", 1)[1].strip().rstrip(";"))
    other = (ROOT / "looking/collection-swatches.js").read_text()
    journal.update(json.loads(other.split("window.FIELD_SWATCHES, ", 1)[1].strip().removesuffix(");")))
    for key, item in study_images().items():
        full, mask, pixels, x, y, u, v = area_info(item)
        main, tonal = choose(pixels, mask, x, y, item["cat"])
        result = {"subject": main}
        roi = search(mask, pixels, u, v, main)
        if roi is not None:
            detail, _ = choose(pixels, roi, x, y, item["cat"])
            if len(detail) == 3 and diffscore(detail, main) >= 0.08:
                result["detail"] = detail
        for group in result.values():
            assert len(set(p[0] for p in group)) == len(group) == 3, key
            for code, px, py in group:
                assert code == "#" + bytes(full[py, px]).hex().upper()
        lab = pal["oklab"](pixels[mask])
        printed = journal[key]["points"]
        counts = {
            "subject": coverage(lab, main),
            "native": coverage(lab, printed[:3]),
            "journal": coverage(lab, printed),
        }
        if "detail" in result:
            counts["detail"] = coverage(pal["oklab"](pixels[roi]), result["detail"])
            assert sum(counts["detail"]) <= sum(counts["subject"])
        result["counts"] = counts
        if tonal:
            result["tonal"] = True
        yield key, result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    path = ROOT / "looking/color-studies.js"
    studies = dict(generate())
    entries = [
        f'  "{key}":' + json.dumps(row, separators=(",", ":"))
        for key, row in studies.items()
    ]
    js = "// Generated by tools/build-color-studies.py. Full-image coordinates and per-region sample counts.\n"
    js += "window.COLOR_STUDIES = {\n" + ",\n".join(entries) + "\n};\n"
    if args.check:
        assert js == path.read_text(), "Color study data is stale"
    else:
        path.write_text(js)
    print(
        len(studies),
        "images,",
        sum("detail" in e for e in studies.values()),
        "distinct details",
    )
