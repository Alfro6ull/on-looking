"""Validate the approved CC0 register and sample each exhibition window (Pillow)."""

import argparse
import base64
import csv
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
COLS, ROWS = 48, 32
CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/'
FIELDS = ('id title sub sourceTitle cat origin number credit url original license '
          'licenseURL check proof policy sourceData sha256').split()


def check_register(catalog):
    """Compare the approved per-file CSV to the public records without network access."""
    with (ROOT / 'looking/credits.csv').open(encoding='utf-8-sig', newline='') as stream:
        rows = list(csv.reader(stream))[1:]
    assert len(catalog) == len(rows) == len(set(row[0] for row in rows))
    assert len(catalog) == len({r['sha256'] for r in catalog.values()})
    assert len(catalog) == len({r['original'] for r in catalog.values()})
    assert len(catalog) == len({r['url'] for r in catalog.values()})
    assert len(catalog) == len({(r['origin'], r['number']) for r in catalog.values()})
    for row in rows:
        key = row[0]
        r = catalog[key]
        assert row[:-1] == [str(r.get(f, '')) for f in FIELDS], key
        assert r['licenseURL'] == CC0 and r['license'] == 'CC0 1.0'
        assert re.fullmatch(r'[0-9a-f]{64}', r['sha256']) and r['id'] == key
        assert r['number'] and r['credit'] and r['origin']
        for field in ('original', 'policy', 'proof', 'url'):
            assert urlsplit(r[field]).scheme == 'https', (key, field)
        # An occurrence or dataset license is not evidence for its associated photo.
        site = urlsplit(r['url']).hostname
        if site == 'www.gbif.org':
            assert r['check'].replace('http:', 'https:') == 'media[].license = ' + CC0
        elif site in ('www.si.edu', 'qrius.si.edu', 'n2t.net'):
            if site == 'n2t.net':  # Smithsonian's permanent mineral record identifiers
                assert r['url'].startswith('https://n2t.net/ark:/65665/3')
                assert r['sourceData'].startswith(
                    'https://smithsonian-open-access.s3-us-west-2.amazonaws.com/metadata/edan/nmnhminsci/')
            if r.get('added'):
                assert r['policy'] == 'https://www.si.edu/openaccess/faq'
                assert r['proof'].startswith('https://n2t.net/ark:/65665/m3')
                assert r['original'].startswith('https://ids.si.edu/ids/')
                assert r['check'].startswith('media.usage.access = CC0 · media:NMNH-')
                if site == 'qrius.si.edu':
                    assert r['url'].endswith('/browse/object/' + key.removeprefix('si'))
                    assert '/edan/nmnheducation/' in r['sourceData']
            assert r['check'].startswith('media.usage.access = CC0 · media:')
        elif site == 'www.clevelandart.org':
            assert r['check'] == 'share_license_status = CC0'
            if r.get('added'):
                assert r['proof'] == 'https://openaccess-api.clevelandart.org/api/artworks/' + r['number']
                assert r['original'].startswith('https://openaccess-cdn.clevelandart.org/' + r['number'] + '/')
        elif site == 'www.metmuseum.org':
            assert r['check'] == 'Public Domain · isPublicDomain = true'
        else:
            raise ValueError(f'Review image rights before admitting {site}')
        assert r['src'] == f'looking/media/{key}.webp'
        assert r['thumb'] == f'looking/thumb/{key}.webp'
        with Image.open(ROOT / r['thumb']) as thumb:
            thumb.load()
            assert thumb.format == 'WEBP'


def sample(obj):
    with Image.open(ROOT / obj['src']) as image:
        width, height = image.size
        assert (width, height) == (obj['width'], obj['height'])
        assert image.format == 'WEBP'
        # Same as box() in core.js at the aspect ratio of the color grid.
        cx, cy, crop, *anchor = obj['fr']
        ratio = width / height * ROWS / COLS
        w = min(crop, 1, 1 / ratio)
        h = w * ratio
        x = min(max(cx - w / 2, 0), 1 - w)
        y = min(max(anchor[0] if anchor else cy - h / 2, 0), 1 - h)
        pixels = image.convert('RGB').load()
        samples = bytearray()
        for j in range(ROWS):
            for i in range(COLS):
                a = int((x + (i + .5) * w / COLS) * width)
                b = int((y + (j + .5) * h / ROWS) * height)
                samples.extend(pixels[a, b])
        return base64.b64encode(samples).decode('ascii')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify index without writing')
    args = parser.parse_args()
    source = (ROOT / 'looking/catalog.js').read_text(encoding='utf-8')
    catalog = json.loads(source.split('const DB = ', 1)[1].strip(' ;\n'))
    check_register(catalog)
    result = {key: sample(row) for key, row in catalog.items()}
    data = dict(cols=COLS, rows=ROWS, pixels=result)
    output = ('// Generated by tools/index-looking.py\nconst colorIndex = '
              + json.dumps(data, separators=(',', ':')) + ';\n')
    target = ROOT / 'looking/colors.js'
    if args.check:
        assert target.read_text(encoding='utf-8') == output, 'Stale index'
    else:
        target.write_text(output, encoding='utf-8')
    print(f'Checked {len(result)} records, image pairs and {COLS * ROWS * len(result)} color samples.')
