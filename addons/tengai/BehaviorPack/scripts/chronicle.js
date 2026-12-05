// 年代記：世界で起きた大きな出来事を、地名付きで残す（天蓋の書の「年代記」で読める）。
import { CHRONICLE_KEY, appendChronicle, chronicleLine } from './core/texts.js';
import { getStory, readJson, writeJson } from './store.js';
import { regionName } from './world_change.js';

export function chronicle(what, dimId, loc) {
  try {
    const place = dimId && loc ? regionName(dimId, loc) : '世界のどこか';
    const line = chronicleLine(getStory().cycle, place, what);
    writeJson(CHRONICLE_KEY, appendChronicle(readJson(CHRONICLE_KEY, []), line));
    return line;
  } catch {
    return undefined;
  }
}

export function chronicleList() {
  const list = readJson(CHRONICLE_KEY, []);
  return Array.isArray(list) ? list : [];
}
