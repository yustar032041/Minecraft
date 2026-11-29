#!/usr/bin/env python3
"""Return 32px connected weapon silhouettes for the held-model generator."""
import json, sys
from pathlib import Path
from PIL import Image
ids=json.load(sys.stdin)
root=Path('Hakkai_v7.1.0/ResourcePack/textures/items')
result={}
for name in ids:
    im=Image.open(root/f'hakkai_{name}.png').convert('RGBA').resize((32,32),Image.Resampling.NEAREST)
    active={(x,y) for y in range(32) for x in range(32) if im.getpixel((x,y))[3]>=96}
    components=[]
    while active:
        seed=min(active);active.remove(seed);stack=[seed];part={seed}
        while stack:
            x,y=stack.pop()
            for dx in (-1,0,1):
                for dy in (-1,0,1):
                    p=(x+dx,y+dy)
                    if p in active:active.remove(p);part.add(p);stack.append(p)
        components.append(part)
    if not components:raise ValueError(f'empty icon: {name}')
    largest=max(components,key=len)
    result[name]=[[1 if (x,y) in largest else 0 for x in range(32)] for y in range(32)]
json.dump(result,sys.stdout,separators=(',',':'))
