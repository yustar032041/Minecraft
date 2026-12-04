"""構造物生成ツールと生成済み遺跡が実在するバニラブロックIDだけを使うことを確認する。"""
import glob, re
from pathlib import Path
import pytest

ROOT = Path(__file__).resolve().parents[1]
VANILLA = set((ROOT / 'tests/schemas/bedrock/vanilla_block_ids_1.26.60.txt').read_text().split())
INVALID = ('snow_block', 'rooted_dirt', 'terracotta', 'dirt_path', 'chain', 'dead_bush', 'flowering_azalea_leaves', 'bricks')


def test_generators_use_vanilla_ids():
    for tool in ('build_overworld_ruins.py', 'build_culture_sites.py'):
        src = (ROOT / 'tools' / tool).read_text(encoding='utf-8')
        names = set(re.findall(r"['\"](minecraft:[a-z0-9_]+)['\"]", src))
        names -= {'minecraft:structure_template_feature', 'minecraft:feature_rules', 'minecraft:cardinal_direction'}
        assert names - VANILLA == set(), tool


def test_scripts_do_not_use_known_invalid_ids():
    pat = re.compile(r"minecraft:(%s)['\"`]" % '|'.join(INVALID))
    for f in glob.glob(str(ROOT / 'addons/hakkai/BehaviorPack/scripts/*.js')):
        assert not pat.search(Path(f).read_text(encoding='utf-8')), f


def test_ruin_and_site_palettes_are_vanilla():
    nbtlib = pytest.importorskip('nbtlib')
    files = glob.glob(str(ROOT / 'addons/hakkai/BehaviorPack/structures/hakkai/survey_*.mcstructure'))
    files += glob.glob(str(ROOT / 'addons/hakkai/BehaviorPack/structures/hakkai/site_*.mcstructure'))
    assert files
    for f in files:
        pal = nbtlib.load(f, byteorder='little')['structure']['palette']['default']['block_palette']
        bad = {str(b['name']) for b in pal if str(b['name']).startswith('minecraft:')} - VANILLA
        assert not bad, (f, bad)
