// 世界変動（M2）：地域ごとの勢力値を保存し、一定時間ごとに綱引きを計算し、霧を切り替える。
// プレイヤーがいる地域も、いない地域も、数値だけで計算するので重さはほぼゼロ。
import { system, world } from '@minecraft/server';
import {
  DIM_CODE, FLAG, applyEvent, decodeRegion, diffuse, dominant, encodeRegion, fogFor, hasFlag, newRegion,
  parseRegionKey, regionKey, regionOf, setFlag, shares, stepRegion, worldTotals,
} from './core/regions.js';
import { placeName } from './core/texts.js';
import { readJson, readString, writeJson, writeString, getSettings, getStory, getWorld } from './store.js';
import { NETHER, THE_END, isNight, isStoryDim, seedNum, storyPlayers } from './common.js';

const INDEX_KEY = 'tengai:rg_index';
const MAX_REGIONS = 600;
const FOG_TAG = 'tengai_fog';

const cache = new Map();   // key -> region
const dirty = new Set();
let index;
let totalsCache = { omote: 0.5, han: 0.3, kui: 0.2, sky: 5, count: 0 };

function loadIndex() {
  if (!index) {
    const raw = readJson(INDEX_KEY, []);
    index = Array.isArray(raw) ? raw.filter(k => parseRegionKey(k)).slice(-MAX_REGIONS) : [];
  }
  return index;
}

function ensureIndexed(key) {
  const list = loadIndex();
  if (list.includes(key)) return;
  list.push(key);
  if (list.length > MAX_REGIONS) list.splice(0, list.length - MAX_REGIONS);
  writeJson(INDEX_KEY, list);
}

export function regionByKey(key) {
  if (cache.has(key)) return cache.get(key);
  const p = parseRegionKey(key);
  const r = decodeRegion(readString(key), p?.dim ?? 'o');
  cache.set(key, r);
  return r;
}

export function regionAt(dimId, x, z) {
  const { rx, rz } = regionOf(x, z);
  const key = regionKey(dimId, rx, rz);
  const fresh = !cache.has(key) && readString(key) === undefined;
  let r = regionByKey(key);
  if (fresh) {
    r = newRegion(DIM_CODE[dimId] ?? 'o');
    cache.set(key, r);
    dirty.add(key);
    ensureIndexed(key);
  }
  return { key, region: r, rx, rz };
}

export function updateRegion(key, region) {
  cache.set(key, region);
  dirty.add(key);
  ensureIndexed(key);
}

// 出来事を、その場所の地域に反映する
export function regionEvent(dimId, loc, ev) {
  if (!isStoryDim(dimId) || !loc) return undefined;
  const { key, region } = regionAt(dimId, loc.x, loc.z);
  const next = applyEvent(region, ev);
  updateRegion(key, next);
  return next;
}

export function setRegionFlag(dimId, loc, flag, on = true) {
  const { key, region } = regionAt(dimId, loc.x, loc.z);
  updateRegion(key, setFlag(region, flag, on));
}

export function regionName(dimId, loc) {
  const { rx, rz } = regionOf(loc.x, loc.z);
  return placeName(seedNum(), DIM_CODE[dimId] ?? 'o', rx, rz);
}

export function flushRegions() {
  for (const key of dirty) {
    const r = cache.get(key);
    if (r) writeString(key, encodeRegion(r));
  }
  dirty.clear();
}

export function totals() {
  return totalsCache;
}

export function knownRegions() {
  return loadIndex().map(k => ({ key: k, ...parseRegionKey(k), region: regionByKey(k) }));
}

// 天喰いが暴れている数（地域ごと）
function kuiAwakeIn(dimCode, rx, rz) {
  const w = getWorld();
  let n = 0;
  for (const g of w.giants) {
    if (g.state !== 'awake' || (g.dim ?? 'o') !== dimCode) continue;
    const r = regionOf(g.x ?? 0, g.z ?? 0);
    if (Math.abs(r.rx - rx) <= 0 && Math.abs(r.rz - rz) <= 0) n++;
  }
  return n;
}

// 綱引きの計算（1分ごと）。地域が多いときは何ティックかに分けて計算する
function* simulate() {
  const story = getStory();
  if (!story.started) return;
  const night = isNight();
  const players = storyPlayers();
  const where = new Map();
  for (const p of players) {
    try {
      const { rx, rz } = regionOf(p.location.x, p.location.z);
      const k = regionKey(p.dimension.id, rx, rz);
      where.set(k, (where.get(k) ?? 0) + 1);
    } catch { /* 抜けた直後 */ }
  }
  let i = 0;
  for (const key of [...loadIndex()]) {
    const p = parseRegionKey(key);
    if (!p) continue;
    const next = stepRegion(regionByKey(key), {
      chapter: story.chapter, cycle: story.cycle, night, players: where.get(key) ?? 0,
      kuiAwake: kuiAwakeIn(p.dim, p.rx, p.rz),
    });
    updateRegion(key, next);
    if (++i % 40 === 0) yield;
  }
  // 5回に1回、隣の地域へにじませる（次元ごと）
  if (Math.floor(system.currentTick / 1200) % 5 === 0) {
    for (const d of ['o', 'n', 'e']) {
      const map = new Map();
      for (const key of loadIndex()) {
        const p = parseRegionKey(key);
        if (p?.dim === d) map.set(`${p.rx},${p.rz}`, regionByKey(key));
      }
      if (map.size < 2) continue;
      for (const [k, r] of diffuse(map)) {
        const [rx, rz] = k.split(',').map(Number);
        updateRegion(`tengai:rg_${d}_${rx}_${rz}`, r);
      }
      yield;
    }
  }
  totalsCache = worldTotals(loadIndex().map(regionByKey));
  flushRegions();
}

let simRunning = false;
function startSimulation() {
  if (simRunning) return;
  simRunning = true;
  system.runJob((function* () {
    try { yield* simulate(); } finally { simRunning = false; }
  })());
}

// 霧：いる地域でいちばん強い勢力の霧にする（接触地帯は特別な霧）
function fogIdFor(p) {
  const d = p.dimension.id;
  const { region } = regionAt(d, p.location.x, p.location.z);
  if (hasFlag(region, FLAG.CONTACT) && d !== THE_END) return 'tengai:fog_contact';
  if (d === NETHER && dominant(region) === 'han') return 'tengai:fog_freeze';
  return fogFor(region);
}

const lastFog = new Map();
function updateFogs() {
  const on = getStory().started && getSettings().fog;
  for (const p of world.getAllPlayers()) {
    try {
      const fog = p.fogSettings;
      const want = on && isStoryDim(p.dimension.id) ? fogIdFor(p) : undefined;
      const has = fog.getTags().includes(FOG_TAG);
      if (want && (!has || lastFog.get(p.id) !== want)) {
        if (has) fog.remove(FOG_TAG);
        fog.push(want, FOG_TAG);
        lastFog.set(p.id, want);
      } else if (!want && has) {
        fog.remove(FOG_TAG);
        lastFog.delete(p.id);
      }
    } catch { /* 霧が使えない環境でも遊べるようにする */ }
  }
}

// プレイヤーが初めて入った地域に印を付ける（地名の案内）
const visitedNotice = new Map();
function markVisits() {
  if (!getStory().started) return;
  for (const p of storyPlayers()) {
    try {
      const { key, region } = regionAt(p.dimension.id, p.location.x, p.location.z);
      if (visitedNotice.get(p.id) === key) continue;
      visitedNotice.set(p.id, key);
      if (hasFlag(region, FLAG.VISITED)) continue;
      updateRegion(key, setFlag(region, FLAG.VISITED));
      const s = shares(region);
      const top = dominant(region);
      const label = { omote: '§b表の連合', han: '§c反転軍', kui: '§7天喰い', balanced: '§e拮抗' }[top];
      p.sendMessage(`§8[${regionName(p.dimension.id, p.location)}]§r ${label}§r §8(${Math.round(s.han * 100)}%が反転)`);
    } catch { /* 次の回 */ }
  }
}

export function initWorldChange() {
  system.runInterval(startSimulation, 1200);
  system.runInterval(updateFogs, 40);
  system.runInterval(markVisits, 60);
  system.runInterval(flushRegions, 400);
  // 起動直後に一度だけ合計を作っておく
  system.runTimeout(() => { totalsCache = worldTotals(loadIndex().map(regionByKey)); }, 20);
}

export function _resetRegionsForTest() {
  cache.clear(); dirty.clear(); index = undefined; lastFog.clear(); visitedNotice.clear();
}
