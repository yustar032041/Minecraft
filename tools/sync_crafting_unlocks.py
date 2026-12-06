#!/usr/bin/env python3
"""Make every crafting recipe of every add-on visible in the recipe book from the start.

Policy (all add-ons in addons/*, existing and future): crafting recipes use
``"unlock": [{"context": "AlwaysUnlocked"}]``. Recipes that were unlocked only
by picking up an item, or had no unlock at all, are rewritten to that rule.
Ingredients and results are never changed.

Recipe generators may recreate files; run --apply after generating recipes and
--check before packaging.
"""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ADDONS = ROOT / 'addons'
# Kept for older callers: the 八界風記 recipes folder.
RECIPES = ADDONS / 'hakkai/BehaviorPack/recipes'
TYPES = ('minecraft:recipe_shaped', 'minecraft:recipe_shapeless')
UNLOCK = [{'context': 'AlwaysUnlocked'}]


def recipe_dirs():
    return sorted(p for p in ADDONS.glob('*/BehaviorPack/recipes') if p.is_dir() and not p.parts[-3].startswith('_'))


def crafting_recipes():
    """Yield (path, text, data, key) for every crafting recipe of every add-on."""
    for folder in recipe_dirs():
        for path in sorted(folder.rglob('*.json')):
            text = path.read_text(encoding='utf8')
            data = json.loads(text)
            keys = [key for key in TYPES if key in data]
            if not keys:
                continue
            if len(keys) != 1:
                raise ValueError(f'{path.name}: more than one crafting definition')
            yield path, text, data, keys[0]


def always_unlocked(recipe):
    return recipe.get('unlock') == UNLOCK


def run(apply=False):
    count = 0
    missing = []
    for path, text, data, key in crafting_recipes():
        count += 1
        recipe = data[key]
        if always_unlocked(recipe):
            continue
        missing.append(str(path.relative_to(ROOT)))
        if apply:
            recipe['unlock'] = UNLOCK
            # Keep the unlock near the top of the recipe body (after description/tags).
            order = ['description', 'tags', 'unlock']
            data[key] = {k: recipe[k] for k in order if k in recipe} | {k: v for k, v in recipe.items() if k not in order}
            nl = '\r\n' if '\r\n' in text else '\n'
            out = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
            path.write_text(out.replace('\n', nl), encoding='utf8', newline='')
    print(f'{count} crafting recipes in {len(recipe_dirs())} add-ons; {len(missing)} not visible from the start'
          + (' (fixed)' if apply and missing else ''))
    return not missing or apply


def main():
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--apply', action='store_true')
    group.add_argument('--check', action='store_true')
    args = parser.parse_args()
    if not run(args.apply):
        raise SystemExit('Run tools/sync_crafting_unlocks.py --apply after regenerating recipes')


if __name__ == '__main__':
    main()
