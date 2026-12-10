// 天蓋戦争の試験用：地形とエンティティを持つ小さな模擬ワールド（@minecraft/server の代わり）。
// 試験からは globalThis.__tengaiWorld で中身を操作する。
// 天蓋戦争の MOB は、生成した BehaviorPack/entities/*.json から種族・HP・イベントを読む
// （存在しないイベントを呼ぶと例外になるので、生成物とスクリプトのずれに気づける）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ENTITY_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../addons/tengai/BehaviorPack/entities');
const DEFS = new Map();
for (const f of fs.existsSync(ENTITY_DIR) ? fs.readdirSync(ENTITY_DIR) : []) {
  if (!f.endsWith('.json')) continue;
  const e = JSON.parse(fs.readFileSync(path.join(ENTITY_DIR, f), 'utf8'))['minecraft:entity'];
  DEFS.set(e.description.identifier, {
    families: e.components['minecraft:type_family']?.family ?? [],
    hp: e.components['minecraft:health']?.max ?? 20,
    events: e.events ?? {},
    groups: e.component_groups ?? {},
    props: e.description.properties ?? {},
  });
}
const VANILLA = {
  'minecraft:player': ['player', 'mob'], 'minecraft:villager_v2': ['villager', 'mob'], 'minecraft:enderman': ['enderman', 'monster', 'mob'],
  'minecraft:wither_skeleton': ['wither_skeleton', 'skeleton', 'monster', 'mob'], 'minecraft:iron_golem': ['irongolem', 'mob'],
  'minecraft:wither_skull': ['projectile'], 'minecraft:item': ['item'],
};

const T = {
  tick: 0,
  day: 0,
  time: 1000,
  blocks: new Map(),       // "dim|x,y,z" は使わず、地上だけ "x,y,z"。ほかの次元は "n:x,y,z" / "e:x,y,z"
  terrain: () => ({ id: 'minecraft:air' }),
  terrainFor: {},          // { 'minecraft:nether': (x,y,z) => ... }
  loaded: () => true,
  props: new Map(),
  intervals: [],
  timeouts: [],
  jobs: [],
  events: { startup: [], spawn: [], script: [] },
  sent: [],
  players: [],
  entities: [],
  particles: 0,
  particleIds: new Set(),
  fills: 0,
  errors: [],
};
globalThis.__tengaiWorld = T;

const PREFIX = { 'minecraft:overworld': '', 'minecraft:nether': 'n:', 'minecraft:the_end': 'e:' };
const key = (x, y, z, d = 'minecraft:overworld') => `${PREFIX[d]}${x},${y},${z}`;
function blockAt(x, y, z, d = 'minecraft:overworld') {
  const k = key(x, y, z, d);
  if (T.blocks.has(k)) return T.blocks.get(k);
  const fn = d === 'minecraft:overworld' ? T.terrain : T.terrainFor[d];
  return fn ? fn(x, y, z) : { id: 'minecraft:air' };
}
const isAir = id => id === 'minecraft:air';

class Block {
  constructor(dimension, x, y, z) { this.dimension = dimension; this.x = x; this.y = y; this.z = z; }
  get location() { return { x: this.x, y: this.y, z: this.z }; }
  get typeId() { return blockAt(this.x, this.y, this.z, this.dimension.id).id; }
  get permutation() { const b = blockAt(this.x, this.y, this.z, this.dimension.id); return { getAllStates: () => ({ ...(b.states ?? {}) }), type: { id: b.id } }; }
  below(n = 1) { return this.y - n < -64 ? undefined : new Block(this.dimension, this.x, this.y - n, this.z); }
  above(n = 1) { return this.y + n > 319 ? undefined : new Block(this.dimension, this.x, this.y + n, this.z); }
  get isAir() { return isAir(this.typeId); }
  setType(id) { T.blocks.set(key(this.x, this.y, this.z, this.dimension.id), { id: id.includes(':') ? id : `minecraft:${id}` }); }
  center() { return { x: this.x + 0.5, y: this.y + 0.5, z: this.z + 0.5 }; }
  get isLiquid() { return /water|lava/.test(this.typeId); }
  getComponent() { return undefined; }
  getItemStack(n = 1) { return new ItemStack(this.typeId, n); }
  setPermutation(p) { T.blocks.set(key(this.x, this.y, this.z, this.dimension.id), { id: p.id ?? p.type?.id, states: p.states }); }
}

let nextId = 1;
class Entity {
  constructor(typeId, dimension, loc) {
    this.id = String(nextId++);
    this.typeId = typeId;
    this.dimension = dimension;
    this.location = { ...loc };
    this.valid = true;
    this.tags = new Set();
    this.props = new Map();
    this.dyn = new Map();
    this.nameTag = '';
    this.triggered = [];
    this.fire = 0;
    const def = DEFS.get(typeId);
    this.def = def;
    this.families = new Set(def?.families ?? VANILLA[typeId] ?? []);
    this.hp = { max: def?.hp ?? 20, cur: def?.hp ?? 20 };
    for (const [k, p] of Object.entries(def?.props ?? {})) this.props.set(k, p.default);
  }
  get isValid() { return this.valid; }
  isValidCheck() { if (!this.valid) throw new Error('InvalidEntityError'); }
  addTag(t) { this.tags.add(t); return true; }
  hasTag(t) { return this.tags.has(t); }
  getTags() { return [...this.tags]; }
  triggerEvent(ev) {
    this.isValidCheck();
    if (this.def && !this.def.events[ev]) throw new Error(`${this.typeId} に ${ev} がない`);
    this.triggered.push(ev);
    // 統合版と同じく、グループの type_family は元の種族を「上書き」する（足し算ではない）
    this.activeGroups ??= [];
    const base = this.def?.families;
    for (const g of this.def?.events[ev]?.remove?.component_groups ?? []) this.activeGroups = this.activeGroups.filter(x => x !== g);
    for (const g of this.def?.events[ev]?.add?.component_groups ?? []) {
      const grp = this.def.groups[g] ?? {};
      if (grp['minecraft:health']) { this.hp.max = grp['minecraft:health'].max; this.hp.cur = this.hp.max; }
      this.activeGroups = [...this.activeGroups.filter(x => x !== g), g];
    }
    const top = [...this.activeGroups].reverse().find(g => this.def.groups[g]?.['minecraft:type_family']);
    if (top) this.families = new Set(this.def.groups[top]['minecraft:type_family'].family);
    else if (base) this.families = new Set(base);
  }
  setProperty(k, v) {
    this.isValidCheck();
    const p = this.def?.props?.[k];
    if (!p) throw new Error(`${this.typeId} に ${k} がない`);
    if (p.type === 'int' && (v < p.range[0] || v > p.range[1] || !Number.isInteger(v))) throw new Error(`${k}=${v} は範囲外`);
    this.props.set(k, v);
  }
  getProperty(k) { return this.props.get(k); }
  getComponent(id) {
    if (id === 'minecraft:health' || id === 'health') {
      const self = this;
      return { get currentValue() { return self.hp.cur; }, get effectiveMax() { return self.hp.max; }, setCurrentValue(v) { self.hp.cur = Math.max(0, Math.min(self.hp.max, v)); if (self.hp.cur <= 0) self.die(); return true; } };
    }
    if (id === 'minecraft:type_family' || id === 'type_family') {
      return { hasTypeFamily: f => this.families.has(f), getTypeFamilies: () => [...this.families] };
    }
    return undefined;
  }
  teleport(loc, opts = {}) { this.isValidCheck(); this.location = { ...loc }; if (opts.dimension) this.dimension = opts.dimension; }
  applyDamage(n, opts = {}) {
    this.isValidCheck();
    this.hp.cur -= n;
    for (const fn of T.events.entityHurt ?? []) fn({ hurtEntity: this, damage: n, damageSource: { cause: opts.cause ?? 'none', damagingEntity: opts.damagingEntity } });
    if (this.hp.cur <= 0) this.die(opts);
    return true;
  }
  die(opts = {}) {
    if (!this.valid) return;
    this.valid = false;
    T.entities = T.entities.filter(e => e !== this);
    for (const { fn, opts: o } of T.events.entityDieOpts ?? []) {
      if (o?.entityTypes && !o.entityTypes.includes(this.typeId)) continue;
      fn({ deadEntity: this, damageSource: { cause: opts.cause ?? 'none', damagingEntity: opts.damagingEntity } });
    }
  }
  applyKnockback() { this.isValidCheck(); }
  applyImpulse() { this.isValidCheck(); }
  playAnimation(id) { this.isValidCheck(); (T.animations ??= []).push([this.typeId, id]); }
  setOnFire(s) { this.fire = s; return true; }
  addEffect() {}
  remove() { this.valid = false; T.entities = T.entities.filter(e => e !== this); }
  kill() { this.die(); return true; }
  getViewDirection() { return { x: 0, y: 0, z: 1 }; }
  getDynamicProperty(k) { return this.dyn.get(k); }
  setDynamicProperty(k, v) { this.dyn.set(k, v); }
  get isFalling() { return false; }
  get isOnGround() { return true; }
}

function matchEntity(e, o = {}) {
  if (o.type && e.typeId !== o.type) return false;
  if (o.families && !o.families.every(f => e.families.has(f))) return false;
  if (o.excludeFamilies && o.excludeFamilies.some(f => e.families.has(f))) return false;
  if (o.tags && !o.tags.every(t => e.tags.has(t))) return false;
  if (o.location && o.maxDistance !== undefined) {
    const d = Math.hypot(e.location.x - o.location.x, e.location.y - o.location.y, e.location.z - o.location.z);
    if (d > o.maxDistance) return false;
  }
  return true;
}

class Dimension {
  constructor(id) { this.id = id; }
  isChunkLoaded(loc) { return T.loaded(Math.floor(loc.x / 16), Math.floor(loc.z / 16), this.id); }
  checkLoaded(x, z) { if (!T.loaded(Math.floor(x / 16), Math.floor(z / 16), this.id)) throw new Error('LocationInUnloadedChunkError'); }
  getTopmostBlock({ x, z }) {
    x = Math.floor(x); z = Math.floor(z);
    this.checkLoaded(x, z);
    for (let y = 319; y >= -64; y--) if (!isAir(blockAt(x, y, z, this.id).id)) return new Block(this, x, y, z);
    return undefined;
  }
  getBlockBelow(loc, opts = {}) {
    const x = Math.floor(loc.x), z = Math.floor(loc.z);
    this.checkLoaded(x, z);
    const max = opts.maxDistance ?? 400;
    for (let y = Math.floor(loc.y) - 1; y >= Math.floor(loc.y) - max && y >= -64; y--) {
      if (!isAir(blockAt(x, y, z, this.id).id)) return new Block(this, x, y, z);
    }
    return undefined;
  }
  getBlock(loc) { this.checkLoaded(loc.x, loc.z); return new Block(this, Math.floor(loc.x), Math.floor(loc.y), Math.floor(loc.z)); }
  setBlockPermutation(loc, perm) {
    this.checkLoaded(loc.x, loc.z);
    if (loc.y > 319 || loc.y < -64) throw new Error('out of world');
    T.blocks.set(key(loc.x, loc.y, loc.z, this.id), { id: perm.id, states: perm.states });
  }
  fillBlocks(volume, block, opts = {}) {
    const { from, to } = volume;
    const n0 = (Math.abs(to.x - from.x) + 1) * (Math.abs(to.y - from.y) + 1) * (Math.abs(to.z - from.z) + 1);
    if (n0 > 32768) throw new Error('fillBlocks: too many blocks');
    this.checkLoaded(from.x, from.z);
    this.checkLoaded(to.x, to.z);
    const ex = new Set(opts.blockFilter?.excludeTypes ?? []);
    for (let x = Math.min(from.x, to.x); x <= Math.max(from.x, to.x); x++)
      for (let y = Math.max(-64, Math.min(from.y, to.y)); y <= Math.min(319, Math.max(from.y, to.y)); y++)
        for (let z = Math.min(from.z, to.z); z <= Math.max(from.z, to.z); z++) {
          if (ex.size && ex.has(blockAt(x, y, z, this.id).id)) continue;
          T.blocks.set(key(x, y, z, this.id), { id: typeof block === 'string' ? block : block.id, states: block.states });
        }
    T.fills++;
  }
  spawnItem() {}
  spawnEntity(id, loc, opts = {}) {
    this.checkLoaded(loc.x, loc.z);
    if (!DEFS.has(id) && !VANILLA[id]) throw new Error(`知らない MOB ${id}`);
    const e = new Entity(id, this, loc);
    T.entities.push(e);
    if (opts.spawnEvent) e.triggerEvent(opts.spawnEvent);
    return e;
  }
  getEntities(o = {}) { return [...T.entities, ...T.players].filter(e => e.dimension === this && matchEntity(e, o)); }
  getPlayers(o = {}) { return T.players.filter(p => p.dimension === this && matchEntity(p, o)); }
  spawnParticle(id) { T.particles++; T.particleIds.add(id); }
  createExplosion() { return true; }
  runCommand() { return { successCount: 1 }; }
}

const dims = {
  'minecraft:overworld': new Dimension('minecraft:overworld'),
  'minecraft:nether': new Dimension('minecraft:nether'),
  'minecraft:the_end': new Dimension('minecraft:the_end'),
};
T.dims = dims;

export class BlockVolume { constructor(from, to) { this.from = from; this.to = to; } }
export class MolangVariableMap {
  constructor() { this.vars = new Map(); }
  setColorRGB(k, c) { this.vars.set(k, c); }
  setColorRGBA(k, c) { this.vars.set(k, c); }
  setFloat(k, v) { this.vars.set(k, v); }
  setVector3(k, v) { this.vars.set(k, v); }
}
export class ItemStack { constructor(typeId, amount = 1) { this.typeId = typeId; this.amount = amount; } }
export const PlayerPermissionLevel = { Visitor: 0, Member: 1, Operator: 2, Custom: 3 };
export const BlockPermutation = {
  resolve(id, states) {
    if (!/^(minecraft|tengai):[a-z0-9_]+$/.test(id)) throw new Error(`bad id ${id}`);
    return { id, states: states ? { ...states } : undefined };
  },
};
export const EntityTypes = { get: id => (T.hakkai && id.startsWith('hakkai:') ? { id } : undefined) };

// world.afterEvents.xxx.subscribe(fn, opts) を全部記録する（名前は自由）
function signals(store) {
  return new Proxy({}, {
    get(_, name) {
      return {
        subscribe(fn, opts) {
          const k = name === 'playerSpawn' ? 'spawn' : name === 'scriptEventReceive' ? 'script' : name;
          (store[k] ??= []).push(fn);
          if (name === 'entityDie') (store.entityDieOpts ??= []).push({ fn, opts });
          return fn;
        },
        unsubscribe() {},
      };
    },
  });
}

export const world = {
  get seed() { return '4242'; },
  getDay: () => T.day,
  getTimeOfDay: () => T.time,
  getDimension: id => dims[id],
  getAllPlayers: () => T.players,
  getPlayers: () => T.players,
  getEntity: id => T.entities.find(e => e.id === id),
  getDynamicProperty: k => T.props.get(k),
  setDynamicProperty: (k, v) => { if (v === undefined) T.props.delete(k); else T.props.set(k, v); },
  getDynamicPropertyIds: () => [...T.props.keys()],
  afterEvents: signals(T.events),
  beforeEvents: signals(T.events),
};

export const system = {
  get currentTick() { return T.tick; },
  runInterval(fn, every = 1) { T.intervals.push({ fn, every }); return T.intervals.length; },
  runTimeout(fn, delay = 1) { T.timeouts.push({ fn, at: T.tick + delay }); return T.timeouts.length; },
  run(fn) { T.timeouts.push({ fn, at: T.tick + 1 }); return T.timeouts.length; },
  runJob(gen) { T.jobs.push(gen); return T.jobs.length; },
  clearRun() {},
  sendScriptEvent(id, message) { T.sent.push([id, message]); },
  beforeEvents: { startup: { subscribe: fn => T.events.startup.push(fn) } },
  afterEvents: signals(T.events),
};

function guard(fn) {
  try { fn(); } catch (err) { T.errors.push(err); }
}

// 時間を進める。runJob は1ティックに steps 回だけ進める。時刻（T.time）も進む
export function advance(ticks, steps = 5000) {
  for (let i = 0; i < ticks; i++) {
    T.tick++;
    if (T.clock) {
      T.time = (T.time + 1) % 24000;
      if (T.time === 0) T.day++;
    }
    const due = T.timeouts.filter(t => t.at <= T.tick);
    T.timeouts = T.timeouts.filter(t => t.at > T.tick);
    for (const t of due) guard(t.fn);
    for (const it of T.intervals) if (T.tick % it.every === 0) guard(it.fn);
    for (let s = 0; s < steps && T.jobs.length; s++) {
      let r;
      try { r = T.jobs[0].next(); } catch (err) { T.errors.push(err); r = { done: true }; }
      if (r.done) T.jobs.shift();
    }
  }
}
T.advance = advance;

export function makePlayer(name, location, dimId = 'minecraft:overworld') {
  const fog = [];
  const p = new Entity('minecraft:player', dims[dimId], location);
  T.entities = T.entities.filter(e => e !== p);
  Object.assign(p, {
    name,
    playerPermissionLevel: PlayerPermissionLevel.Operator,
    selectedSlotIndex: 0,
    messages: [], titles: [], sounds: [], items: [],
    fogSettings: {
      getTags: () => fog.map(f => f.tag),
      push: (id, tag) => { fog.push({ id, tag }); return fog.length; },
      remove: tag => { const n = fog.length; for (let i = fog.length - 1; i >= 0; i--) if (fog[i].tag === tag) fog.splice(i, 1); return n !== fog.length; },
      stack: fog,
    },
    onScreenDisplay: { setTitle: (t, o) => p.titles.push([t, o]) },
    playSound: id => p.sounds.push(id),
    sendMessage: m => p.messages.push(String(m)),
  });
  const baseGet = p.getComponent.bind(p);
  p.getComponent = id => {
    if (id === 'minecraft:inventory' || id === 'inventory') {
      return {
        container: {
          addItem: it => { p.items.push(it); return undefined; },
          getItem: i => p.items[i],
          setItem: (i, it) => { if (it === undefined) p.items.splice(i, 1); else p.items[i] = it; },
        },
      };
    }
    return baseGet(id);
  };
  p.getDynamicProperty = k => p.dyn.get(k);
  p.setDynamicProperty = (k, v) => p.dyn.set(k, v);
  return p;
}
T.makePlayer = makePlayer;
