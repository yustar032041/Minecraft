import hashlib
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
RP = ROOT / 'Hakkai_v7.1.0/ResourcePack'
NAMES = ('stone', 'corridor', 'abyss')


def test_warning_art_and_particles_are_distinct_and_reproducible():
    subprocess.run([sys.executable, str(ROOT / 'tools/build_depths_attack_particles.py'), '--check'], cwd=ROOT, check=True)
    originals, textures = set(), set()
    for name in NAMES:
        original = ROOT / 'art_sources/depths_attacks' / f'{name}_warning.png'
        image = RP / 'textures/particle' / f'hakkai_depths_{name}_warning.png'
        originals.add(hashlib.sha256(original.read_bytes()).hexdigest())
        with Image.open(image) as pic:
            assert pic.size == (1024, 1024)
            assert pic.mode == 'RGBA'
            assert pic.getchannel('A').getextrema() == (0, 255)
            textures.add(hashlib.sha256(pic.tobytes()).hexdigest())
        definition = json.loads((RP / 'particles' / f'depths_{name}_warning.json').read_text())['particle_effect']
        assert definition['description']['identifier'] == f'hakkai:depths_{name}_warning'
        assert definition['description']['basic_render_parameters']['texture'] == f'textures/particle/hakkai_depths_{name}_warning'
        assert definition['components']['minecraft:emitter_rate_instant']['num_particles'] == 1
        assert definition['components']['minecraft:particle_lifetime_expression']['max_lifetime'] <= 1
    assert len(originals) == len(textures) == 3
