"""Prepare a compact, real-pixel colour histogram for each permitted image."""
import argparse
import base64
import json
from pathlib import Path
import runpy
import struct

import cv2
import numpy as np

TOOLS = Path(__file__).resolve().parent
study = runpy.run_path(str(TOOLS / "build-color-studies.py"))
OUTPUT = TOOLS.parent / "looking/picker-samples.js"
DETAIL = OUTPUT.with_name("detail-samples.js")


def tighten(pixels, mask, u, v):
    """Refine a studio subject, avoiding the paper and shadows near the edges."""
    margin = np.minimum(np.minimum(v, 1 - v)[:, None], np.minimum(u, 1 - u))
    labels = np.where(mask, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype("uint8")
    labels[(margin > .355) & mask] = cv2.GC_FGD
    labels[margin < .06] = cv2.GC_BGD
    if not (labels == cv2.GC_FGD).any():
        return mask
    cv2.setRNGSeed(8823)
    cv2.grabCut(pixels.copy(), labels, None, None, None, 4, cv2.GC_INIT_WITH_MASK)
    _, ids, stats, _ = cv2.connectedComponentsWithStats(labels % 2)
    body = ids == 1 + stats[1:, cv2.CC_STAT_AREA].argmax()
    tight = cv2.erode(body.astype("uint8"), np.ones((5, 5), np.uint8)) > 0
    return mask & tight if (mask & tight).sum() > .36 * mask.sum() else mask


def histogram(item):
    full, mask, pixels, x, y, u, v = study["area_info"](item)
    if item["cat"] == "工艺":
        mask = tighten(pixels, mask, u, v)
    return encode(item, full, mask, pixels, x, y)


def detail_histogram(item, record):
    """Reuse the catalogue's distinctive patch, retaining its full-image bounds."""
    full, mask, pixels, x, y, u, v = study["area_info"](item)
    roi = study["search"](mask, pixels, u, v, record["subject"])
    assert roi is not None and roi.sum() == sum(record["counts"]["detail"]), item["src"]
    rows, cols = np.nonzero(roi)
    bounds = [int(x[cols.min()]), int(y[rows.min()]), int(x[cols.max()])+1, int(y[rows.max()])+1]
    return dict(bounds=bounds, samples=encode(item, full, roi, pixels, x, y))


def encode(item, full, mask, pixels, x, y):
    sy, sx = np.nonzero(mask)
    lab = study["pal"]["oklab"](pixels[sy, sx])
    vec = np.float32(lab * [.84, 1.45, 1.45])
    cv2.setRNGSeed(8803)
    n = min(42, len(vec))
    _, _, centers = cv2.kmeans(
        vec[::max(1, len(vec) // 11500)], n, None,
        (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_MAX_ITER, 40, .0001),
        4, cv2.KMEANS_PP_CENTERS,
    )
    err, idx = cv2.batchDistance(vec, centers, cv2.CV_32F, normType=cv2.NORM_L2, K=1)
    idx = idx.ravel()
    labels = np.full(mask.shape, -1, dtype="int32")
    labels[sy, sx] = idx
    dist = np.linalg.norm(centers[:, None] - centers[None, :], axis=2)
    near = np.zeros((n, n))
    for step in (1, 4, 12):
        for mat in (labels, labels.T):
            a, b = mat[step:], mat[:-step]
            valid = (a >= 0) & (b >= 0)
            near += np.bincount(a[valid]*n + b[valid], minlength=n*n).reshape(n, n)
    near += near.T.copy()
    edge = np.sum(near * dist, axis=1) / np.maximum(1, near.sum(1))
    payload = bytearray()
    distinct = set()
    inside = np.maximum(labels, 0)
    for j in range(n):
        members = np.flatnonzero(idx == j)
        if not len(members):
            continue
        pos = sy[members], sx[members]
        # Prefer representative real pixels in a continuous patch over isolated noise.
        density = cv2.blur((labels == j).astype("float32"), (5, 5))[pos]
        similar = (dist[j, inside] < .062) & mask
        solid = cv2.blur(similar.astype("float32"), (5, 5))[pos]
        best = members[(err[members, 0] - .011*density - .017*solid).argmin()]
        py, px = sy[best], sx[best]
        a, b = int(x[px]), int(y[py])
        rgb = bytes(full[b, a])
        distinct.add(rgb)
        assert rgb == bytes(pixels[py, px])
        # 11 bytes per bin. RGB, full-image x/y, sample count, local contrast.
        payload += rgb + struct.pack(">HH", a, b) + len(members).to_bytes(3, "big")
        payload.append(min(255, round(1000 * edge[j])))
    assert len(distinct) >= 8, item["src"]
    return base64.b64encode(payload).decode("ascii")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--detail-only", action="store_true")
    args = parser.parse_args()
    records = json.loads(OUTPUT.with_name("color-studies.js").read_text().split("window.COLOR_STUDIES = ", 1)[1].strip(" ;\n"))
    images = study["study_images"]()
    for dest, var in [(DETAIL, "DETAIL_SAMPLES"), (OUTPUT, "PICKER_SAMPLES")]:
        if dest == OUTPUT and args.detail_only:
            break
        samples = {}
        for key, item in images.items():
            if dest == DETAIL and "detail" not in records[key]:
                continue
            samples[key] = detail_histogram(item, records[key]) if dest == DETAIL else histogram(item)
            if len(samples) % 100 == 0:
                print(len(samples), "images processed", flush=True)
        js = f"// Generated by tools/build-picker.py\nwindow.{var} = "
        js += json.dumps(samples, indent=1) + ";\n"
        if args.check:
            assert js == dest.read_text(), f"Rebuild {dest.name}"
        else:
            dest.write_text(js)
        print(len(samples), var, "histograms", len(js), "bytes")
