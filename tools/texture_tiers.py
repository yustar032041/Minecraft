"""Memory-tier subpacks for a staged resource pack (run by build_editions.py).

Bedrock picks the subpack with the highest ``memory_tier`` the device has
memory for (1 tier = 0.25 GB) and lets the player move the slider down from
the resource pack's gear icon.  The root of the pack keeps the original
textures, so the top tier shows them unchanged.  Lower tiers override only
textures larger than their cap with copies reduced by a power of two:

* colour: alpha-weighted box filter (no dark fringes on cut-outs)
* MER / height: box filter
* normal: averaged vectors, re-normalised

All layers of a texture set share a size, so they shrink by the same factor.
Reduced files are cached by content hash in build/.texture_cache.
"""
import hashlib
import io
import json
import pathlib
import shutil

import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[1]
CACHE = ROOT / 'build/.texture_cache'

# (folder, slider label, memory_tier, largest side or None for originals)
TIERS = [
    ('light', '軽量 256px（Switch・メモリ3GB未満）', 0, 256),
    ('standard', '標準 512px（スマホ・PS4・Xbox One など）', 12, 512),
    ('high', '高画質 原寸（PC など・メモリ8GB以上）', 32, None),
]
SKIP_DIRS = {'ui'}   # nine-slice UI images have pixel-based slice metadata


def roles(rp):
    """Map texture-set layer PNGs to 'mer' / 'normal' / 'height'."""
    out = {}
    for path in rp.rglob('*.texture_set.json'):
        ts = json.loads(path.read_text(encoding='utf-8-sig'))['minecraft:texture_set']
        for key, role in (('metalness_emissive_roughness', 'mer'), ('metalness_emissive_roughness_subsurface', 'mer'),
                          ('normal', 'normal'), ('heightmap', 'height')):
            if isinstance(ts.get(key), str):
                out[(path.parent / f'{ts[key]}.png').resolve()] = role
    return out


def factor_for(w, h, cap):
    f = 1
    while max(w, h) // f > cap and w % (f * 2) == 0 and h % (f * 2) == 0:
        f *= 2
    return f


def box(a, f):
    h, w = a.shape[:2]
    return a.reshape(h // f, f, w // f, f, -1).mean(axis=(1, 3))


def reduce_image(im, f, role):
    has_alpha = im.mode in ('RGBA', 'LA', 'PA') or (im.mode == 'P' and 'transparency' in im.info)
    if role == 'normal':
        a = np.asarray(im.convert('RGB'), dtype=np.float64) / 127.5 - 1.0
        v = box(a, f)
        v /= np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6)
        return Image.fromarray(np.clip(np.rint((v + 1.0) * 127.5), 0, 255).astype(np.uint8), 'RGB')
    if role in ('mer', 'height') or not has_alpha:
        mode = 'RGBA' if has_alpha else ('L' if im.mode == 'L' else 'RGB')
        a = np.asarray(im.convert(mode), dtype=np.float64)
        if a.ndim == 2:
            a = a[..., None]
        out = np.clip(np.rint(box(a, f)), 0, 255).astype(np.uint8)
        return Image.fromarray(out[..., 0] if mode == 'L' else out, mode)
    a = np.asarray(im.convert('RGBA'), dtype=np.float64)
    alpha = a[..., 3:4]
    s_alpha = box(alpha, f)
    rgb = box(a[..., :3] * alpha, f) / np.maximum(s_alpha, 1e-6)
    out = np.concatenate([rgb, s_alpha], axis=-1)
    return Image.fromarray(np.clip(np.rint(out), 0, 255).astype(np.uint8), 'RGBA')


def reduced_bytes(src, f, role):
    data = src.read_bytes()
    key = hashlib.sha1(data + f'|{f}|{role}|v1'.encode()).hexdigest()
    cached = CACHE / key[:2] / f'{key}.png'
    if cached.exists():
        return cached.read_bytes()
    with Image.open(io.BytesIO(data)) as im:
        im.load()
        out = reduce_image(im, f, role)
    buf = io.BytesIO()
    out.save(buf, 'PNG', optimize=False, compress_level=9)
    cached.parent.mkdir(parents=True, exist_ok=True)
    cached.write_bytes(buf.getvalue())
    return buf.getvalue()


def png_size(path):
    with path.open('rb') as fh:
        head = fh.read(24)
    return int.from_bytes(head[16:20], 'big'), int.from_bytes(head[20:24], 'big')


def memory(rp, cap=None, overrides=None):
    """Decoded RGBA MiB of pack textures: (colour only, colour+PBR layers)."""
    role_of = roles(rp)
    colour = pbr = 0
    for path in (rp / 'textures').rglob('*.png'):
        w, h = png_size(path)
        if cap and path.relative_to(rp / 'textures').parts[0] not in SKIP_DIRS:
            f = factor_for(w, h, cap)
            w, h = w // f, h // f
        size = w * h * 4
        if path.resolve() in role_of:
            pbr += size
        else:
            colour += size
    return colour / 2**20, (colour + pbr) / 2**20


def add_subpacks(rp, tiers=TIERS):
    """Write rp/subpacks/<tier>/... and register them in rp/manifest.json."""
    rp = pathlib.Path(rp)
    role_of = roles(rp)
    textures = sorted(p for p in (rp / 'textures').rglob('*.png')
                      if p.relative_to(rp / 'textures').parts[0] not in SKIP_DIRS)
    report = {}
    for folder, name, tier, cap in tiers:
        base = rp / 'subpacks' / folder
        base.mkdir(parents=True, exist_ok=True)
        written = 0
        if cap is None:
            # A subpack needs at least one file; the root already holds the originals.
            (base / 'pack_icon.png').write_bytes((rp / 'pack_icon.png').read_bytes())
        else:
            for src in textures:
                w, h = png_size(src)
                f = factor_for(w, h, cap)
                if f == 1:
                    continue
                dest = base / src.relative_to(rp)
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(reduced_bytes(src, f, role_of.get(src.resolve(), 'colour')))
                written += 1
        colour, total = memory(rp, cap)
        report[folder] = {'files': written, 'memory_tier': tier, 'colour_mib': round(colour), 'with_pbr_mib': round(total)}
    manifest_path = rp / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8-sig'))
    manifest['subpacks'] = [{'folder_name': folder, 'name': name, 'memory_tier': tier} for folder, name, tier, _ in tiers]
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return report


def flatten_to_standard(rp):
    """Make the 512px standard tier the only shipped texture set in the built pack."""
    rp = pathlib.Path(rp)
    subpacks = rp / 'subpacks'
    if subpacks.exists():
        raise ValueError(f'cannot flatten a pack that already has subpacks: {subpacks}')
    report = add_subpacks(rp, tiers=[TIERS[1]])['standard']
    standard = subpacks / 'standard'
    for source in sorted(standard.rglob('*')):
        if not source.is_file():
            continue
        destination = rp / source.relative_to(standard)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)
    shutil.rmtree(subpacks)
    manifest_path = rp / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8-sig'))
    manifest.pop('subpacks', None)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return report


if __name__ == '__main__':
    import sys
    target = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'addons/hakkai/ResourcePack')
    for folder, _, tier, cap in TIERS:
        print(folder, tier, [round(x) for x in memory(target, cap)], 'MiB (colour, colour+PBR)')
