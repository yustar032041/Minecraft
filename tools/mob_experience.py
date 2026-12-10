"""Experience balance for combat/wildlife entities (not vehicles/visuals or the temporary merchant).

Bedrock emits ordinary shared XP orbs using its last-hit query, independently of
our scripted per-participant item rewards. This is a tuning baseline, not an
assurance of Bedrock/Android event ordering or balance.
"""
import re

# These are deliberately not ordinary XP sources: machines, ephemeral event
# participants, and exclusive repeatable dungeon enemies must not become farms.
NO_XP = frozenset({
    'kinetic_visual', 'vessel_block', 'shore_ferry', 'water_skiff', 'time_train', 'war_mech',
    'war_sentry', 'kingdom_merchant', 'depths_entrance_warden',
    'depths_corridor_stalker', 'depths_abyss_guardian',
    'plague_revenant', 'ash_stalker', 'blight_captain',
}) | frozenset(f'king_guardian_{i}' for i in range(8)) | frozenset(f'warden_sword_{i}' for i in range(8))


def xp_for(name):
    if re.fullmatch(r'foe_[0-7]_(?:[0-9]|1[01])', name):
        return 5
    if match := re.fullmatch(r'wild_[0-7]_([0-2])', name):
        return 5 if match[1] == '2' else 2
    if re.fullmatch(r'ender_[0-7]', name):
        return 5
    if re.fullmatch(r'guardian_[0-7]', name):
        return 12
    if re.fullmatch(r'keeper_[0-9]', name):
        return 40  # v9.0.0 大建造物の主（何度も戻ってくる）
    if re.fullmatch(r'titan_lord_(?:[0-9]|1[0-9]|2[0-3])', name):
        return 60  # v10.0.0 超大建造物の主（何度も戻ってくる）
    if re.fullmatch(r'titan_guard_(?:[0-9]|1[0-9]|2[0-3])', name):
        return 8  # v10.0.0 超大建造物の配下
    return {'fushi': 2, 'fushi_chief': 15, 'eclipse_colossus': 50,
            'time_warden': 100, 'village_archer': 2, 'village_mage': 2,
            'village_watch': 2, 'war_duelist': 6}.get(name)


# Ranked entities keep one component (no per-group overrides): the base
# amount is the soldier rank; captains and generals read the rank property.
RANKED_XP = {'war_duelist': ('hakkai:rank', (6, 18, 60))}


def experience_reward(name):
    amount = xp_for(name)
    if amount is None:
        raise ValueError(f'No experience policy for {name}')
    if name in RANKED_XP:
        prop, (low, mid, high) = RANKED_XP[name]
        return {'on_death': f"query.last_hit_by_player ? (query.property('{prop}') >= 2 ? {high} : (query.property('{prop}') >= 1 ? {mid} : {low})) : 0"}
    return {'on_death': f'query.last_hit_by_player ? {amount} : 0'}
