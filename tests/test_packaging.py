"""Archive layout/round-trip test, not an in-game import test."""
import hashlib
import io
import json
from pathlib import Path
import sys
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'tools'))
from build_mcaddon import build, read_manifests, verify_manifests

pack_root = root / 'addons/hakkai'
release = json.loads((pack_root / 'editions.json').read_text(encoding='utf-8'))['release']
expected_version = [int(x) for x in release.split('.')]

with tempfile.TemporaryDirectory() as tmp:
    first, second = Path(tmp) / 'first.mcaddon', Path(tmp) / 'second.mcaddon'
    count = build(first)
    assert build(second) == count
    # Same sources give a byte-identical archive.
    assert hashlib.sha256(first.read_bytes()).digest() == hashlib.sha256(second.read_bytes()).digest()
    with zipfile.ZipFile(first) as bundle:
        assert bundle.testzip() is None
        assert set(bundle.namelist()) == {'BehaviorPack.mcpack', 'ResourcePack.mcpack'}
        manifests = {}
        total = 0
        for pack in ('BehaviorPack', 'ResourcePack'):
            with zipfile.ZipFile(io.BytesIO(bundle.read(f'{pack}.mcpack'))) as z:
                names = z.namelist(); total += len(names)
                assert len(names) == len(set(names))
                assert all(not name.startswith('/') and '..' not in Path(name).parts for name in names)
                assert z.testzip() is None
                manifests[pack] = json.loads(z.read('manifest.json'))
                expected = {p.relative_to(pack_root / pack).as_posix() for p in (pack_root / pack).rglob('*') if p.is_file()}
                assert set(names) == expected
                for name in names:
                    assert hashlib.sha256(z.read(name)).digest() == hashlib.sha256((pack_root / pack / name).read_bytes()).digest(), name
                assert ('scripts/main.js' if pack == 'BehaviorPack' else 'textures/item_texture.json') in names
        assert total == count
        bp, rp = manifests['BehaviorPack'], manifests['ResourcePack']
        assert bp['header']['version'] == rp['header']['version'] == expected_version
        assert any(d.get('uuid') == rp['header']['uuid'] and d.get('version') == rp['header']['version'] for d in bp['dependencies'])
    for bad in (Path(tmp) / 'wrong.zip', pack_root / 'BehaviorPack/inside.mcaddon'):
        try:
            build(bad)
            raise AssertionError(f'should reject {bad}')
        except ValueError:
            pass
    # Mismatched BP/RP versions are rejected before anything is written.
    manifests = read_manifests(pack_root)
    assert verify_manifests(manifests) == expected_version
    broken = json.loads(json.dumps(manifests)); broken[1]['header']['version'] = [0, 0, 1]
    try:
        verify_manifests(broken)
        raise AssertionError('version mismatch must fail')
    except ValueError:
        pass
print('Deterministic archive and manifest checks OK (no Bedrock import test)')
