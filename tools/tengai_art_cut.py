"""AI で作った絵（単色の背景）から背景を抜き、ゲーム用の大きさにする。
使い方: python tools/tengai_art_cut.py <入力.png> <出力.png> <大きさ> [tile] [near=90] [fringe=160] [holes=0] [close=0] [fill]
tile を付けると背景を抜かずに正方形へ切り抜く（ブロック用）。
"""
import sys
from collections import deque
import numpy as np
from PIL import Image, ImageFilter


def cut(src, dst, size, tile=False, near_d=90, fringe_d=160, holes=0, close=0, fill=False):
    im = Image.open(src).convert('RGBA')
    if tile:
        w, h = im.size
        s = min(w, h)
        im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))
        im = im.resize((size, size), Image.LANCZOS)
        im.putalpha(255)
        im.save(dst)
        return
    a = np.asarray(im).astype(np.int32)
    h, w = a.shape[:2]
    # 背景の色：四隅の平均
    corners = np.concatenate([a[:8, :8, :3].reshape(-1, 3), a[:8, -8:, :3].reshape(-1, 3), a[-8:, :8, :3].reshape(-1, 3), a[-8:, -8:, :3].reshape(-1, 3)])
    bg = np.median(corners, axis=0)
    dist = np.sqrt(((a[:, :, :3] - bg) ** 2).sum(axis=2))
    # 縁から塗りつぶして、背景とつながっている似た色だけを抜く
    near = dist < near_d
    mask = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if near[y, x] and not mask[y, x]:
                mask[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if near[y, x] and not mask[y, x]:
                mask[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and near[ny, nx] and not mask[ny, nx]:
                mask[ny, nx] = True; q.append((ny, nx))
    # holes>0：縁につながっていなくても、背景に近い色のかたまりが holes 画素より広ければ抜く（弓の弦の内側など）
    if holes > 0:
        seen = mask.copy()
        for sy, sx in zip(*np.nonzero(near & ~seen)):
            if seen[sy, sx]:
                continue
            comp = [(sy, sx)]
            seen[sy, sx] = True
            q = deque(comp)
            while q:
                y, x = q.popleft()
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < h and 0 <= nx < w and near[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True; q.append((ny, nx)); comp.append((ny, nx))
            if len(comp) > holes:
                ys, xs = zip(*comp)
                mask[list(ys), list(xs)] = True
    # close>0：形の中の細いすき間（暗い溝が背景とつながって抜けたところ）を、幅 close 画素までふさぐ
    if close > 0:
        keep = Image.fromarray(np.where(mask, 0, 255).astype(np.uint8), 'L')
        k = close * 2 + 1
        keep = keep.filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.MinFilter(k))
        mask = np.asarray(keep) < 128
    # fill：外の縁から届かない透明の部分（形の内側に閉じ込められた穴）を埋める
    if fill:
        outside = np.zeros((h, w), bool)
        q = deque()
        for x in range(w):
            for y in (0, h - 1):
                if mask[y, x] and not outside[y, x]:
                    outside[y, x] = True; q.append((y, x))
        for y in range(h):
            for x in (0, w - 1):
                if mask[y, x] and not outside[y, x]:
                    outside[y, x] = True; q.append((y, x))
        while q:
            y, x = q.popleft()
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = y + dy, x + dx
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not outside[ny, nx]:
                    outside[ny, nx] = True; q.append((ny, nx))
        mask = outside
    alpha = np.where(mask, 0, 255).astype(np.uint8)
    # 背景色がにじんだ縁（マゼンタのふち）を、まわりの色で消す
    out = a.copy()
    fringe = (~mask) & (dist < fringe_d)
    out[fringe, :3] = (out[fringe, :3] * 0.5 + np.array([60, 30, 60]) * 0.5).astype(np.int32)
    out[:, :, 3] = alpha
    im = Image.fromarray(out.clip(0, 255).astype(np.uint8), 'RGBA')
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    side = max(im.size)
    pad = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    pad.paste(im, ((side - im.size[0]) // 2, (side - im.size[1]) // 2))
    small = pad.resize((size, size), Image.LANCZOS)
    arr = np.asarray(small).copy()
    arr[:, :, 3] = np.where(arr[:, :, 3] > 110, 255, 0)  # 半透明を残すとぼやけるので、はっきり切る
    small = Image.fromarray(arr, 'RGBA').filter(ImageFilter.UnsharpMask(radius=0.6, percent=60, threshold=2))
    small.save(dst)


if __name__ == '__main__':
    # 追加の引数：tile / near=<背景とみなす色の近さ>（既定 90）/ fringe=<縁をなじませる近さ>（既定 160。0 で無し）
    # 白い背景で白っぽい物を抜くときは near=30 fringe=0 のように狭める
    extra = sys.argv[4:]
    opts = dict(a.split('=', 1) for a in extra if '=' in a)
    cut(sys.argv[1], sys.argv[2], int(sys.argv[3]), 'tile' in extra, int(opts.get('near', 90)), int(opts.get('fringe', 160)), int(opts.get('holes', 0)), int(opts.get('close', 0)), 'fill' in extra)
