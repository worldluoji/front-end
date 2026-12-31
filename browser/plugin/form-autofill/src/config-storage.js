/**
 * 配置存储（localStorage）
 */

import { normalizeConfig } from './config.js';

export { normalizeConfig };

export const STORAGE_KEY = 'form_autofill_config_v3';

/**
 * JSON.stringify 的 replacer：把 RegExp 序列化为 `/source/flags` 字符串，
 * 读取时由 normalizeConfig 再解析回 RegExp（否则会退化成 `{}`）。
 */
function configJsonReplacer(key, value) {
  if (value instanceof RegExp) return value.toString();
  return value;
}
export const PROFILE_STORAGE_KEY = 'form_autofill_active_profiles';

function hasLocalStorage() {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function readProfileMap() {
  if (!hasLocalStorage()) return {};
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeProfileMap(map) {
  if (!hasLocalStorage()) return;
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

/**
 * 从 localStorage 加载保存的配置（不含 window override）
 * @returns {object|null}
 */
export function loadStoredConfig() {
  if (!hasLocalStorage()) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn('[自动填充] 读取配置失败：', e);
    return null;
  }
}

/**
 * 保存配置到 localStorage
 * @param {object} config
 * @returns {boolean} 是否保存成功
 */
export function saveStoredConfig(config) {
  if (!hasLocalStorage()) return false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config, configJsonReplacer));
    return true;
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn('[自动填充] 保存配置失败：', e);
    return false;
  }
}

export function clearStoredConfig() {
  if (!hasLocalStorage()) return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

function pageIdKey(pageConfig) {
  return typeof pageConfig?.id === 'string' && pageConfig.id ? pageConfig.id : null;
}

/**
 * 读取某个 page config 当前激活的 profile 名称
 * @param {object} pageConfig
 * @returns {string|null} 找不到匹配 profile 时返回 null
 */
export function getActiveProfile(pageConfig) {
  if (!pageConfig || !pageConfig.profiles) return null;
  const keys = Object.keys(pageConfig.profiles);
  if (keys.length === 0) return null;

  const map = readProfileMap();
  const idKey = pageIdKey(pageConfig);
  const nameKey = pageConfig.name;
  let stored = idKey && Object.prototype.hasOwnProperty.call(map, idKey)
    ? map[idKey]
    : undefined;

  // 兼容旧版按页面 name 存的激活态：首次读到且有效时迁移到稳定 page id
  if (
    stored === undefined &&
    nameKey &&
    Object.prototype.hasOwnProperty.call(map, nameKey)
  ) {
    stored = map[nameKey];
    if (idKey && stored && pageConfig.profiles[stored]) {
      map[idKey] = stored;
      delete map[nameKey];
      writeProfileMap(map);
    }
  }

  if (stored && pageConfig.profiles[stored]) return stored;

  if (pageConfig.profiles.default) return 'default';
  return keys[0];
}

/**
 * 设置某个 page config 当前激活的 profile
 * @param {object} pageConfig
 * @param {string} profileName
 * @returns {boolean} 是否成功
 */
export function setActiveProfile(pageConfig, profileName) {
  if (!pageConfig || !pageConfig.profiles) return false;
  if (!pageConfig.profiles[profileName]) return false;
  const map = readProfileMap();
  const idKey = pageIdKey(pageConfig);
  const key = idKey || pageConfig.name;
  map[key] = profileName;
  // 写入新 id key 时清理同页面的旧 name key
  if (idKey && pageConfig.name && idKey !== pageConfig.name) {
    delete map[pageConfig.name];
  }
  writeProfileMap(map);
  return true;
}

/**
 * 列出 page config 下所有 profile 名称（按对象 key 顺序）
 * @param {object} pageConfig
 * @returns {string[]}
 */
export function listProfiles(pageConfig) {
  if (!pageConfig || !pageConfig.profiles) return [];
  return Object.keys(pageConfig.profiles);
}

/**
 * 导出为 JSON 字符串
 */
export function exportConfigJson(config) {
  return JSON.stringify(config, configJsonReplacer, 2);
}

/**
 * 从 JSON 字符串导入
 */
export function importConfigJson(json) {
  const parsed = JSON.parse(json);
  return normalizeConfig(parsed);
}
