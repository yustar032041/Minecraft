"""Every wearable icon comes from its own art; no claim of in-game quality."""
import hashlib
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from build_guardian_armor_icons import ICONS, make_icon
from build_unique_armor_art import PARTS


def test_every_wearable_has_an_independent_reproducible_icon():
    assert len(PARTS) == 106
    hashes = set()
    for name in PARTS:
        with Image.open(ICONS / f'hakkai_{name}.png') as source:
            image = source.convert('RGBA')
        assert image.size == (128, 128) and image.getpixel((0, 0))[3] == 0
        assert image.tobytes() == make_icon(name).tobytes(), name
        alpha = image.getchannel('A')
        assert alpha.getbbox() and alpha.getextrema() == (0, 255), name
        digest = hashlib.sha256(image.tobytes()).digest()
        assert digest not in hashes, name
        hashes.add(digest)
        for suffix in ('_normal.png', '_mer.png'):
            with Image.open(ICONS / f'hakkai_{name}{suffix}') as material:
                assert material.size == image.size
                assert material.convert('RGBA').getchannel('A').tobytes() == alpha.tobytes()
