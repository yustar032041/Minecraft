// 天蓋戦争の設定（ゲームの API を使わない純粋な関数）。
// 保存は store.js が行い、ここでは値の正規化と表示名だけを扱う。

export const SETTINGS_KEY = 'tengai:settings';

export const SCALES = Object.freeze(['standard', 'large', 'max']);
export const SCALE_LABELS = Object.freeze(['標準', '大', '最大']);
// 裏界を作る範囲（プレイヤーを中心にしたチャンクの半径）
export const SCALE_RADIUS = Object.freeze({ standard: 4, large: 6, max: 8 });

export const PROTECTS = Object.freeze(['none', 'ward', 'placed']);
export const PROTECT_LABELS = Object.freeze(['足さない（結界石・楔・灯・天柱の跡の守りはいつでも効く）', '結界の周り（v1.0.0 からいつでも効くので、上と同じ）', '置いたブロックも壊れない']);

export const LINKS = Object.freeze(['deep', 'light']);
export const LINK_LABELS = Object.freeze(['深い（大門の防衛戦まで）', '浅い（味方として加わるだけ）']);

// v1.5.1：「空の裏界を常に出す」と、その裂け目の多さの設定はなくした（裏界は落ちてくるときだけ現れる）。
// 前の版で保存された mirror / rifts は読み込むときに捨てる。

export const DEFAULTS = Object.freeze({
  startDay: 3,      // 物語が始まる日（3日目）
  scale: 'max',     // 規模
  protect: 'none',  // 地形破壊の守り（全てを破壊しつくす終末世界）
  link: 'deep',     // 八界風記との連動の深さ
  fog: true,        // 裏界の霧
});

const pick = (list, value, fallback) => (list.includes(value) ? value : fallback);

export function normalizeSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const day = Math.round(Number(s.startDay));
  return {
    startDay: Number.isFinite(day) ? Math.min(30, Math.max(1, day)) : DEFAULTS.startDay,
    scale: pick(SCALES, s.scale, DEFAULTS.scale),
    protect: pick(PROTECTS, s.protect, DEFAULTS.protect),
    link: pick(LINKS, s.link, DEFAULTS.link),
    fog: typeof s.fog === 'boolean' ? s.fog : DEFAULTS.fog,
  };
}

// 設定画面の入力値（並び順は menu.js と同じ）を設定に戻す
export function settingsFromForm(values, previous) {
  const v = Array.isArray(values) ? values : [];
  const prev = normalizeSettings(previous);
  const at = (i, list, key) => (Number.isInteger(v[i]) && list[v[i]] !== undefined ? list[v[i]] : prev[key]);
  return normalizeSettings({
    startDay: typeof v[0] === 'number' ? v[0] : prev.startDay,
    scale: at(1, SCALES, 'scale'),
    protect: at(2, PROTECTS, 'protect'),
    link: at(3, LINKS, 'link'),
    fog: typeof v[4] === 'boolean' ? v[4] : prev.fog,
  });
}
