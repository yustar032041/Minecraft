// 天蓋戦争の試験用：地形を持つ小さな模擬ワールド（@minecraft/server の代わり）。
// 試験からは globalThis.__tengaiWorld で中身を操作する。
const T = {
  tick: 0,
  day: 0,
  blocks: new Map(),       // "x,y,z" -> { id, states }
  terrain: () => ({ id: 'minecraft:air' }),
  loaded: () => true,
  props: new Map(),
  intervals: [],
  timeouts: [],
  jobs: [],
  events: { startup: [], spawn: [], script: [] },
  sent: [],
  players: [],
  fills: 0,
};
globalThis.__tengaiWorld = T;

const key = (x, y, z) => `${x},${y},${z}`;
function blockAt(x, y, z) {
  const k = key(x, y, z);
  return T.blocks.has(k) ? T.blocks.get(k) : T.terrain(x, y, z);
}
const isAir = id => id === 'minecraft:air';

class Block {
  constructor(dimension, x, y, z) { this.dimension = dimension; this.x = x; this.y = y; this.z = z; }
  get location() { return { x: this.x, y: this.y, z: this.z }; }
  get typeId() { return blockAt(this.x, this.y, this.z).id; }
  get permutation() { const b = blockAt(this.x, this.y, this.z); return { getAllStates: () => ({ ...(b.states ?? {}) }), type: { id: b.id } }; }
  below() { return this.y <= -64 ? undefined : new Block(this.dimension, this.x, this.y - 1, this.z); }
  isAir() { return isAir(this.typeId); }
}

class Dimension {
  constructor(id) { this.id = id; }
  isChunkLoaded(loc) { return T.loaded(Math.floor(loc.x / 16), Math.floor(loc.z / 16)); }
  checkLoaded(x, z) { if (!T.loaded(Math.floor(x / 16), Math.floor(z / 16))) throw new Error('LocationInUnloadedChunkError'); }
  getTopmostBlock({ x, z }) {
    x = Math.floor(x); z = Math.floor(z);
    this.checkLoaded(x, z);
    for (let y = 319; y >= -64; y--) if (!isAir(blockAt(x, y, z).id)) return new Block(this, x, y, z);
    return undefined;
  }
  getBlockBelow(loc, opts = {}) {
    const x = Math.floor(loc.x), z = Math.floor(loc.z);
    this.checkLoaded(x, z);
    const max = opts.maxDistance ?? 400;
    for (let y = Math.floor(loc.y) - 1; y >= Math.floor(loc.y) - max && y >= -64; y--) {
      if (!isAir(blockAt(x, y, z).id)) return new Block(this, x, y, z);
    }
    return undefined;
  }
  getBlock(loc) { return new Block(this, Math.floor(loc.x), Math.floor(loc.y), Math.floor(loc.z)); }
  setBlockPermutation(loc, perm) {
    this.checkLoaded(loc.x, loc.z);
    if (loc.y > 319 || loc.y < -64) throw new Error('out of world');
    T.blocks.set(key(loc.x, loc.y, loc.z), { id: perm.id, states: perm.states });
  }
  fillBlocks(volume, block) {
    const { from, to } = volume;
    let n = 0;
    for (let x = Math.min(from.x, to.x); x <= Math.max(from.x, to.x); x++)
      for (let y = Math.min(from.y, to.y); y <= Math.max(from.y, to.y); y++)
        for (let z = Math.min(from.z, to.z); z <= Math.max(from.z, to.z); z++) {
          T.blocks.set(key(x, y, z), { id: typeof block === 'string' ? block : block.id });
          n++;
        }
    if (n > 32768) throw new Error('fillBlocks: too many blocks');
    T.fills++;
  }
  spawnItem() {}
}

const dims = { 'minecraft:overworld': new Dimension('minecraft:overworld') };

export class BlockVolume { constructor(from, to) { this.from = from; this.to = to; } }
export class ItemStack { constructor(typeId, amount = 1) { this.typeId = typeId; this.amount = amount; } }
export const PlayerPermissionLevel = { Visitor: 0, Member: 1, Operator: 2, Custom: 3 };
export const BlockPermutation = {
  resolve(id, states) {
    if (!/^minecraft:[a-z0-9_]+$/.test(id)) throw new Error(`bad id ${id}`);
    return { id, states: states ? { ...states } : undefined };
  },
};
export const EntityTypes = { get: id => (T.hakkai && id.startsWith('hakkai:') ? { id } : undefined) };

export const world = {
  get seed() { return '4242'; },
  getDay: () => T.day,
  getDimension: id => dims[id],
  getAllPlayers: () => T.players,
  getPlayers: () => T.players,
  getDynamicProperty: k => T.props.get(k),
  setDynamicProperty: (k, v) => { if (v === undefined) T.props.delete(k); else T.props.set(k, v); },
  getDynamicPropertyIds: () => [...T.props.keys()],
  afterEvents: { playerSpawn: { subscribe: fn => T.events.spawn.push(fn) } },
};

export const system = {
  get currentTick() { return T.tick; },
  runInterval(fn, every = 1) { T.intervals.push({ fn, every }); return T.intervals.length; },
  runTimeout(fn, delay = 1) { T.timeouts.push({ fn, at: T.tick + delay }); return T.timeouts.length; },
  run(fn) { T.timeouts.push({ fn, at: T.tick + 1 }); return T.timeouts.length; },
  runJob(gen) { T.jobs.push(gen); return T.jobs.length; },
  sendScriptEvent(id, message) { T.sent.push([id, message]); },
  beforeEvents: { startup: { subscribe: fn => T.events.startup.push(fn) } },
  afterEvents: { scriptEventReceive: { subscribe: fn => T.events.script.push(fn) } },
};

// 時間を進める。runJob は1ティックに steps 回だけ進める
export function advance(ticks, steps = 5000) {
  for (let i = 0; i < ticks; i++) {
    T.tick++;
    const due = T.timeouts.filter(t => t.at <= T.tick);
    T.timeouts = T.timeouts.filter(t => t.at > T.tick);
    for (const t of due) t.fn();
    for (const it of T.intervals) if (T.tick % it.every === 0) it.fn();
    for (let s = 0; s < steps && T.jobs.length; s++) {
      const r = T.jobs[0].next();
      if (r.done) T.jobs.shift();
    }
  }
}
T.advance = advance;

export function makePlayer(name, location) {
  const fog = [];
  const p = {
    typeId: 'minecraft:player', name, location, dimension: dims['minecraft:overworld'],
    playerPermissionLevel: PlayerPermissionLevel.Operator,
    messages: [], titles: [], sounds: [], props: new Map(), items: [],
    fogSettings: {
      getTags: () => fog.map(f => f.tag),
      push: (id, tag) => { fog.push({ id, tag }); return fog.length; },
      remove: tag => { const n = fog.length; for (let i = fog.length - 1; i >= 0; i--) if (fog[i].tag === tag) fog.splice(i, 1); return n !== fog.length; },
      stack: fog,
    },
    onScreenDisplay: { setTitle: (t, o) => p.titles.push([t, o]) },
    playSound: id => p.sounds.push(id),
    sendMessage: m => p.messages.push(String(m)),
    getDynamicProperty: k => p.props.get(k),
    setDynamicProperty: (k, v) => p.props.set(k, v),
    getComponent: () => ({ container: { addItem: it => { p.items.push(it); return undefined; } } }),
  };
  return p;
}
T.makePlayer = makePlayer;
