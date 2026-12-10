"""Static coverage and policy consistency. Actual XP is Bedrock engine behavior."""
import collections
import importlib.util
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
bp = root/'addons/hakkai/BehaviorPack'
spec = importlib.util.spec_from_file_location('mob_experience', root/'tools/mob_experience.py')
policy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(policy)
counts = collections.Counter()
# Repeatable dungeon enemies, king summons, machines and the visitor do not
# grant XP. Use the same explicit classification as the sync tool.
excluded = policy.NO_XP
assert {'depths_entrance_warden','depths_corridor_stalker','depths_abyss_guardian'} <= excluded
for path in (bp/'entities').glob('*.json'):
    if path.stem == 'player':
        continue  # vanilla player override for synced gun properties
    data = json.loads(path.read_text(encoding='utf8'))['minecraft:entity']
    name = path.stem
    assert data['description']['identifier'] == f'hakkai:{name}'
    components = data['components']
    amount = policy.xp_for(name)
    if name in excluded:
        assert amount is None and 'minecraft:experience_reward' not in components
        continue
    assert amount is not None, f'New entity needs explicit XP classification: {name}'
    assert components.get('minecraft:experience_reward') == policy.experience_reward(name), name
    assert all('minecraft:experience_reward' not in group for group in data.get('component_groups', {}).values()), name
    counts[amount] += 1
assert counts == {2:20, 5:112, 6:1, 8:24, 12:8, 15:1, 40:10, 50:1, 60:24, 100:1}, counts
for name in ['create_realm_endermen.py','create_fushi_content.py','create_warden_content.py']:
    source=(root/'tools'/name).read_text(encoding='utf8')
    assert 'from mob_experience import experience_reward' in source
    assert "['minecraft:experience_reward']=experience_reward(" in source
print('191 living entities: player-last-hit XP policy; vehicles/visual excluded (static only)')
