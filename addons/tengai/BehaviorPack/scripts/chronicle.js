// 年代記：世界で起きた大きな出来事を、地名付きで残す（天蓋の書の「年代記」で読める）。
import { CHRONICLE_KEY, appendChronicle, chronicleLine } from './core/texts.js';
import { getStory, readJson, writeJson } from './store.js';
import { regionName } from './world_change.js';

// 出来事を聞く（v1.1.0：ranks.js が年代記の褒美を配る）
const listeners = [];
export function onChronicle(fn) { listeners.push(fn); }

export function chronicle(what, dimId, loc) {
  try {
    const place = dimId && loc ? regionName(dimId, loc) : '世界のどこか';
    const line = chronicleLine(getStory().cycle, place, what);
    writeJson(CHRONICLE_KEY, appendChronicle(readJson(CHRONICLE_KEY, []), line));
    for (const fn of listeners) try { fn(what, dimId, loc); } catch { /* 次へ */ }
    return line;
  } catch {
    return undefined;
  }
}

export function chronicleList() {
  const list = readJson(CHRONICLE_KEY, []);
  return Array.isArray(list) ? list : [];
}
