"""Static regeneration and map checks; not a Bedrock visual approval."""
import hashlib
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from build_guardian_armor_icons import ICONS, NAMES, make_icon


def test_all_guardian_icons_use_their_own_regenerable_art():
    assert len(NAMES) == len(set(NAMES)) == 24
    seen = set()
    for name in NAMES:
        path = ICONS / f'hakkai_{name}.png'
        with Image.open(path) as image:
            icon = image.convert('RGBA')
        assert icon.size == (128, 128)
        assert icon.tobytes() == make_icon(name).tobytes(), name
        assert icon.getpixel((0, 0))[3] == 0
        alpha = icon.getchannel('A')
        assert alpha.getbbox() and alpha.getextrema() == (0, 255)
        digest = hashlib.sha256(icon.tobytes()).digest()
        assert digest not in seen, name
        seen.add(digest)
        for suffix in ('_normal.png', '_mer.png'):
            with Image.open(ICONS / f'hakkai_{name}{suffix}') as image:
                assert image.size == icon.size
                assert image.convert('RGBA').getchannel('A').tobytes() == alpha.tobytes()
