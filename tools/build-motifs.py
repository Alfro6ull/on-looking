"""Measure photo silhouettes, high-contrast segments and local markings.

Uses the same Python environment as build-palettes.py. Never infer a licence from
a collection: keys are approved per image after checking the original media.
"""
import base64
import csv
import io
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / 'tools'
APPROVED = json.loads((TOOLS/'approved-photos.json').read_text())
REFINE = json.loads((TOOLS/"motif-regions.json").read_text())
REGIONS = json.loads((TOOLS/'regions.json').read_text())
RECORDS = json.loads((ROOT/'data/catalog.js').read_text().split('=', 1)[1].strip().rstrip(';'))['records']
POINTS = json.loads((ROOT/'journal/swatches.js').read_text().split('=', 1)[1].strip().rstrip(';'))
RIGHTS = {row["SHA-256"][:20]:row for row in csv.DictReader((ROOT/'credits.csv').open(encoding="utf-8-sig")) if row["SHA-256"]}
CODES = ("CC0 1.0", "CC BY 4.0", "CC BY-SA 4.0")
MORPHO = 'd50255879852a1f8d502'
cv2.setNumThreads(1)


def boundary(points, limit, scale):
    epsilon = .7
    while len(points) > limit:
        points = cv2.approxPolyDP(points, epsilon, True)
        epsilon *= 1.2
    return np.rint((points.reshape(-1, 2)-scale[0])*scale[1]+[100,100]).astype(int).tolist()


def silhouette(image, mask, seeds):
    h,w = image.shape[:2]
    if mask is not None:
        foreground = mask > 120
    else:
        # Background estimate with a tilted plane for unevenly lit paper.
        y,x = np.mgrid[-1:1:complex(h), -1:1:complex(w)]
        edges = (abs(y) > .95) | (abs(x) > .95)
        coords = np.stack([np.ones_like(x),x,y],axis=-1)
        rgb = cv2.GaussianBlur(image,(5,5),0).astype(float)
        fit = edges
        for _ in range(3):
            paper = coords @ np.linalg.lstsq(coords[fit],rgb[fit],rcond=None)[0]
            delta = np.linalg.norm(rgb-paper,axis=-1)
            fit = edges & (delta <= max(14,np.percentile(delta[edges],69)))
        foreground = delta > np.clip(np.percentile(delta[edges],60)*2,29,88)
    if seeds:
        grid = np.where(foreground,cv2.GC_PR_FGD,cv2.GC_PR_BGD).astype('uint8')
        grid[:3,:] = grid[-3:,:] = grid[:,:3] = grid[:,-3:] = cv2.GC_BGD
        for u,v in seeds:
            if 4<=u<w-4 and 4<=v<h-4:
                cv2.circle(grid,(u,v),2,cv2.GC_FGD,-1)
        cv2.setRNGSeed(42)
        cv2.grabCut(image,grid,None,None,None,3,cv2.GC_INIT_WITH_MASK)
        foreground = (grid%2)>0
    bw = foreground.astype('uint8')
    bw[[0,-1],:] = 0
    bw[:,[0,-1]] = 0
    bw = cv2.morphologyEx(bw,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
    bw = cv2.morphologyEx(bw,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(11,11)))
    contours = cv2.findContours(bw,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)[0]
    contour = max(contours,key=cv2.contourArea)
    body = np.zeros_like(bw)
    cv2.drawContours(body,[contour],-1,1,cv2.FILLED)
    return contour,body


def extract(photo):
    key = photo['key']
    code = CODES.index(photo['license'])
    credit = RIGHTS[key]
    assert key in APPROVED[CODES[code]]
    assert photo['license']==credit['照片许可'] and photo['originalURL']==credit['发布方图像直接链接']
    assert photo['source']==credit['出处页'] and photo['evidence']==credit['逐图许可依据']
    # Ten Smithsonian rows repeat the same institution in reverse order.
    byline = credit['展示署名'].removesuffix(" / National Museum of Natural History, Smithsonian Institution")
    assert photo['credit'] and photo['credit'] in (credit['展示署名'], byline)
    assert photo['licenseURL'].rstrip('/')==credit['许可链接'].rstrip('/')
    with Image.open(ROOT/photo['src']) as im:
        pixels = np.array(im.convert('RGB'))
    height,width = pixels.shape[:2]
    x0,y0,x1,y1 = np.rint(np.array(REFINE.get(key,{}).get('crop', REGIONS.get(key,[0,0,1,1])))*[width,height,width,height]).astype(int)
    scale = 408/max(x1-x0,y1-y0)
    w,h = round((x1-x0)*scale),round((y1-y0)*scale)
    image = cv2.resize(pixels[y0:y1,x0:x1],(w,h),interpolation=cv2.INTER_AREA)
    mask = None
    if photo.get('wallMask'):
        with Image.open(io.BytesIO(base64.b64decode(photo['wallMask'].split(',')[1]))) as im:
            mask = cv2.resize(np.array(im.convert('RGBA'))[:,:,3],(w,h))
    seeds = [(round((x-x0)*scale),round((y-y0)*scale)) for _,x,y in POINTS[key]['points']] if REFINE.get(key,{}).get('refine') else []
    override = REFINE.get(key,{})
    if override.get('dark'):
        mask = (image.max(axis=2)>62).astype('uint8')*255
    if override.get('boundary'):
        # A reviewed polygon for white wings on pale paper and similar cases.
        mask = np.zeros((h,w),np.uint8)
        poly = np.array(override['boundary']).reshape(-1,2)*[w/100,h/100]
        cv2.fillPoly(mask,[np.rint(poly).astype(np.int32)],255)
    return features(image, mask, seeds, POINTS[key]['points'], scale, x0, y0,
                    code, bool(override.get('boundary')), key == MORPHO, photo['view'] != '合翅侧面')


def features(image, mask, seeds, samples, scale, x0=0, y0=0, code=0, hand=False,
             morpho=False, prefer_right=False):
    h, w = image.shape[:2]
    contour,body = silhouette(image,mask,seeds)
    l,t,ww,hh = cv2.boundingRect(contour)
    frame = (np.array([l+ww/2,t+hh/2]),192/max(ww,hh))
    outline = boundary(contour,88,frame)
    inner = cv2.erode(body,np.ones((9,9),np.uint8))
    if not np.any(inner):
        inner = body
    grey = cv2.cvtColor(image,cv2.COLOR_RGB2GRAY)
    lab = cv2.cvtColor(image,cv2.COLOR_RGB2LAB).astype(np.float32)
    contrast = np.linalg.norm(cv2.GaussianBlur(lab,(5,5),1.3)-cv2.GaussianBlur(lab,(0,0),10),axis=2)
    # Select ridges of substantial length and suppress nearby duplicates.
    edges = cv2.Canny(cv2.GaussianBlur(grey,(5,5),1.1),18,52)*inner
    lines = cv2.HoughLinesP(edges,1,np.pi/180,12,minLineLength=13,maxLineGap=4)
    veins,centres = [],[]
    if lines is not None:
        for line in sorted(lines.reshape(-1,2,2),key=lambda line:-np.linalg.norm(line[0]-line[1])):
            mid = np.mean(line,axis=0)
            if all(np.linalg.norm(pt-mid)>13 for pt in centres):
                veins.append(boundary(line,2,frame))
                centres.append(mid)
            if len(veins)==22:
                break
    # Compact patches in the interior provide a repeatable, non-random rhythm.
    dyn = contrast[inner>0]
    patches = ((contrast>np.percentile(dyn,83)) & (inner>0)).astype('uint8')
    patches = cv2.morphologyEx(patches,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    islands = cv2.findContours(patches,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)[0]
    candidates = []
    for item in islands:
        area = cv2.contourArea(item)
        if area < 10:
            continue
        x,y,iw,ih = cv2.boundingRect(item)
        ax,ay = x+iw/2,y+ih/2
        if not inner[int(ay),int(ax)]:
            continue
        weight = np.sqrt(min(area,480))*(area/iw/ih)**.52
        weight *= contrast[y:y+ih,x:x+iw].mean()**.5
        if ax<l+ww*.48 and prefer_right:
            weight *= .29
        candidates.append((weight,ax,ay,np.sqrt(area/np.pi)))
    chosen = []
    for _,x,y,r in sorted(candidates,reverse=True):
        if all(np.hypot(xx-x,yy-y)>min(ww,hh)*.113 for xx,yy,rr in chosen):
            chosen.append((x,y,r))
        if len(chosen)==9:
            break
    typ='patch'
    if len(chosen)<4:
        typ='sample'
        chosen=[((x-x0)*scale,(y-y0)*scale,3+contrast[np.clip(round((y-y0)*scale),0,h-1),np.clip(round((x-x0)*scale),0,w-1)]*.2) for _,x,y in samples]
    points=[[round(x/scale+x0),round(y/scale+y0),round(r/scale,1)] for x,y,r in chosen]
    if morpho:
        # Hand located, centres and effective radii measured from the dark cores.
        points=[[1153,106,3.9],[1097,232,15.5],[1110,311,18.4],[1003,512,14.5],[988,665,11.7],[949,717,13.2],[914,773,7.8]]
        typ='eye'
    return dict(license=code,hand=hand,outline=outline,veins=veins,spots=sorted(points,key=lambda pt:pt[1]),type=typ)


def main():
    photos = [p for r in RECORDS for p in r['photos'] if p.get('hasImage')]
    ids = [key for keys in APPROVED.values() for key in keys]
    assert len(ids)==len(set(ids)) and set(ids)<=set(p['key'] for p in photos)
    data = {p['key']:extract(p) for p in photos if p['key'] in ids}
    header = ('// Derived outlines, line segments and marking centres. These records retain the\n'
              '// photo licences (0 CC0, 1 BY 4.0, 2 BY-SA 4.0). Attribution, sources and\n'
              '// licence links per key (first 20 characters of SHA-256): ../credits.csv.\n'
              'window.MUSEUM_MOTIFS = {\n')
    records = [f'  "{k}":'+json.dumps(v,separators=(',',':')) for k,v in sorted(data.items())]
    (ROOT/'data/motifs.js').write_text(header+',\n'.join(records)+'\n};\n')
    print(f'Measured {len(data)} approved photographs.')


if __name__=='__main__':
    main()
