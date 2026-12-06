#!/usr/bin/env python3
"""Generate the six animated firearm rigs, material atlases and client logic.

Each gun has a receiver/body, a moving slide/pump/bolt carrier, a detachable
magazine (or shell), a charging handle/bolt/top cover/breech, an ejected case,
a muzzle flash, optional modification parts and a gloved support hand that is
only drawn in first person.  The parts are driven by the synced player
property ``hakkai:gun_anim`` (set by war_firearms.js) through one shared
animation controller; ``hakkai:gun_mods`` shows the installed modifications.

Outputs (all generated, use --check in tests):
  textures/items/hakkai_<gun>_held.png      1024px material atlas (128 UV)
  models/entity/war_held.geo.json           six geometries
  attachables/<gun>.json                    attachable with controller
  animations/war_gun_parts.animation.json   part animations per gun
  animation_controllers/war_gun_parts.animation_controllers.json
  render_controllers/war_gun.render_controllers.json

Molang sign conventions and on-screen placement must still be confirmed in
Bedrock; the offline preview (tools/preview_war_guns.py) is only a diagnostic.
"""
import argparse, io, json, math, random
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
RP = ROOT / 'addons/hakkai/ResourcePack'
NAMES = ['war_pistol', 'war_shotgun', 'war_rifle', 'war_machine_gun', 'war_cannon', 'war_sniper']
# Reload ticks mirror WAR_GUNS in war_firearms.js (checked by tests).
RELOAD = {'war_pistol': 30, 'war_shotgun': 40, 'war_rifle': 40, 'war_machine_gun': 55, 'war_cannon': 60, 'war_sniper': 50}
DELAY = {'war_pistol': 12, 'war_shotgun': 24, 'war_rifle': 6, 'war_machine_gun': 4, 'war_cannon': 38, 'war_sniper': 40}
# Property values shared with war_firearms.js (GUN_ANIM).
STATES = {'idle': 0, 'fire_a': 1, 'fire_b': 2, 'reload_out': 3, 'reload_in': 4, 'reload_rack': 5, 'empty': 6}
MOD_BITS = {'optic': 1, 'brake': 2, 'mag_ext': 4, 'cycle': 8, 'tape': 16, 'rank': 32}
# Guarded: an owner without the property (a mob, an armor stand, an item
# frame, an edition without player.json) must not raise a Molang error, which
# can stop the attachable's pose animation and leave the gun at head height.
PROP = "(q.has_property('hakkai:gun_anim') ? q.property('hakkai:gun_anim') : 0)"
MODS = "(q.has_property('hakkai:gun_mods') ? q.property('hakkai:gun_mods') : 0)"

# ---------------------------------------------------------------- materials
MAT = {name: i for i, name in enumerate([
    'gunmetal', 'steel', 'polymer', 'wood', 'brass', 'chrome', 'accent', 'magsteel',
    'glove', 'knuckle', 'flash', 'sleeve', 'lens', 'shell', 'rubber', 'gold',
    'tape', 'vent', 'rail', 'accent2', 'serration', 'hole', 'glow', 'smoke'])}
PALETTES = {
    'war_pistol':      {'accent': (38, 112, 110), 'accent2': (64, 79, 86), 'wood': (109, 75, 50), 'polymer': (30, 33, 36)},
    'war_shotgun':     {'accent': (88, 96, 62), 'accent2': (120, 70, 40), 'wood': (128, 78, 42), 'polymer': (38, 36, 34)},
    'war_rifle':       {'accent': (176, 150, 104), 'accent2': (120, 104, 72), 'wood': (100, 72, 46), 'polymer': (44, 44, 40)},
    'war_machine_gun': {'accent': (86, 96, 58), 'accent2': (64, 72, 46), 'wood': (96, 70, 44), 'polymer': (34, 36, 32)},
    'war_cannon':      {'accent': (92, 104, 66), 'accent2': (168, 104, 58), 'wood': (100, 72, 46), 'polymer': (36, 38, 34)},
    'war_sniper':      {'accent': (56, 86, 64), 'accent2': (90, 76, 52), 'wood': (118, 80, 48), 'polymer': (34, 38, 36)},
}
BASE = {'gunmetal': (46, 50, 54), 'steel': (78, 84, 88), 'brass': (198, 158, 72), 'chrome': (178, 184, 186),
        'magsteel': (58, 60, 62), 'glove': (52, 58, 44), 'knuckle': (36, 32, 28), 'sleeve': (40, 48, 66),
        'lens': (60, 120, 170), 'shell': (168, 36, 32), 'rubber': (24, 24, 24), 'gold': (222, 182, 70),
        'tape': (82, 64, 46), 'vent': (30, 32, 34), 'rail': (36, 38, 40), 'serration': (58, 62, 66),
        'hole': (10, 10, 12), 'glow': (120, 230, 255), 'flash': (255, 230, 140), 'smoke': (90, 90, 90)}
SW = 16          # swatch size in UV units
PX = 8           # pixels per UV unit (1024 / 128)


def clamp(v):
    return max(0, min(255, int(v)))


def atlas(name, index):
    """1024px atlas (128x128 UV, 8 px per UV unit) of 16-unit material swatches.

    v7.2.3: drawn as pixel art in half-unit cells (4 px) so the guns match the
    blocky look of the game, without the smooth gradients and per-face bevels
    that were stretched across every cube face. Cube faces now sample a part of
    the swatch as large as the face itself (cube()), so the density is even.
    """
    pal = dict(BASE); pal.update(PALETTES[name])
    im = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    rng = random.Random(9187 + index * 131)
    size = SW * PX; C = PX // 2; n = size // C
    def cell(x0, y0, cx, cy, col, a=255):
        d.rectangle((x0 + cx * C, y0 + cy * C, x0 + cx * C + C - 1, y0 + cy * C + C - 1), fill=(*col, a))
    def shade(base, k):
        return tuple(clamp(c * k) for c in base)
    for mat, slot in MAT.items():
        x0, y0 = (slot % 8) * size, (slot // 8) * size
        if mat == 'flash':
            # Blocky star-shaped flame: white core, yellow and orange rays.
            for cy in range(n):
                for cx in range(n):
                    dx, dy = cx - n / 2 + .5, cy - n / 2 + .5; r = math.hypot(dx, dy); a = math.atan2(dy, dx)
                    ray = 1 + .55 * math.cos(a * 8)
                    if r < 3.2 * ray: cell(x0, y0, cx, cy, (255, 248, 210))
                    elif r < 5.5 * ray: cell(x0, y0, cx, cy, (255, 196, 70))
                    elif r < 7.6 * ray: cell(x0, y0, cx, cy, (255, 120, 30))
            continue
        if mat == 'smoke':
            for cy in range(n):
                for cx in range(n):
                    r = math.hypot(cx - n / 2 + .5, cy - n / 2 + .5) + rng.uniform(-2, 2)
                    if r < n * .42:
                        g = rng.randrange(84, 132); cell(x0, y0, cx, cy, (g, g, g), 160)
            continue
        base = pal[mat]
        polished = mat in ('brass', 'gold', 'chrome', 'lens', 'glow')
        for cy in range(n):
            for cx in range(n):
                k = 1 + rng.choice((-.06, -.03, 0, 0, 0, .03, .06))
                if mat == 'wood':
                    grain = math.sin(cy * .9 + 2.2 * math.sin(cx * .23 + index)) 
                    k += .14 * (grain > .55) - .1 * (grain < -.7)
                elif mat in ('gunmetal', 'steel', 'magsteel', 'serration', 'accent', 'accent2'):
                    k += .06 * (cy % 6 == 0) - .04 * (cy % 6 == 3)       # machined lines
                elif mat in ('polymer', 'rubber', 'knuckle', 'glove'):
                    k -= .12 * (cx % 2 == 0 and cy % 2 == 0)            # grip stipple
                elif mat == 'tape':
                    k += .14 * ((cx + cy) % 6 < 2)
                elif mat == 'sleeve':
                    k -= .08 * (cy % 3 == 0)
                elif mat in ('vent', 'rail'):
                    k -= .45 * (cx % 4 in (1, 2) and 2 <= cy < n - 2)
                if polished:
                    k = (.82 + .42 * max(0, 1 - abs(cy - n * .3) / (n * .5))) * (1 + rng.choice((-.02, 0, .02)))
                cell(x0, y0, cx, cy, shade(base, k))
        if mat == 'lens':
            for cy in range(3, 7):
                for cx in range(4, 9 + (cy % 2)):
                    cell(x0, y0, cx, cy, (220, 240, 255))
        if mat == 'shell':
            for cy in range(n - 7, n):
                for cx in range(n): cell(x0, y0, cx, cy, shade(BASE['brass'], 1 - .05 * (cx % 2)))
        if mat == 'hole':
            continue
        # Per-gun mark so the six atlases are distinct.
        cell(x0, y0, 5 + index, n - 3, shade(base, 1.12))
    out = io.BytesIO(); im.save(out, format='PNG', optimize=True); return out.getvalue()


def face_uv(u, v, w, h, salt):
    """Part of a swatch as large as the face (at most the whole swatch)."""
    w = max(.5, min(SW, round(w, 3))); h = max(.5, min(SW, round(h, 3)))
    ou = (salt * 5) % max(1, int(SW - w) + 1); ov = (salt * 3) % max(1, int(SW - h) + 1)
    return {'uv': [u + ou, v + ov], 'uv_size': [w, h]}


def cube(origin, size, mat, rotation=None, pivot=None, inflate=None):
    u, v = (MAT[mat] % 8) * SW, (MAT[mat] // 8) * SW
    sx, sy, sz = size
    if mat in ('flash', 'smoke'):
        uv = {face: {'uv': [u, v], 'uv_size': [SW, SW]} for face in ('north', 'south', 'east', 'west', 'up', 'down')}
    else:
        salt = int(abs(origin[0]) * 7 + abs(origin[1]) * 3 + abs(origin[2]) * 5)
        dims = {'north': (sx, sy), 'south': (sx, sy), 'east': (sz, sy), 'west': (sz, sy), 'up': (sx, sz), 'down': (sx, sz)}
        uv = {face: face_uv(u, v, w, h, salt + k) for k, (face, (w, h)) in enumerate(dims.items())}
    c = {'origin': [round(x, 3) for x in origin], 'size': [round(x, 3) for x in size], 'uv': uv}
    if rotation:
        c['rotation'] = rotation; c['pivot'] = pivot
    if inflate:
        c['inflate'] = inflate
    return c


def flash_planes(x, y, z=0, length=5, width=3.6):
    return [cube([x, y - width / 2, z], [length, width, 0], 'flash'),
            cube([x, y, z - width / 2], [length, 0, width], 'flash'),
            cube([x, y - width / 2 * .9, z - width / 2 * .9], [0, width * .9, width * .9], 'flash')]


def glove(px, py, pz=0):
    """Gloved left hand gripping from below, forearm and sleeve toward the camera side."""
    return [
        cube([px - 1.3, py - 1.1, pz - 1.5], [2.6, 2.0, 3.0], 'glove'),                       # palm
        cube([px - 1.25, py + .7, pz + 1.0], [2.5, 1.1, .7], 'knuckle'),                      # fingers over the far side
        cube([px - 1.0, py + .6, pz - 1.75], [1.4, .9, .6], 'knuckle'),                       # thumb
        cube([px - 1.15, py - 6.8, pz - 1.3], [2.3, 6.0, 2.6], 'glove', [0, 0, -22], [px, py - 1, pz]),   # wrist/forearm
        cube([px - 1.45, py - 14.8, pz - 1.6], [2.9, 8.4, 3.2], 'sleeve', [0, 0, -22], [px, py - 1, pz]),  # sleeve
    ]


# ------------------------------------------------------------------ designs
def design(name):
    """Return (bones dict, key points).  x = muzzle, y = up, z = width."""
    b = {k: [] for k in ('frame', 'slide', 'magazine', 'mag_ext', 'mechanism', 'casing', 'muzzle_flash', 'backblast',
                         'optic', 'brake', 'cycle', 'tape', 'rank', 'left_hand', 'spare')}
    pts = {}
    if name == 'war_pistol':
        b['frame'] += [cube([5, 29, -1.1], [12, 2, 2.2], 'polymer'), cube([5.6, 24.8, -1.2], [3, 4.4, 2.4], 'polymer'),
                      cube([8.6, 27.4, -.5], [3.4, .4, 1.0], 'polymer'), cube([11.8, 27.4, -.5], [.4, 1.7, 1.0], 'polymer'),
                      cube([9.7, 27.8, -.22], [.4, 1.25, .44], 'chrome'), cube([17.6, 31.5, -.5], [.6, .9, 1.0], 'steel'),
                      cube([13, 29.6, -1.15], [3.6, .5, 2.3], 'rail'), cube([5.2, 28.6, -1.25], [2.4, .5, 2.5], 'polymer')]
        b['slide'] += [cube([4.6, 31, -1.2], [13.4, 2.1, 2.4], 'gunmetal'), cube([5.0, 31.3, -1.26], [2.2, 1.5, 2.52], 'serration'),
                       cube([11.2, 32.0, .95], [2.6, .8, .3], 'hole'), cube([16.8, 33.1, -.25], [.6, .5, .5], 'steel'),
                       cube([4.9, 33.1, -.65], [.8, .5, 1.3], 'steel')]
        b['mechanism'] += [cube([4.1, 31.4, -.3], [.6, 1.1, .6], 'chrome')]  # hammer
        b['magazine'] += [cube([5.9, 24.9, -.9], [2.4, 3.9, 1.8], 'magsteel'), cube([5.5, 24.3, -1.25], [3.2, .55, 2.5], 'steel'),
                          cube([6.2, 28.8, -.4], [1.8, .4, .8], 'brass')]
        b['mag_ext'] += [cube([5.5, 23.0, -1.25], [3.2, 1.3, 2.5], 'accent')]
        b['casing'] += [cube([11.6, 32.2, .7], [.9, .5, .5], 'brass')]
        b['muzzle_flash'] += flash_planes(18.2, 31.95, length=4, width=3)
        b['optic'] += [cube([9.2, 33.1, -.6], [3, .4, 1.2], 'rail'), cube([9.5, 33.5, -.75], [2.2, 1.6, 1.5], 'gunmetal'),
                       cube([11.65, 33.7, -.55], [.1, 1.15, 1.1], 'lens')]
        b['brake'] += [cube([18.2, 30.95, -1.25], [2.2, 2.2, 2.5], 'accent'), cube([18.6, 32.6, -.9], [.4, .6, 1.8], 'hole'),
                       cube([19.4, 32.6, -.9], [.4, .6, 1.8], 'hole')]
        b['cycle'] += [cube([9.68, 27.78, -.24], [.44, 1.29, .48], 'gold'), cube([17.55, 31.45, -.55], [.7, 1.0, 1.1], 'gold')]
        b['tape'] += [cube([5.5, 25.4, -1.32], [3.2, 2.8, 2.64], 'tape')]
        b['rank'] += [cube([7.4, 31.7, -1.27], [8.4, .25, .05], 'glow'), cube([7.4, 31.7, 1.22], [8.4, .25, .05], 'glow')]
        pts = {'hand': (8.6, 25.6), 'mag': (7.1, 24.4), 'rack': (6.0, 32.0), 'port': (12.0, 32.3)}
    elif name == 'war_rifle':
        b['frame'] += [cube([-7, 26.6, -1.1], [7, 4, 2.2], 'polymer'), cube([-7.6, 26.4, -1.2], [.6, 4.4, 2.4], 'rubber'),
                      cube([-1, 29.4, -.75], [6, 1.6, 1.5], 'polymer'), cube([5, 28.6, -1.1], [8, 1.8, 2.2], 'gunmetal'),
                      cube([4.6, 30.4, -1.2], [10, 2.2, 2.4], 'steel'), cube([5, 32.6, -.6], [9.6, .45, 1.2], 'rail'),
                      cube([5.4, 25.1, -.9], [2.4, 3.6, 1.8], 'polymer'), cube([7.8, 27.7, -.45], [3, .35, .9], 'gunmetal'),
                      cube([8.6, 28.0, -.2], [.35, .8, .4], 'chrome'), cube([14.6, 29.3, -1.3], [8, 2.9, 2.6], 'accent'),
                      cube([15.4, 29.9, -1.34], [6.4, 1.6, 2.68], 'vent'), cube([22.6, 30.35, -.45], [4, .9, .9], 'steel'),
                      cube([21.8, 31.3, -.3], [.6, 1.9, .6], 'gunmetal'), cube([26.5, 30.2, -.55], [1.3, 1.2, 1.1], 'gunmetal'),
                      cube([3.4, 32.4, -.55], [1.0, 1.0, 1.1], 'gunmetal')]
        b['slide'] += [cube([10.0, 30.85, .95], [3, .9, .35], 'chrome')]
        b['magazine'] += [cube([10.2, 25.8, -.85], [2.6, 3.0, 1.7], 'magsteel'), cube([10.9, 23.2, -.85], [2.6, 2.8, 1.7], 'magsteel'),
                          cube([11.0, 22.7, -.95], [2.7, .5, 1.9], 'steel'), cube([10.5, 28.6, -.4], [2.0, .4, .8], 'brass')]
        b['mag_ext'] += [cube([11.4, 21.0, -.85], [2.7, 1.9, 1.7], 'accent')]
        b['mechanism'] += [cube([3.4, 31.9, -1.45], [1.4, .55, 2.9], 'gunmetal')]
        b['casing'] += [cube([11.0, 31.1, 1.0], [.9, .45, .45], 'brass')]
        b['muzzle_flash'] += flash_planes(27.8, 30.8, length=6, width=4)
        b['optic'] += [cube([8.6, 32.95, -.85], [3.8, 2.3, 1.7], 'gunmetal'), cube([12.35, 33.3, -.65], [.1, 1.6, 1.3], 'lens'),
                       cube([8.5, 33.3, -.65], [.1, 1.6, 1.3], 'lens')]
        b['brake'] += [cube([18.0, 26.4, -.6], [1.4, 2.9, 1.2], 'polymer'), cube([26.5, 29.85, -.8], [2.6, 1.9, 1.6], 'accent'),
                       cube([27.0, 31.3, -.6], [1.5, .4, 1.2], 'hole')]
        b['cycle'] += [cube([8.58, 27.98, -.22], [.39, .84, .44], 'gold'), cube([10.0, 30.84, 1.3], [3, .92, .05], 'gold')]
        b['tape'] += [cube([5.3, 25.6, -.95], [2.6, 2.6, 1.9], 'tape'), cube([-6.2, 27.4, -1.15], [3, 2.4, 2.3], 'tape')]
        b['rank'] += [cube([15.2, 31.0, -1.36], [6.8, .3, .05], 'glow'), cube([15.2, 31.0, 1.31], [6.8, .3, .05], 'glow')]
        pts = {'hand': (18.6, 28.4), 'mag': (11.8, 23.0), 'rack': (4.0, 32.2), 'port': (11.4, 31.3)}
    elif name == 'war_shotgun':
        b['frame'] += [cube([-7, 26.4, -1.1], [7.5, 3.8, 2.2], 'wood'), cube([-7.6, 26.2, -1.2], [.6, 4.2, 2.4], 'rubber'),
                      cube([5, 28.8, -1.2], [7.5, 3.2, 2.4], 'gunmetal'), cube([7, 28.7, -.6], [4, .15, 1.2], 'hole'),
                      cube([5, 25.4, -.9], [2.4, 3.6, 1.8], 'wood'), cube([0.4, 28.5, -1.0], [4.8, 2.0, 2.0], 'wood'),
                      cube([7.6, 27.6, -.45], [3, .35, .9], 'gunmetal'), cube([8.4, 27.9, -.2], [.35, .9, .4], 'chrome'),
                      cube([12.5, 30.6, -.6], [15, 1.2, 1.2], 'steel'), cube([12.5, 29.1, -.55], [12.5, 1.1, 1.1], 'magsteel'),
                      cube([26.9, 31.8, -.15], [.3, .3, .3], 'brass'), cube([24.6, 28.9, -.7], [.6, 1.6, 1.4], 'gunmetal')]
        b['slide'] += [cube([14, 28.4, -1.05], [6.5, 2.1, 2.1], 'wood'), cube([14.4, 28.3, -1.1], [.5, 2.3, 2.2], 'rubber'),
                       cube([16.4, 28.3, -1.1], [.5, 2.3, 2.2], 'rubber'), cube([18.4, 28.3, -1.1], [.5, 2.3, 2.2], 'rubber')]
        b['mechanism'] += [cube([8, 30.5, 1.15], [2.6, 1.0, .15], 'chrome')]
        b['magazine'] += [cube([7.6, 29.3, -.45], [2.4, .9, .9], 'shell'), cube([7.3, 29.28, -.5], [.4, .95, 1.0], 'brass')]
        b['spare'] += [cube([7.6, 26.0, -.45], [2.4, .9, .9], 'shell'), cube([7.3, 25.98, -.5], [.4, .95, 1.0], 'brass')]
        b['mag_ext'] += [cube([25.0, 29.05, -.6], [2.6, 1.2, 1.2], 'accent')]
        b['casing'] += [cube([8.6, 30.6, 1.0], [1.6, .8, .8], 'shell')]
        b['muzzle_flash'] += flash_planes(27.5, 31.2, length=6, width=5)
        b['optic'] += [cube([7.0, 32.0, -.6], [4, .4, 1.2], 'rail'), cube([7.6, 32.4, -.75], [2.4, 1.5, 1.5], 'gunmetal'),
                       cube([9.95, 32.6, -.55], [.1, 1.1, 1.1], 'lens')]
        b['brake'] += [cube([15, 31.8, -.75], [9, .45, 1.5], 'vent'), cube([26.6, 30.4, -.8], [1.6, 1.6, 1.6], 'accent')]
        b['cycle'] += [cube([8.38, 27.88, -.22], [.39, .94, .44], 'gold'), cube([8.0, 30.48, 1.31], [2.6, 1.04, .05], 'gold')]
        b['tape'] += [cube([4.9, 25.9, -.95], [2.6, 2.4, 1.9], 'tape')]
        b['rank'] += [cube([13, 31.85, -.65], [11, .1, 1.3], 'glow')]
        pts = {'hand': (17.2, 27.8), 'mag': (8.6, 28.2), 'rack': (17.2, 27.8), 'port': (9.3, 31.0)}
    elif name == 'war_machine_gun':
        b['frame'] += [cube([-6, 26.8, -1.2], [6, 3.6, 2.4], 'polymer'), cube([-6.6, 26.6, -1.3], [.6, 4.0, 2.6], 'rubber'),
                      cube([0, 28.6, -1.6], [15, 3.6, 3.2], 'gunmetal'), cube([5.5, 25, -.9], [2.4, 3.8, 1.8], 'polymer'),
                      cube([8.0, 27.6, -.45], [3, .35, .9], 'gunmetal'), cube([8.8, 27.9, -.2], [.35, .9, .4], 'chrome'),
                      cube([15, 29.3, -1.15], [9, 2.3, 2.3], 'vent'), cube([24, 29.95, -.5], [5, 1, 1], 'steel'),
                      cube([29, 29.8, -.65], [1.3, 1.3, 1.3], 'gunmetal'), cube([9, 33.2, -.4], [5, .5, .8], 'gunmetal'),
                      cube([9, 32.4, -.4], [.6, .8, .8], 'gunmetal'), cube([13.4, 32.4, -.4], [.6, .8, .8], 'gunmetal'),
                      cube([16, 28.9, -.95], [8, .4, .4], 'steel'), cube([16, 28.9, .55], [8, .4, .4], 'steel'),
                      cube([12.6, 29.6, 1.6], [.6, .5, 1.0], 'brass'), cube([13.3, 29.2, 1.7], [.6, .5, .9], 'brass')]
        b['mechanism'] += [cube([5.6, 32.2, -1.65], [8.6, .55, 3.3], 'steel'), cube([5.6, 32.75, -.4], [1.2, .3, .8], 'gunmetal')]
        b['magazine'] += [cube([8, 24.4, -1.9], [5, 4.2, 3.0], 'accent'), cube([8.4, 24.0, -1.95], [4.2, .45, 3.1], 'accent2'),
                          cube([12.0, 28.2, .6], [.6, .5, 1.0], 'brass')]
        b['mag_ext'] += [cube([8, 22.4, -1.9], [5, 2.1, 3.0], 'accent2')]
        b['slide'] += [cube([10, 30.4, 1.6], [1.2, .6, .8], 'chrome')]
        b['casing'] += [cube([12.2, 28.6, 1.4], [.9, .45, .45], 'brass')]
        b['muzzle_flash'] += flash_planes(30.3, 30.45, length=6, width=4.4)
        b['optic'] += [cube([1.0, 32.2, -.6], [4, .4, 1.2], 'rail'), cube([1.2, 32.6, -.85], [3.6, 2.0, 1.7], 'gunmetal'),
                       cube([4.85, 32.9, -.6], [.1, 1.4, 1.2], 'lens')]
        b['brake'] += [cube([19.5, 26.0, -.6], [1.4, 3.3, 1.2], 'polymer'), cube([29, 29.4, -.95], [2.4, 2.1, 1.9], 'accent')]
        b['cycle'] += [cube([8.78, 27.88, -.22], [.39, .94, .44], 'gold'), cube([10, 30.38, 2.41], [1.2, .64, .05], 'gold')]
        b['tape'] += [cube([5.4, 25.6, -.95], [2.6, 2.6, 1.9], 'tape')]
        b['rank'] += [cube([0.4, 30.8, -1.65], [14, .3, .05], 'glow'), cube([0.4, 30.8, 1.6], [14, .3, .05], 'glow')]
        pts = {'hand': (17.5, 28.4), 'mag': (10.5, 24.6), 'rack': (10.6, 30.7), 'port': (12.6, 28.8), 'cover': (14.2, 32.5)}
    elif name == 'war_cannon':
        b['frame'] += [cube([-2, 28.6, -2.0], [24, 4.0, 4.0], 'accent'), cube([22, 28.2, -2.4], [3, 4.8, 4.8], 'gunmetal'),
                      cube([2, 28.5, -2.1], [1, 4.2, 4.2], 'accent2'), cube([16, 28.5, -2.1], [1, 4.2, 4.2], 'accent2'),
                      cube([5.4, 28.3, -1.0], [3.2, .6, 2.0], 'gunmetal'), cube([5.5, 24.8, -.9], [2.4, 3.6, 1.8], 'polymer'),
                      cube([13, 25.4, -.8], [2, 3.2, 1.6], 'polymer'), cube([12.9, 28.3, -.9], [2.2, .5, 1.8], 'gunmetal'),
                      cube([7.6, 27.6, -.45], [3, .35, .9], 'gunmetal'), cube([8.4, 27.9, -.2], [.35, .9, .4], 'chrome'),
                      cube([9, 32.6, -2.4], [3, 2.2, .8], 'gunmetal'), cube([11.95, 33.0, -2.3], [.1, 1.4, .6], 'lens'),
                      cube([-3.8, 28.4, -2.2], [1.8, 4.4, 4.4], 'gunmetal')]
        b['mechanism'] += [cube([-4.4, 28.2, -2.4], [1.0, 4.8, 4.8], 'steel'), cube([-4.6, 30.0, -.5], [.3, 1.2, 1.0], 'chrome')]
        b['magazine'] += [cube([-3.6, 29.2, -1.4], [6, 2.8, 2.8], 'brass'), cube([2.4, 29.5, -1.1], [1.6, 2.2, 2.2], 'shell')]
        b['spare'] += []
        b['muzzle_flash'] += flash_planes(25.0, 30.6, length=8, width=6)
        b['backblast'] += [cube([-12.4, 28.6, 0], [8, 4, 0], 'smoke'), cube([-12.4, 30.6, -2], [8, 0, 4], 'smoke'),
                           cube([-10.4, 29.0, 0], [6, 3.2, 0], 'flash')]
        b['optic'] += [cube([8.5, 32.6, -2.8], [4.2, 2.6, 1.0], 'gunmetal'), cube([12.75, 33.0, -2.7], [.1, 1.8, .8], 'lens')]
        b['brake'] += [cube([25, 27.9, -2.7], [1.2, 5.4, 5.4], 'accent2')]
        b['cycle'] += [cube([8.38, 27.88, -.22], [.39, .94, .44], 'gold'), cube([22, 28.15, 2.42], [3, 4.9, .05], 'gold')]
        b['tape'] += [cube([5.4, 25.4, -.95], [2.6, 2.4, 1.9], 'tape'), cube([12.9, 26, -.85], [2.2, 2.0, 1.7], 'tape')]
        b['rank'] += [cube([3.2, 32.62, -.4], [12.6, .05, .8], 'glow')]
        pts = {'hand': (14.0, 25.8), 'mag': (-4.0, 30.6), 'rack': (-4.6, 30.6), 'port': (-4.0, 30.6), 'breech': (-4.4, 33.0)}
    elif name == 'war_sniper':
        b['frame'] += [cube([-8, 26.2, -1.2], [8, 4.2, 2.4], 'wood'), cube([-8.6, 26.0, -1.3], [.6, 4.6, 2.6], 'rubber'),
                      cube([-4, 30.3, -1], [5, .8, 2], 'wood'), cube([0, 28.4, -1.0], [3.6, 2.4, 2.0], 'wood'),
                      cube([3.5, 29.0, -1.0], [9, 2.6, 2.0], 'gunmetal'), cube([4.6, 25.3, -.9], [2.3, 3.7, 1.8], 'wood'),
                      cube([7.2, 27.7, -.45], [3, .35, .9], 'gunmetal'), cube([8.0, 28.0, -.2], [.35, .9, .4], 'chrome'),
                      cube([12.5, 28.8, -1.2], [10, 2.4, 2.4], 'accent'), cube([22.5, 30.2, -.5], [11, 1.0, 1.0], 'steel'),
                      cube([33.5, 29.95, -.7], [1.6, 1.5, 1.4], 'gunmetal'),
                      cube([5.5, 33.0, -.9], [9, 1.8, 1.8], 'gunmetal'), cube([13.5, 32.7, -1.15], [2.4, 2.4, 2.3], 'gunmetal'),
                      cube([4.5, 32.8, -1.0], [1.2, 2.1, 2.0], 'gunmetal'), cube([7, 31.6, -.5], [1, 1.4, 1], 'gunmetal'),
                      cube([11.5, 31.6, -.5], [1, 1.4, 1], 'gunmetal'), cube([15.95, 33.0, -.95], [.1, 1.9, 1.9], 'lens'),
                      cube([9.4, 34.8, -.35], [1.0, .5, .7], 'gunmetal'), cube([18, 28.4, -.9], [5, .4, .4], 'steel'),
                      cube([18, 28.4, .5], [5, .4, .4], 'steel')]
        b['mechanism'] += [cube([5.0, 30.6, 1.0], [.6, .6, 1.8], 'chrome'), cube([4.8, 30.4, 2.6], [1.0, 1.0, 1.0], 'gunmetal')]
        b['slide'] += [cube([2.6, 30.0, -.6], [1.4, 1.0, 1.2], 'chrome')]
        b['magazine'] += [cube([8.5, 26.4, -.8], [3, 2.6, 1.6], 'magsteel'), cube([8.4, 26.0, -.9], [3.2, .45, 1.8], 'steel'),
                          cube([9.0, 28.6, -.4], [2, .4, .8], 'brass')]
        b['mag_ext'] += [cube([8.5, 24.6, -.8], [3, 1.6, 1.6], 'accent')]
        b['casing'] += [cube([9.4, 30.8, 1.0], [1.1, .5, .5], 'brass')]
        b['muzzle_flash'] += flash_planes(35.1, 30.7, length=5, width=4)
        b['optic'] += [cube([16.0, 32.8, -1.1], [3.2, 2.2, 2.2], 'accent2'), cube([19.25, 33.1, -.9], [.1, 1.6, 1.8], 'lens'),
                       cube([9.0, 34.8, .9], [1.0, .7, .7], 'glow')]
        b['brake'] += [cube([33.5, 29.6, -1.0], [2.8, 2.2, 2.0], 'accent'), cube([34.0, 31.3, -.7], [1.6, .3, 1.4], 'hole')]
        b['cycle'] += [cube([7.98, 27.98, -.22], [.39, .94, .44], 'gold'), cube([4.78, 30.38, 2.58], [1.04, 1.04, 1.04], 'gold')]
        b['tape'] += [cube([4.5, 25.8, -.95], [2.5, 2.4, 1.9], 'tape'), cube([13.2, 28.75, -1.25], [3, 2.5, 2.5], 'tape')]
        b['rank'] += [cube([12.8, 30.4, -1.25], [9.4, .3, .05], 'glow'), cube([12.8, 30.4, 1.2], [9.4, .3, .05], 'glow')]
        pts = {'hand': (17.5, 28.2), 'mag': (10.0, 26.2), 'rack': (5.3, 30.9), 'port': (9.9, 31.0)}
    hx, hy = pts['hand']
    b['left_hand'] += glove(hx, hy)
    return b, pts


PIVOTS = {
    # bone: function(points) -> pivot
}


def bone_pivots(name, pts):
    hx, hy = pts['hand']
    mx, my = pts['mag']
    rx, ry = pts['rack']
    px, py = pts['port']
    pv = {'kick': [6.5, 27, 0], 'frame': [6.5, 27, 0], 'slide': [rx, ry, 0], 'magazine': [mx, my, 0], 'mag_ext': [mx, my, 0],
          'mechanism': [rx, ry, 0], 'casing': [px, py, 0], 'muzzle_flash': [30, 30.5, 0], 'backblast': [-4.5, 30.6, 0],
          'optic': [10, 33, 0], 'brake': [24, 30, 0], 'cycle': [9, 28, 0], 'tape': [6.5, 26, 0], 'rank': [10, 31, 0],
          'left_hand': [hx, hy, 0], 'spare': [hx, hy, 0]}
    flash_x = {'war_pistol': 18.2, 'war_rifle': 27.8, 'war_shotgun': 27.5, 'war_machine_gun': 30.3, 'war_cannon': 25.0, 'war_sniper': 35.1}[name]
    flash_y = {'war_pistol': 31.95, 'war_rifle': 30.8, 'war_shotgun': 31.2, 'war_machine_gun': 30.45, 'war_cannon': 30.6, 'war_sniper': 30.7}[name]
    pv['muzzle_flash'] = [flash_x, flash_y, 0]
    if name == 'war_machine_gun':
        pv['mechanism'] = list(pts['cover']) + [0]
    if name == 'war_cannon':
        pv['mechanism'] = list(pts['breech']) + [0]
    if name == 'war_sniper':
        pv['mechanism'] = [5.3, 30.9, 0]
    return pv


def geometry(name):
    parts, pts = design(name)
    pv = bone_pivots(name, pts)
    bones = [{'name': 'prop', 'binding': 'q.item_slot_to_bone_name(c.item_slot)', 'pivot': [0, 24, 0]},
             {'name': 'weapon', 'parent': 'prop', 'pivot': [0, 24, 0], 'rotation': [0, 0, 45]},
             {'name': 'kick', 'parent': 'weapon', 'pivot': pv['kick']}]
    order = ['frame', 'slide', 'magazine', 'mag_ext', 'mechanism', 'casing', 'muzzle_flash', 'backblast', 'optic', 'brake',
             'cycle', 'tape', 'rank', 'left_hand', 'spare']
    for bone in order:
        parent = 'kick'
        if bone == 'mag_ext' and name not in ('war_shotgun',):
            parent = 'magazine'
        if bone == 'spare':
            parent = 'left_hand'
        entry = {'name': bone, 'parent': parent, 'pivot': [round(v, 3) for v in pv[bone]]}
        if parts[bone]:
            entry['cubes'] = parts[bone]
        bones.append(entry)
    return {'description': {'identifier': f'geometry.hakkai.{name}_held', 'texture_width': 128, 'texture_height': 128,
                            'visible_bounds_width': 5, 'visible_bounds_height': 5, 'visible_bounds_offset': [0, 1, 0]},
            'bones': bones}, pts


# --------------------------------------------------------------- animations
def kf(frames):
    """frames: list of (time, [x,y,z])  -> Bedrock keyframe dict."""
    out = {}
    for t, v in frames:
        out[f'{round(t, 3):.3f}'] = [round(x, 3) for x in v]
    return out


def lengths(name):
    reload = RELOAD[name]
    # Python's round is banker's rounding; mirror JavaScript Math.round.
    first = max(1, math.floor(reload * .25 + .5)); last = max(first + 1, math.floor(reload * .7 + .5))
    return first / 20, (last - first) / 20, (reload - last) / 20


def hold(anim):
    anim['loop'] = 'hold_on_last_frame'
    return anim


def anim_set(name, pts):
    """Part animations for one gun."""
    hx, hy = pts['hand']; mx, my = pts['mag']; rx, ry = pts['rack']
    to_mag = [mx - hx, my - hy, 0]
    to_rack = [rx - hx, ry - hy, 0]
    open_t, feed_t, close_t = lengths(name)
    fire_len = {'war_pistol': .3, 'war_shotgun': .45, 'war_rifle': .2, 'war_machine_gun': .18, 'war_cannon': .9, 'war_sniper': 1.6}[name]
    kick = {'war_pistol': 5, 'war_shotgun': 9, 'war_rifle': 3, 'war_machine_gun': 2.5, 'war_cannon': 7, 'war_sniper': 8}[name]
    back = {'war_pistol': .9, 'war_shotgun': 1.6, 'war_rifle': .6, 'war_machine_gun': .5, 'war_cannon': 1.8, 'war_sniper': 1.4}[name]
    out = {}

    def fire(variant):
        roll = 0 if variant == 'a' else 45
        a = {'animation_length': fire_len, 'bones': {
            'kick': {'rotation': kf([(0, [0, 0, 0]), (.03, [0, 0, kick]), (.12, [0, 0, kick * .25]), (min(fire_len, .22), [0, 0, 0])]),
                     'position': kf([(0, [0, 0, 0]), (.03, [-back, 0, 0]), (min(fire_len, .16), [0, 0, 0])])},
            'muzzle_flash': {'scale': kf([(0, [.2, .2, .2]), (.02, [1.25, 1.25, 1.25]), (.06, [.8, .8, .8]), (.07, [0, 0, 0])]),
                             'rotation': kf([(0, [roll, 0, 0]), (.07, [roll + 20, 0, 0])])},
        }}
        bones = a['bones']
        if name in ('war_pistol', 'war_rifle', 'war_machine_gun'):
            slide = 2.2 if name == 'war_pistol' else 1.6
            bones['slide'] = {'position': kf([(0, [0, 0, 0]), (.025, [-slide, 0, 0]), (.08, [0, 0, 0])])}
            bones['casing'] = {'position': kf([(0, [0, 0, 0]), (.05, [-.5, 1.6, 2.2]), (.12, [-1.4, 2.2, 4.6]), (.2, [-2.4, -.6, 7.0])]),
                               'rotation': kf([(0, [0, 0, 0]), (.2, [0, 360 if variant == 'a' else -300, 200])]),
                               'scale': kf([(0, [1, 1, 1]), (.19, [1, 1, 1]), (.2, [0, 0, 0])])}
        if name == 'war_sniper':
            # Bolt cycle after the shot: lift, back (eject), forward, down.
            bones['mechanism'] = {'rotation': kf([(0, [0, 0, 0]), (.35, [0, 0, 0]), (.5, [-65, 0, 0]), (1.1, [-65, 0, 0]), (1.25, [0, 0, 0])]),
                                  'position': kf([(0, [0, 0, 0]), (.5, [0, 0, 0]), (.7, [-3.2, 0, 0]), (.95, [-3.2, 0, 0]), (1.1, [0, 0, 0])])}
            bones['slide'] = {'position': kf([(0, [0, 0, 0]), (.5, [0, 0, 0]), (.7, [-3.2, 0, 0]), (.95, [-3.2, 0, 0]), (1.1, [0, 0, 0])])}
            bones['casing'] = {'position': kf([(0, [0, 0, 0]), (.68, [0, 0, 0]), (.8, [-1, 2.0, 3.0]), (1.0, [-2.5, -1.5, 7])]),
                               'rotation': kf([(.68, [0, 0, 0]), (1.0, [0, 320, 180])]),
                               'scale': kf([(0, [0, 0, 0]), (.67, [0, 0, 0]), (.68, [1, 1, 1]), (.99, [1, 1, 1]), (1.0, [0, 0, 0])])}
            bones['left_hand'] = {'position': kf([(0, [0, 0, 0]), (.4, [0, 0, 0]), (.5, [5.3 - hx, 30.9 - hy + 1.2, 1.6]), (.7, [5.3 - hx - 3.2, 30.9 - hy + 1.2, 1.6]),
                                                  (.95, [5.3 - hx - 3.2, 30.9 - hy + 1.2, 1.6]), (1.1, [5.3 - hx, 30.9 - hy + 1.2, 1.6]), (1.4, [0, 0, 0])])}
        if name == 'war_cannon':
            bones['backblast'] = {'scale': kf([(0, [.3, .3, .3]), (.04, [1.4, 1.4, 1.4]), (.3, [1.0, 1.0, 1.0]), (.32, [0, 0, 0])])}
        if name == 'war_shotgun':
            # Pump-action cycle after the shot ejects the red hull.
            bones['slide'] = {'position': kf([(0, [0, 0, 0]), (.12, [0, 0, 0]), (.22, [-3.2, 0, 0]), (.34, [0, 0, 0])])}
            bones['mechanism'] = {'position': kf([(0, [0, 0, 0]), (.12, [0, 0, 0]), (.22, [-2.0, 0, 0]), (.34, [0, 0, 0])])}
            bones['left_hand'] = {'position': kf([(0, [0, 0, 0]), (.12, [0, 0, 0]), (.22, [-3.2, 0, 0]), (.34, [0, 0, 0])])}
            bones['casing'] = {'position': kf([(0, [0, 0, 0]), (.2, [0, 0, 0]), (.28, [-.6, 1.8, 2.6]), (.42, [-2.0, -1.2, 6.5])]),
                               'rotation': kf([(.2, [0, 0, 0]), (.42, [0, 280, 160])]),
                               'scale': kf([(0, [0, 0, 0]), (.19, [0, 0, 0]), (.2, [1, 1, 1]), (.41, [1, 1, 1]), (.42, [0, 0, 0])])}
        return hold(a)

    out['fire_a'] = fire('a'); out['fire_b'] = fire('b')
    # Dry click: trigger pulled, the slide or hammer does not move.
    out['empty'] = hold({'animation_length': .25, 'bones': {
        'kick': {'rotation': kf([(0, [0, 0, 0]), (.06, [0, 0, 1.2]), (.25, [0, 0, 0])])},
        'left_hand': {'position': kf([(0, [0, 0, 0]), (.1, [0, -.4, 0]), (.25, [0, 0, 0])])}}})

    # ---------------- reload: open / handle ammunition / close ------------
    T1, T2, T3 = open_t, feed_t, close_t
    if name in ('war_pistol', 'war_rifle', 'war_sniper', 'war_machine_gun'):
        drop = -11
        ro = {'animation_length': T1, 'bones': {
            'kick': {'rotation': kf([(0, [0, 0, 0]), (T1 * .4, [8, 0, -6]), (T1, [10, 0, -8])])},
            'magazine': {'position': kf([(0, [0, 0, 0]), (T1 * .35, [0, 0, 0]), (T1 * .55, [0, -2.2, 0]), (T1 * .95, [0, drop, 0])]),
                         'scale': kf([(0, [1, 1, 1]), (T1 * .94, [1, 1, 1]), (T1 * .95, [0, 0, 0])])},
            'left_hand': {'position': kf([(0, [0, 0, 0]), (T1 * .35, to_mag), (T1 * .55, [to_mag[0], to_mag[1] - 2.2, 0]), (T1 * .95, [to_mag[0], to_mag[1] + drop, 0])])}}}
        if name == 'war_machine_gun':
            ro['bones']['mechanism'] = {'rotation': kf([(0, [0, 0, 0]), (T1 * .3, [0, 0, 0]), (T1 * .45, [0, 0, 70])])}
        if name == 'war_sniper':
            ro['bones']['mechanism'] = {'rotation': kf([(0, [0, 0, 0]), (T1 * .25, [-65, 0, 0])]),
                                        'position': kf([(0, [0, 0, 0]), (T1 * .25, [0, 0, 0]), (T1 * .4, [-3.2, 0, 0])])}
            ro['bones']['slide'] = {'position': kf([(0, [0, 0, 0]), (T1 * .25, [0, 0, 0]), (T1 * .4, [-3.2, 0, 0])])}
        out['reload_out'] = hold(ro)
        ri = {'animation_length': T2, 'bones': {
            'kick': {'rotation': kf([(0, [10, 0, -8]), (T2 * .7, [9, 0, -7]), (T2 * .82, [11, 0, -9]), (T2, [6, 0, -4])])},
            'magazine': {'position': kf([(0, [0, drop, 0]), (T2 * .25, [0, drop, 0]), (T2 * .62, [0, -1.6, 0]), (T2 * .74, [0, -1.2, 0]),
                                         (T2 * .82, [0, .25, 0]), (T2 * .9, [0, 0, 0])])},
            'left_hand': {'position': kf([(0, [to_mag[0], to_mag[1] + drop, 0]), (T2 * .25, [to_mag[0], to_mag[1] + drop, 0]),
                                          (T2 * .62, [to_mag[0], to_mag[1] - 1.6, 0]), (T2 * .74, [to_mag[0], to_mag[1] - 1.2, 0]),
                                          (T2 * .82, [to_mag[0], to_mag[1] + .25, 0]), (T2 * .9, [to_mag[0], to_mag[1] - .6, 0]), (T2, [to_mag[0] * .5, to_mag[1] * .5 - 1, 0])])}}}
        if name == 'war_machine_gun':
            ri['bones']['mechanism'] = {'rotation': kf([(0, [0, 0, 70]), (T2, [0, 0, 70])])}
        if name == 'war_sniper':
            ri['bones']['mechanism'] = {'rotation': kf([(0, [-65, 0, 0]), (T2, [-65, 0, 0])]), 'position': kf([(0, [-3.2, 0, 0]), (T2, [-3.2, 0, 0])])}
            ri['bones']['slide'] = {'position': kf([(0, [-3.2, 0, 0]), (T2, [-3.2, 0, 0])])}
        out['reload_in'] = hold(ri)
        # Close: hand to the slide / charging handle / cover, pull and release.
        rr = {'animation_length': T3, 'bones': {
            'kick': {'rotation': kf([(0, [6, 0, -4]), (T3 * .45, [4, 0, -3]), (T3 * .6, [7, 0, -5]), (T3, [0, 0, 0])])},
            'left_hand': {'position': kf([(0, [to_mag[0] * .5, to_mag[1] * .5 - 1, 0]), (T3 * .3, [to_rack[0] + .6, to_rack[1] + .8, 1.4]),
                                          (T3 * .5, [to_rack[0] - 2.6, to_rack[1] + .8, 1.4]), (T3 * .62, [to_rack[0] - 2.6, to_rack[1] + 1.6, 1.4]), (T3, [0, 0, 0])])}}}
        if name == 'war_pistol':
            rr['bones']['slide'] = {'position': kf([(0, [0, 0, 0]), (T3 * .3, [0, 0, 0]), (T3 * .5, [-2.6, 0, 0]), (T3 * .58, [0, 0, 0])])}
        if name == 'war_rifle':
            rr['bones']['mechanism'] = {'position': kf([(0, [0, 0, 0]), (T3 * .3, [0, 0, 0]), (T3 * .5, [-2.6, 0, 0]), (T3 * .58, [0, 0, 0])])}
            rr['bones']['slide'] = {'position': kf([(0, [0, 0, 0]), (T3 * .3, [0, 0, 0]), (T3 * .5, [-2.4, 0, 0]), (T3 * .58, [0, 0, 0])])}
        if name == 'war_machine_gun':
            rr['bones']['mechanism'] = {'rotation': kf([(0, [0, 0, 70]), (T3 * .25, [0, 0, 0])])}
            rr['bones']['slide'] = {'position': kf([(0, [0, 0, 0]), (T3 * .35, [0, 0, 0]), (T3 * .5, [-2.6, 0, 0]), (T3 * .58, [0, 0, 0])])}
        if name == 'war_sniper':
            rr['bones']['mechanism'] = {'position': kf([(0, [-3.2, 0, 0]), (T3 * .4, [0, 0, 0])]),
                                        'rotation': kf([(0, [-65, 0, 0]), (T3 * .4, [-65, 0, 0]), (T3 * .55, [0, 0, 0])])}
            rr['bones']['slide'] = {'position': kf([(0, [-3.2, 0, 0]), (T3 * .4, [0, 0, 0])])}
        out['reload_rack'] = hold(rr)
    elif name == 'war_shotgun':
        port = [mx - hx, my - hy, 0]
        out['reload_out'] = hold({'animation_length': T1, 'bones': {
            'kick': {'rotation': kf([(0, [0, 0, 0]), (T1, [-25, 0, -10])])},
            'left_hand': {'position': kf([(0, [0, 0, 0]), (T1, [port[0], port[1] - 3, 0])])},
            'spare': {'scale': kf([(0, [0, 0, 0]), (T1 * .6, [0, 0, 0]), (T1 * .61, [1, 1, 1])])}}})
        # Three shells pushed into the loading port, one after another.
        frames_hand, frames_spare, frames_shell = [], [], []
        for k in range(3):
            s = T2 * k / 3; e = T2 * (k + 1) / 3
            frames_hand += [(s, [port[0], port[1] - 3, 0]), (s + (e - s) * .55, [port[0], port[1] - .2, 0]), (e - .001, [port[0], port[1] - 3, 0])]
            frames_shell += [(s, [0, -3.2, 0]), (s + (e - s) * .55, [0, 0, 0]), (e - .001, [0, -3.2, 0])]
        out['reload_in'] = hold({'animation_length': T2, 'bones': {
            'kick': {'rotation': kf([(0, [-25, 0, -10]), (T2, [-22, 0, -8])])},
            'left_hand': {'position': kf(frames_hand + [(T2, [port[0], port[1] - 2, 0])])},
            'magazine': {'position': kf(frames_shell + [(T2, [0, 0, 0])])},
            'spare': {'scale': kf([(0, [1, 1, 1]), (T2 * .98, [1, 1, 1]), (T2, [0, 0, 0])])}}})
        out['reload_rack'] = hold({'animation_length': T3, 'bones': {
            'kick': {'rotation': kf([(0, [-22, 0, -8]), (T3 * .3, [0, 0, 0]), (T3, [0, 0, 0])])},
            'left_hand': {'position': kf([(0, [port[0], port[1] - 2, 0]), (T3 * .3, [0, 0, 0]), (T3 * .5, [-3.2, 0, 0]), (T3 * .7, [0, 0, 0])])},
            'slide': {'position': kf([(0, [0, 0, 0]), (T3 * .3, [0, 0, 0]), (T3 * .5, [-3.2, 0, 0]), (T3 * .7, [0, 0, 0])])},
            'mechanism': {'position': kf([(0, [0, 0, 0]), (T3 * .3, [0, 0, 0]), (T3 * .5, [-2.0, 0, 0]), (T3 * .7, [0, 0, 0])])}}})
    elif name == 'war_cannon':
        breech = [pts['breech'][0] - hx, pts['breech'][1] - hy, 0]
        out['reload_out'] = hold({'animation_length': T1, 'bones': {
            'kick': {'rotation': kf([(0, [0, 0, 0]), (T1, [0, 0, -12])])},
            'mechanism': {'rotation': kf([(0, [0, 0, 0]), (T1 * .4, [0, 0, -100])])},
            'left_hand': {'position': kf([(0, [0, 0, 0]), (T1 * .4, [breech[0] + 1, breech[1] - 2, 2]), (T1, [to_mag[0] - 3, to_mag[1], 2.6])])},
            'magazine': {'position': kf([(0, [0, 0, 0]), (T1 * .4, [0, 0, 0]), (T1 * .8, [-7, 0, 0]), (T1 * .97, [-8, -6, 0])]),
                         'scale': kf([(0, [1, 1, 1]), (T1 * .96, [1, 1, 1]), (T1 * .97, [0, 0, 0])])}}})
        out['reload_in'] = hold({'animation_length': T2, 'bones': {
            'kick': {'rotation': kf([(0, [0, 0, -12]), (T2, [0, 0, -10])])},
            'mechanism': {'rotation': kf([(0, [0, 0, -100]), (T2, [0, 0, -100])])},
            'magazine': {'position': kf([(0, [-9, -5, 0]), (T2 * .3, [-9, 0, 0]), (T2 * .8, [0, 0, 0])]),
                         'scale': kf([(0, [1, 1, 1])])},
            'left_hand': {'position': kf([(0, [to_mag[0] - 3, to_mag[1] - 5, 2.6]), (T2 * .3, [to_mag[0] - 9, to_mag[1], 2.6]),
                                          (T2 * .8, [to_mag[0], to_mag[1], 2.6]), (T2, [to_mag[0] - 1, to_mag[1] + 1, 2.6])])}}})
        out['reload_rack'] = hold({'animation_length': T3, 'bones': {
            'kick': {'rotation': kf([(0, [0, 0, -10]), (T3 * .5, [0, 0, -12]), (T3, [0, 0, 0])])},
            'mechanism': {'rotation': kf([(0, [0, 0, -100]), (T3 * .4, [0, 0, 6]), (T3 * .5, [0, 0, 0])])},
            'left_hand': {'position': kf([(0, [to_mag[0] - 1, to_mag[1] + 1, 2.6]), (T3 * .4, [breech[0] - 1, breech[1] - 1, 2]), (T3, [0, 0, 0])])}}})
    for key in out:
        out[key] = {'loop': out[key].get('loop', 'hold_on_last_frame'), 'animation_length': round(out[key]['animation_length'], 3), 'bones': out[key]['bones']}
    return {f'animation.hakkai.gun_part.{name[4:]}.{k}': v for k, v in out.items()}


def controller():
    states = {}
    for state, value in STATES.items():
        transitions = [{other: f"{PROP} == {v}"} for other, v in STATES.items() if other != state]
        entry = {'transitions': transitions, 'blend_transition': 0.04}
        if state != 'idle':
            entry['animations'] = [state]
        states[state] = entry
    return {'format_version': '1.10.0', 'animation_controllers': {
        'controller.animation.hakkai.war_gun_parts': {'initial_state': 'idle', 'states': states}}}


def bit(name):
    return f"math.mod(math.floor({MODS} / {MOD_BITS[name]}), 2) == 1"


def render_controller():
    anim = PROP
    vis = [{'*': True},
           {'left_hand': 'c.is_first_person'},
           {'muzzle_flash': f"{anim} == 1 || {anim} == 2"},
           {'backblast': f"{anim} == 1 || {anim} == 2"},
           {'casing': f"{anim} == 1 || {anim} == 2"},
           {'spare': f"c.is_first_person && ({anim} == 3 || {anim} == 4)"},
           {'optic': bit('optic')}, {'brake': bit('brake')}, {'mag_ext': bit('mag_ext')},
           {'cycle': bit('cycle')}, {'tape': bit('tape')}, {'rank': bit('rank')}]
    return {'format_version': '1.10.0', 'render_controllers': {
        'controller.render.hakkai.war_gun': {
            'geometry': 'Geometry.default',
            'materials': [{'*': 'Material.default'}],
            'textures': ['Texture.default'],
            'part_visibility': vis}}}


def attachable(name):
    short = name[4:]
    return {'format_version': '1.10.0', 'minecraft:attachable': {'description': {
        'identifier': f'hakkai:{name}',
        'materials': {'default': 'entity_alphatest', 'enchanted': 'entity_alphatest_glint'},
        'textures': {'default': f'textures/items/hakkai_{name}_held', 'enchanted': 'textures/misc/enchanted_item_glint'},
        'geometry': {'default': f'geometry.hakkai.{name}_held'},
        'scripts': {'animate': [{'first': 'context.is_first_person'}, {'third': '!context.is_first_person'}, 'parts']},
        'animations': {'first': f'animation.hakkai.held.{name}.first', 'third': f'animation.hakkai.held.{name}.third',  # tools/build_held_poses.py
                       'parts': 'controller.animation.hakkai.war_gun_parts',
                       **{state: f'animation.hakkai.gun_part.{short}.{state}' for state in STATES if state != 'idle'}},
        'render_controllers': ['controller.render.hakkai.war_gun']}}}


def jbytes(obj):
    return (json.dumps(obj, indent=2, ensure_ascii=False) + '\n').encode()


def generate():
    outputs = {}
    geos, anims = [], {}
    for index, name in enumerate(NAMES):
        outputs[RP / f'textures/items/hakkai_{name}_held.png'] = atlas(name, index)
        geo, pts = geometry(name)
        geos.append(geo)
        anims.update(anim_set(name, pts))
        outputs[RP / f'attachables/{name}.json'] = jbytes(attachable(name))
    outputs[RP / 'models/entity/war_held.geo.json'] = jbytes({'format_version': '1.16.0', 'minecraft:geometry': geos})
    outputs[RP / 'animations/war_gun_parts.animation.json'] = jbytes({'format_version': '1.8.0', 'animations': anims})
    outputs[RP / 'animation_controllers/war_gun_parts.animation_controllers.json'] = jbytes(controller())
    outputs[RP / 'render_controllers/war_gun.render_controllers.json'] = jbytes(render_controller())
    return outputs


if __name__ == '__main__':
    parser = argparse.ArgumentParser(); mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--write', action='store_true'); mode.add_argument('--check', action='store_true')
    args = parser.parse_args()
    outputs = generate()
    if args.check:
        stale = [str(p.relative_to(RP)) for p, data in outputs.items() if not p.exists() or p.read_bytes() != data]
        if stale:
            raise SystemExit('out of date: ' + ', '.join(stale))
    else:
        for path, data in outputs.items():
            path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(data)
    print('6 animated firearm rigs (slide, magazine, mechanism, case, flash, glove, modifications) ' + ('verified' if args.check else 'generated'))
