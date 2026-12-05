// 256×256 ブロックの地域（16×16 チャンク）ごとに、
// 「どのチャンクを処理したか」を 64 文字の16進数で記録する（ゲームの API を使わない純粋な関数）。

export const REGION_CHUNKS = 16;
const EMPTY = '0'.repeat(64);

export function regionOfChunk(cx, cz) {
  const rx = Math.floor(cx / REGION_CHUNKS), rz = Math.floor(cz / REGION_CHUNKS);
  const index = (cx - rx * REGION_CHUNKS) * REGION_CHUNKS + (cz - rz * REGION_CHUNKS);
  return { rx, rz, index };
}

export function emptyMask() {
  return EMPTY;
}

function valid(mask) {
  return typeof mask === 'string' && /^[0-9a-f]{64}$/.test(mask) ? mask : EMPTY;
}

export function maskHas(mask, index) {
  const m = valid(mask);
  const nibble = parseInt(m[index >> 2], 16);
  return (nibble & (1 << (index & 3))) !== 0;
}

export function maskSet(mask, index, on = true) {
  const m = valid(mask);
  const at = index >> 2;
  let nibble = parseInt(m[at], 16);
  nibble = on ? nibble | (1 << (index & 3)) : nibble & ~(1 << (index & 3));
  return m.slice(0, at) + nibble.toString(16) + m.slice(at + 1);
}

export function maskCount(mask) {
  const m = valid(mask);
  let n = 0;
  for (const ch of m) {
    let v = parseInt(ch, 16);
    while (v) { n += v & 1; v >>= 1; }
  }
  return n;
}

// 中心のチャンクから近い順に、半径 r（チャンク）以内のチャンクを並べる
export function spiralChunks(cx, cz, r) {
  const list = [];
  for (let dx = -r; dx <= r; dx++) {
    for (let dz = -r; dz <= r; dz++) {
      const d = dx * dx + dz * dz;
      if (d <= r * r + r) list.push({ cx: cx + dx, cz: cz + dz, d });
    }
  }
  list.sort((a, b) => a.d - b.d || a.cx - b.cx || a.cz - b.cz);
  return list;
}

export const chunkKey = (cx, cz) => `${cx},${cz}`;
