// ワールドへの保存（動的プロパティ）。値は天蓋戦争だけのもので、八界風記とは分かれている。
import { world } from '@minecraft/server';
import { SETTINGS_KEY, normalizeSettings } from './core/settings.js';
import { STORY_KEY, normalizeStory } from './core/story_core.js';

export function readJson(key, fallback) {
  try {
    const raw = world.getDynamicProperty(key);
    return typeof raw === 'string' ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key, value) {
  try {
    world.setDynamicProperty(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn(`[天蓋戦争] 保存できませんでした ${key}: ${String(err)}`);
    return false;
  }
}

export function readString(key) {
  try {
    const v = world.getDynamicProperty(key);
    return typeof v === 'string' ? v : undefined;
  } catch {
    return undefined;
  }
}

export function writeString(key, value) {
  try {
    world.setDynamicProperty(key, value);
    return true;
  } catch {
    return false;
  }
}

let settingsCache;
export function getSettings() {
  settingsCache ??= normalizeSettings(readJson(SETTINGS_KEY, {}));
  return settingsCache;
}
export function saveSettings(next) {
  settingsCache = normalizeSettings(next);
  writeJson(SETTINGS_KEY, settingsCache);
  return settingsCache;
}

let storyCache;
export function getStory() {
  storyCache ??= normalizeStory(readJson(STORY_KEY, {}));
  return storyCache;
}
export function saveStory(next) {
  storyCache = normalizeStory(next);
  writeJson(STORY_KEY, storyCache);
  return storyCache;
}
