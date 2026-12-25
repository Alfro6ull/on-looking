"""Build an offline copy without duplicating the collection in the repository."""

import argparse
import base64
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
MUSEUM = 'https://alfro6ull.github.io/on-looking/butterflies.html'


def inline(path, mime):
    contents = base64.b64encode((ROOT / path).read_bytes()).decode('ascii')
    return 'data:' + mime + ';base64,' + contents


# Reuse one object URL for each embedded thumbnail, even after repeated searches.
BLOB_HELPER = """
    function localWebp(base64) {
        const raw = atob(base64);
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
        return URL.createObjectURL(new Blob([bytes], {type: 'image/webp'}));
    }
"""


def embed_script(match):
    path = match[1]
    script = (ROOT / path).read_text(encoding='utf-8')
    if path == 'looking/catalog.js':
        data = json.loads(script.split('const DB = ', 1)[1].strip(' ;\n'))
        for entry in data.values():
            entry['src'] = inline(entry['src'], 'image/webp')
            entry['thumb'] = inline(entry['thumb'], 'image/webp').split(',', 1)[1]
        script = BLOB_HELPER + 'const DB = ' + json.dumps(data, separators=(',', ':')) + ';'
        script += 'for (const d of Object.values(DB)) d.thumb = localWebp(d.thumb);\n'
    elif path == 'data/catalog.js':
        gallery = json.JSONDecoder().raw_decode(script.split('=', 1)[1])[0]
        records = gallery['records']
        curated = (ROOT / 'looking/catalog.js').read_text(encoding='utf-8')
        existing = {d.get('hall') for d in json.loads(curated.split('const DB = ', 1)[1].strip(' ;\n')).values()}
        for entry in records:
            # Entries use the first view. Other photographs open in the specialist archive.
            photo = entry['photos'][0]
            if entry['id'] not in existing and photo['hasImage']:
                photo['embedded'] = inline(photo['src'], 'image/webp').split(',', 1)[1]
        script = 'window.MUSEUM_DATA = ' + json.dumps({'records': records}, ensure_ascii=False, separators=(',', ':')) + ';'
        # Keep full-resolution data URLs out of the grid.
        script += """
        for (const {photos:[photo]} of window.MUSEUM_DATA.records) {
            if (!photo.embedded) continue;
            photo.wallSrc = photo.src = localWebp(photo.embedded);
            delete photo.embedded;
        }
        """
    script = re.sub(r'</script', r'<\\/script', script, flags=re.IGNORECASE)
    return '<script>' + script + '</script>'


def build(path):
    if path.suffix.lower() != '.html' or path.resolve() in (ROOT / 'index.html', ROOT / 'butterflies.html'):
        raise ValueError('Choose a new HTML file, not a site entry point')
    html = (ROOT / 'index.html').read_text(encoding='utf-8')
    html = re.sub(r'<link rel="stylesheet" href="(looking/[\w-]+\.css)(?:\?v=[\w-]+)?">',
                  lambda m: '<style>' + (ROOT / m[1]).read_text(encoding='utf-8') + '</style>', html)
    html = html.replace('looking/guan.svg', inline('looking/guan.svg', 'image/svg+xml'))
    html = re.sub(r'<script src="((?:looking|data)/[\w-]+\.js)(?:\?v=[\w-]+)?"></script>', embed_script, html)
    if not (path.resolve().parent / 'butterflies.html').is_file():
        html = html.replace('butterflies.html', MUSEUM)
    path.write_text(html, encoding='utf-8')
    print('Offline catalogue:', path)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    build(parser.parse_args().output)
