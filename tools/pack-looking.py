"""Build an offline copy without duplicating the collection in the repository."""

import argparse
import base64
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
MUSEUM = 'https://alfro6ull.github.io/butterfly-specimen-museum/butterflies.html'


def inline(path, mime):
    contents = base64.b64encode((ROOT / path).read_bytes()).decode('ascii')
    return 'data:' + mime + ';base64,' + contents


def embed_script(match):
    path = match[1]
    script = (ROOT / path).read_text(encoding='utf-8')
    if path == 'looking/catalog.js':
        data = json.loads(script.split('const DB = ', 1)[1].strip(' ;\n'))
        for entry in data.values():
            for key in ('src', 'thumb'):
                entry[key] = inline(entry[key], 'image/webp')
        script = 'const DB = ' + json.dumps(data, ensure_ascii=False) + ';'
    script = re.sub(r'</script', r'<\\/script', script, flags=re.IGNORECASE)
    return '<script>' + script + '</script>'


def build(path):
    if path.suffix.lower() != '.html' or path.resolve() in (ROOT / 'index.html', ROOT / 'butterflies.html'):
        raise ValueError('Choose a new HTML file, not a site entry point')
    html = (ROOT / 'index.html').read_text(encoding='utf-8')
    html = re.sub(r'<link rel="stylesheet" href="(looking/[\w-]+\.css)(?:\?v=[\w-]+)?">',
                  lambda m: '<style>' + (ROOT / m[1]).read_text(encoding='utf-8') + '</style>', html)
    html = html.replace('looking/mark.svg', inline('looking/mark.svg', 'image/svg+xml'))
    html = re.sub(r'<script src="(looking/[\w-]+\.js)(?:\?v=[\w-]+)?"></script>', embed_script, html)
    if not (path.resolve().parent / 'butterflies.html').is_file():
        html = html.replace('butterflies.html', MUSEUM)
        html = html.replace('常设馆 · 蝴蝶标本馆', '联网访问蝴蝶常设馆')
    path.write_text(html, encoding='utf-8')
    print('Offline exhibition:', path)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    build(parser.parse_args().output)
