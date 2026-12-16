#!/usr/bin/env python3
"""Generate per-article exact subsets of FangZheng ShuSong (方正书宋简体).

The article body only (the `#post-content` prose, headings/code excluded — see
scripts/apply-body-font.mjs, which extracts the text from built HTML) is set in
FZShuSong in `fontStyle: 'shusong'` mode. The full font is 3.0MB; each article
gets its own subset sized to the characters it actually renders (median ~100KB
for 23 posts, 261216 measured).

  - input : TEMP/body-font/chars.json written by `apply-body-font.mjs generate`
            ({ pages: [{ page, text }] }, text already includes U+0020)
  - source: scripts/data/FZSSJW.ttf (FZShuSong-Z01S v5.30, git-ignored — keep a
            local copy; source hash is recorded in the manifest)
  - output: public/fonts/fzshusong-pages/<sha256[:16]>.woff2 + manifest.json
            (both COMMITTED: CI and deploys need no Python — the Node injector
            only reads the manifest)

Deterministic: a fresh TTFont per page, no timestamp recalc, same options →
identical bytes → same filename. Re-run after editing any post's content:
    pnpm build && pnpm gen:bodyfonts
(`pnpm check:bodyfonts` verifies a build against the manifest.)
"""
import argparse
import hashlib
import io
import json
import re
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

# Vertical-writing tables (vhea/vmtx) and legacy hinting tables the browser
# never uses; dropping them saves ~0.1% (measured 261216).
DROP_TABLES = ['vhea', 'vmtx', 'VDMX', 'DSIG']


# Same explicit set as WS_RE in scripts/apply-body-font.mjs.
WS_RE = re.compile(r'[\t\n\v\f\r \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]')


def text_hash(text: str) -> str:
    """Same digest as textHash() in scripts/apply-body-font.mjs: sha256 of the
    sorted unique non-whitespace codepoints joined by commas, first 16 hex chars."""
    cps = sorted({ord(c) for c in text if not WS_RE.match(c)})
    return hashlib.sha256(','.join(map(str, cps)).encode('ascii')).hexdigest()[:16]


def name_of(font: TTFont, name_id: int) -> str:
    for rec in font['name'].names:
        if rec.nameID == name_id:
            try:
                return rec.toUnicode()
            except UnicodeDecodeError:
                continue
    return ''


def subset_woff2(font_path: Path, cps: list[int]):
    """Subset the source font down to cps; returns (woff2 bytes, glyph count).
    Self-checks that the written cmap is exactly cps (no more, no less)."""
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.hinting = True
    opts.name_IDs = ['*']
    opts.notdef_glyph = True
    opts.recommended_glyphs = True
    opts.drop_tables += DROP_TABLES

    # recalcTimestamp=False: otherwise save() stamps head.modified with the
    # current second and two runs produce different bytes / filenames.
    font = TTFont(str(font_path), recalcTimestamp=False)
    subsetter = subset.Subsetter(opts)
    subsetter.populate(unicodes=cps)
    subsetter.subset(font)
    buf = io.BytesIO()
    font.flavor = 'woff2'
    font.save(buf)
    data = buf.getvalue()

    # fontTools keeps a few extra glyphs pulled in by the GSUB layout closure
    # (the source font has a `vert` feature mapping fullwidth brackets to
    # vertical forms, so e.g. having （ can also carry ）). Those extras stay in
    # the cmap and do no harm; what must hold is that every requested codepoint
    # made it in.
    check = TTFont(io.BytesIO(data))
    got = set(check.getBestCmap())
    lost = sorted(set(cps) - got)
    if lost:
        raise SystemExit(f'[body-fonts] subset self-check failed: {len(lost)} codepoints missing: '
                         f'{lost[:8]}')
    return data, check['maxp'].numGlyphs, len(got - set(cps))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chars', required=True, help='JSON from apply-body-font.mjs generate')
    ap.add_argument('--font', default='scripts/data/FZSSJW.ttf')
    ap.add_argument('--out', default='public/fonts/fzshusong-pages')
    args = ap.parse_args()

    font_path = Path(args.font)
    if not font_path.exists():
        raise SystemExit(f'[body-fonts] source font not found: {font_path}')
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    src = TTFont(str(font_path), lazy=True)
    cmap = set(src.getBestCmap())
    family = name_of(src, 1) or 'FZShuSong-Z01S'
    version = name_of(src, 5) or ''
    src_hash = hashlib.sha256(font_path.read_bytes()).hexdigest()

    chars = json.loads(Path(args.chars).read_text(encoding='utf-8'))
    entries = {}
    kept_files = set()
    for item in chars['pages']:
        page = item['page']
        text = item['text']
        cps = sorted({ord(c) for c in text if ord(c) in cmap})
        missing = ''.join(sorted({c for c in text if not WS_RE.match(c) and ord(c) not in cmap}))
        if not cps:
            raise SystemExit(f'[body-fonts] no subsettable characters in {page}')
        data, glyphs, layout_extra = subset_woff2(font_path, cps)
        name = hashlib.sha256(data).hexdigest()[:16] + '.woff2'
        (out_dir / name).write_bytes(data)
        kept_files.add(name)
        entries[page] = {
            'file': name,
            'bytes': len(data),
            'glyphs': glyphs,
            'chars': len(cps),
            'textHash': text_hash(text),
            'missing': missing,
            'layoutExtra': layout_extra,
        }
        print(f'  {len(data) / 1024:6.1f}KB {len(cps):4d} chars {page}'
              + (f'  (缺 {missing})' if missing else ''))

    manifest = {
        'family': 'FZShuSong',
        'generator': 'scripts/gen-body-fonts.py',
        'source': {
            'file': 'scripts/data/FZSSJW.ttf',
            'family': family,
            'version': version,
            'sha256': src_hash,
        },
        'options': {
            'flavor': 'woff2',
            'hinting': True,
            'droppedTables': DROP_TABLES,
        },
        'pages': entries,
    }
    (out_dir / 'manifest.json').write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    keep = {'manifest.json', 'README.md'} | kept_files
    removed = 0
    for f in out_dir.glob('*.woff2'):
        if f.name not in keep:
            f.unlink()
            removed += 1
    sizes = sorted(e['bytes'] for e in entries.values())
    total = sum(sizes)
    print(f'manifest: {len(entries)} pages, {total / 1024:.1f}KB total, '
          f'min={sizes[0] / 1024:.1f}KB median={sizes[len(sizes) // 2] / 1024:.1f}KB '
          f'max={sizes[-1] / 1024:.1f}KB; removed {removed} stale files -> {args.out}/manifest.json')


if __name__ == '__main__':
    main()
