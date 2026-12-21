#!/usr/bin/env python3
"""
Check a website's OpenAPI spec (/api/{website}/openapi/, Multisite's WebsiteOpenApi) against
the website API's real responses: every GET endpoint of the website, path parameters from the
spec's enums and from the API itself (page ids from static-paths, the first items of each
collection), each 200 response validated against its schema.

Usage: website-openapi-check.py BASE WEBSITE [query]
       website-openapi-check.py https://processwire.ddev.site example "lang=es&schema=1"

The query is added to every request (the spec's too: env=dev checks hidden content).
Strict: objects with properties get additionalProperties: false, so keys a response has and its
schema doesn't document fail (JsonApi's File stays open: it is the allOf base of Image).
Needs Python's jsonschema (Draft 2020-12). Exit code 1 on any failure.
"""
import copy, json, ssl, sys, urllib.request
import jsonschema
from jsonschema import Draft202012Validator, RefResolver

base, website = sys.argv[1], sys.argv[2]
extra = sys.argv[3] if len(sys.argv) > 3 else ''
ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE

def get(url):
    try:
        with urllib.request.urlopen(url, context=ctx) as r:
            return r.status, r.headers.get('Content-Type', ''), r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get('Content-Type', ''), e.read()

def q(url, more=''):
    parts = [p for p in (extra, more) if p]
    return url + ('?' + '&'.join(parts) if parts else '')

status, _, body = get(q(f'{base}/api/{website}/openapi/'))
assert status == 200, (status, body[:200])
spec = json.loads(body)

def strict(node, in_all_of=False):
    if isinstance(node, dict):
        node = {k: (strict(v, k == 'allOf') if k != 'allOf' else [strict(x, True) for x in v]) for k, v in node.items()}
        if not in_all_of and node.get('type') == 'object' and isinstance(node.get('properties'), dict) and node['properties'] \
                and 'additionalProperties' not in node:
            node['additionalProperties'] = False
        return node
    if isinstance(node, list):
        return [strict(v) for v in node]
    return node

strict_spec = strict(copy.deepcopy(spec))
# File is the allOf base of Image (JsonApi): it stays open
strict_spec['components']['schemas'].get('File', {}).pop('additionalProperties', None)
# allOf of two objects can't both be closed: the index (WebsiteInfo + links) is checked open
resolver = RefResolver.from_schema(strict_spec)

# Values for path parameters, from the API itself
def jget(path, more=''):
    s, _, b = get(q(f'{base}/api/{website}/{path}', more))
    return json.loads(b) if s == 200 else None

static = jget('static-paths/') or []
ids = [str(p['props']['id']) for p in static]
items = []
for c in (jget('collections/') or {'items': []})['items']:
    col = jget(f"collections/{c['name']}/")
    for it in (col or {}).get('items', [])[:3]:
        items.append((c['name'], it['name']))

urls = []
prefix = f'/api/{website}/'
for path, ops in spec['paths'].items():
    if 'get' not in ops or not path.startswith(prefix):
        continue
    op = ops['get']
    params = {p['name']: p for p in op.get('parameters', []) if p.get('in') == 'path'}
    if path.endswith('/openapi/ui/'):
        s, ct, _ = get(q(base + path))
        print(('OK  ' if s == 200 and 'text/html' in ct else 'FAIL') + f' {path} {s} {ct}')
        continue
    if '{item}' in path:
        for c, i in items:
            urls.append((path, path.replace('{collection}', c).replace('{item}', i), ''))
        continue
    if '{id}' in path:
        for i in ids:
            urls.append((path, path.replace('{id}', i), ''))
        continue
    variants = [(path, '')]
    for name, p in params.items():
        values = p.get('schema', {}).get('enum', [])
        if not values:
            print(f'NOTE {path}: no values for {{{name}}}')
        variants = [(v.replace('{' + name + '}', val), '') for v, _ in variants for val in values]
    if path.endswith('/route/'):
        variants = [(path, 'path=/'), (path, 'path=/about/team/')]
    if path.endswith('/pages/'):
        variants.append((path, 'path=/about/'))
    for url, more in variants:
        urls.append((path, url, more))

fails = 0
for template, url, more in urls:
    full = q(base + url, more)
    s, ct, b = get(full)
    if s != 200:
        print(f'FAIL {full}: HTTP {s} {b[:120]!r}'); fails += 1; continue
    data = json.loads(b)
    if url.endswith('/openapi/'):
        print(f'OK   {full}'); continue
    content = strict_spec['paths'][template]['get']['responses']['200'].get('content')
    if not content:
        print(f'NOTE {full}: no response schema'); continue
    schema = content['application/json']['schema']
    errors = sorted(Draft202012Validator(schema, resolver=resolver).iter_errors(data), key=lambda e: list(e.absolute_path))
    if errors:
        fails += 1
        print(f'FAIL {full}')
        for e in errors[:5]:
            print('     ', '/'.join(map(str, e.absolute_path)), '-', e.message[:300])
            for sub in (e.context or [])[:6]:
                print('        ·', '/'.join(map(str, sub.absolute_path)), sub.message[:200])
    else:
        print(f'OK   {full}')
print(f'{len(urls)} responses, {fails} failed')
sys.exit(1 if fails else 0)
