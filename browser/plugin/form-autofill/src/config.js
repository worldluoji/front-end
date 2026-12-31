/**
 * 默认配置 + 用户覆盖逻辑
 */

import { normalizeShortcut } from './shortcuts.js';
import { parseUrlPattern } from './matchers.js';

/**
 * @typedef {Object} FieldConfig
 * @property {string} selector
 * @property {*} value
 * @property {string} [type] - input|select|checkbox|radio|switch|slider|...
 *
 * @typedef {Object} ProfileConfig
 * @property {FieldConfig[]} fields
 *
 * @typedef {Object} PageConfig
 * @property {string} [id] - 稳定页面 ID（用于隔离 active profile；旧配置自动派生）
 * @property {string} name
 * @property {string|RegExp} urlPattern
 * @property {FieldConfig[]} [fields] - 旧写法，自动归一为 profiles.default.fields
 * @property {Object<string, ProfileConfig>} [profiles] - 多套数据 profile，循环切换
 *
 * @typedef {Object} RuntimeConfig
 * @property {boolean} AUTO_FILL_ON_LOAD
 * @property {boolean} SHOW_FLOATING_BUTTON
 * @property {{ key: string, code?: string, ctrl: boolean, alt: boolean, shift: boolean, meta: boolean }} SHORTCUT
 * @property {{ key: string, code?: string, ctrl: boolean, alt: boolean, shift: boolean, meta: boolean }} SHORTCUT_PROFILE_SWITCH
 * @property {{ key: string, code?: string, ctrl: boolean, alt: boolean, shift: boolean, meta: boolean }} SHORTCUT_OPEN_CONFIG
 * @property {PageConfig[]} PAGE_CONFIGS
 */

/**
 * 旧版本的默认快捷键（均带 Meta/Win，容易被系统拦截）。
 * 老配置会在加载时自动迁移到新默认值；新录制的同组合带 code 字段，不会被误迁移。
 */
export const LEGACY_DEFAULT_SHORTCUTS = {
  SHORTCUT: {
    key: 'O',
    ctrl: false,
    alt: false,
    shift: true,
    meta: true,
  },
  SHORTCUT_PROFILE_SWITCH: {
    key: 'P',
    ctrl: false,
    alt: false,
    shift: true,
    meta: true,
  },
};

export const DEFAULT_CONFIG = {
  AUTO_FILL_ON_LOAD: false,
  SHOW_FLOATING_BUTTON: true,
  SHORTCUT: {
    key: 'O',
    code: 'KeyO',
    ctrl: false,
    alt: true,
    shift: true,
    meta: false,
  },
  SHORTCUT_PROFILE_SWITCH: {
    key: 'P',
    code: 'KeyP',
    ctrl: false,
    alt: true,
    shift: true,
    meta: false,
  },
  SHORTCUT_OPEN_CONFIG: {
    key: 'K',
    code: 'KeyK',
    ctrl: false,
    alt: true,
    shift: true,
    meta: false,
  },
  PAGE_CONFIGS: [
    {
      id: 'example-user-profile',
      name: '用户信息页（示例）',
      urlPattern: /\/user\/(profile|edit)/,
      profiles: {
        default: {
          fields: [
            { selector: '#userid', value: '123456', type: 'input' },
            { selector: "input[name='username']", value: '张三', type: 'input' },
            { selector: '.department-select .el-input__inner', value: 'tech', type: 'select' },
          ],
        },
      },
    },
    {
      id: 'example-order-apply',
      name: '订单申请页（示例）',
      urlPattern: '/order/apply',
      profiles: {
        default: {
          fields: [
            { selector: '#orderId', value: 'ORD-2025001', type: 'input' },
            { selector: "input[name='quantity']", value: '10', type: 'input' },
            { selector: '#agreeTerms', value: true, type: 'checkbox' },
          ],
        },
      },
    },
  ],
};

function normalizeField(f) {
  let t = typeof f?.type === 'string' ? f.type : 'input';
  // 兼容旧版 type：v3.1 之前有 checkbox-group / radio-group，已合并到单 type
  if (t === 'checkbox-group') t = 'checkbox';
  if (t === 'radio-group') t = 'radio';
  const result = {
    selector: typeof f?.selector === 'string' ? f.selector : '',
    value: f?.value ?? '',
    type: t,
  };
  // 可选：并行组名（同名字段并发填充；空串视为未分组）
  if (typeof f?.parallelGroup === 'string') {
    const trimmed = f.parallelGroup.trim();
    if (trimmed) result.parallelGroup = trimmed;
  }
  // 可选：label 文本兜底（selector 找不到元素时按表单 label 定位）
  if (typeof f?.labelText === 'string') {
    const trimmed = f.labelText.trim();
    if (trimmed) result.labelText = trimmed;
  }
  return result;
}

function normalizeProfile(prof) {
  if (!prof || typeof prof !== 'object') return { fields: [] };
  return {
    fields: Array.isArray(prof.fields) ? prof.fields.map(normalizeField) : [],
  };
}

function normalizeUrlPattern(pattern) {
  if (pattern instanceof RegExp) return pattern;
  if (typeof pattern === 'string') {
    const trimmed = pattern.trim();
    if (!trimmed) return '';
    return parseUrlPattern(trimmed) || trimmed;
  }
  return '';
}

function urlPatternToString(value) {
  if (value instanceof RegExp) return value.toString();
  return String(value ?? '');
}

function hashString(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * 为旧配置 / 新增页面派生稳定 ID。一旦持久化到配置里就固定不变（改名也不会变）。
 */
export function derivePageId(name, urlPattern, index = 0, attempt = 0) {
  const source = `${name ?? ''}\n${urlPatternToString(urlPattern)}\n${index}\n${attempt}`;
  return `page-${hashString(source)}`;
}

function normalizePage(p, index = 0) {
  const name = typeof p?.name === 'string' ? p.name : '未命名';
  const urlPattern = normalizeUrlPattern(p?.urlPattern);
  const id =
    typeof p?.id === 'string' && p.id.trim()
      ? p.id.trim()
      : derivePageId(name, urlPattern, index);
  let profiles;
  if (p?.profiles && typeof p.profiles === 'object' && Object.keys(p.profiles).length > 0) {
    profiles = {};
    for (const [k, v] of Object.entries(p.profiles)) {
      profiles[k] = normalizeProfile(v);
    }
  } else {
    // 旧写法：仅 fields → 归一为单 profile 'default'
    profiles = {
      default: {
        fields: Array.isArray(p?.fields) ? p.fields.map(normalizeField) : [],
      },
    };
  }
  // 保证至少有一个 profile
  if (Object.keys(profiles).length === 0) {
    profiles = { default: { fields: [] } };
  }
  return { id, name, urlPattern, profiles };
}

function normalizePages(list) {
  const pages = list.map((p, index) => normalizePage(p, index));
  const seen = new Set();
  pages.forEach((page, index) => {
    if (seen.has(page.id)) {
      let attempt = 1;
      let nextId = derivePageId(page.name, page.urlPattern, index, attempt);
      while (seen.has(nextId)) {
        attempt += 1;
        nextId = derivePageId(page.name, page.urlPattern, index, attempt);
      }
      page.id = nextId;
    }
    seen.add(page.id);
  });
  return pages;
}

/**
 * 校验并规范化配置（确保所有必要字段存在）
 * @param {object} raw
 * @returns {object}
 */
export function normalizeConfig(raw) {
  const base = DEFAULT_CONFIG;
  if (!raw || typeof raw !== 'object') return structuredClone(base);
  return {
    AUTO_FILL_ON_LOAD:
      typeof raw.AUTO_FILL_ON_LOAD === 'boolean'
        ? raw.AUTO_FILL_ON_LOAD
        : base.AUTO_FILL_ON_LOAD,
    SHOW_FLOATING_BUTTON:
      typeof raw.SHOW_FLOATING_BUTTON === 'boolean'
        ? raw.SHOW_FLOATING_BUTTON
        : base.SHOW_FLOATING_BUTTON,
    SHORTCUT: normalizeShortcut(
      raw.SHORTCUT,
      base.SHORTCUT,
      LEGACY_DEFAULT_SHORTCUTS.SHORTCUT
    ),
    SHORTCUT_PROFILE_SWITCH: normalizeShortcut(
      raw.SHORTCUT_PROFILE_SWITCH,
      base.SHORTCUT_PROFILE_SWITCH,
      LEGACY_DEFAULT_SHORTCUTS.SHORTCUT_PROFILE_SWITCH
    ),
    SHORTCUT_OPEN_CONFIG: normalizeShortcut(
      raw.SHORTCUT_OPEN_CONFIG,
      base.SHORTCUT_OPEN_CONFIG
    ),
    PAGE_CONFIGS: Array.isArray(raw.PAGE_CONFIGS)
      ? normalizePages(raw.PAGE_CONFIGS)
      : structuredClone(base.PAGE_CONFIGS),
  };
}

// localStorage 原始串没变时复用解析/规范化结果，避免 MutationObserver 每轮回调都 JSON.parse
const storedCache = {
  raw: null,
  value: null,
};

function readStoredNormalized() {
  let raw = null;
  try {
    raw = window.localStorage?.getItem('form_autofill_config_v3') ?? null;
  } catch {
    return null;
  }
  if (!raw) {
    storedCache.raw = null;
    storedCache.value = null;
    return null;
  }
  if (storedCache.raw === raw) return storedCache.value;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      // 持久化配置里的旧默认快捷键执行迁移；window 注入属于显式覆盖，不迁移
      storedCache.raw = raw;
      storedCache.value = normalizeConfig(parsed);
      return storedCache.value;
    }
  } catch {
    // ignore broken storage
  }
  storedCache.raw = raw;
  storedCache.value = null;
  return null;
}

/**
 * 解析运行时配置：优先级
 *   window.__AUTOFILL_CONFIG__ > localStorage(form_autofill_config_v3) > DEFAULT_CONFIG
 */
export function resolveConfig() {
  if (typeof window === 'undefined') return DEFAULT_CONFIG;
  const winOverride =
    window.__AUTOFILL_CONFIG__ && typeof window.__AUTOFILL_CONFIG__ === 'object'
      ? window.__AUTOFILL_CONFIG__
      : null;

  const stored = readStoredNormalized();

  // 基础值：已存储配置（已归一化/迁移）或默认值
  const base = stored || DEFAULT_CONFIG;

  // window 注入属于显式覆盖：没写的字段沿用 base，不迁移旧默认快捷键
  const hasOverride = (key) => !!winOverride && Object.prototype.hasOwnProperty.call(winOverride, key);
  const hasPageOverride = hasOverride('PAGE_CONFIGS');
  const pageSource = hasPageOverride ? winOverride.PAGE_CONFIGS : base.PAGE_CONFIGS;
  const pageConfigs = hasPageOverride
    ? (Array.isArray(pageSource)
        ? normalizePages(pageSource)
        : structuredClone(DEFAULT_CONFIG.PAGE_CONFIGS))
    : pageSource;

  const pickShortcut = (key) => {
    if (!hasOverride(key)) return base[key];
    const override = winOverride[key];
    if (!override || typeof override !== 'object') return base[key];
    const normalized = normalizeShortcut(override, base[key]);
    // 旧默认值迁移只作用于持久化配置，不作用于显式注入
    return normalized;
  };

  return {
    AUTO_FILL_ON_LOAD: hasOverride('AUTO_FILL_ON_LOAD')
      ? (typeof winOverride.AUTO_FILL_ON_LOAD === 'boolean'
          ? winOverride.AUTO_FILL_ON_LOAD
          : base.AUTO_FILL_ON_LOAD)
      : base.AUTO_FILL_ON_LOAD,
    SHOW_FLOATING_BUTTON: hasOverride('SHOW_FLOATING_BUTTON')
      ? (typeof winOverride.SHOW_FLOATING_BUTTON === 'boolean'
          ? winOverride.SHOW_FLOATING_BUTTON
          : base.SHOW_FLOATING_BUTTON)
      : base.SHOW_FLOATING_BUTTON,
    SHORTCUT: pickShortcut('SHORTCUT'),
    SHORTCUT_PROFILE_SWITCH: pickShortcut('SHORTCUT_PROFILE_SWITCH'),
    SHORTCUT_OPEN_CONFIG: pickShortcut('SHORTCUT_OPEN_CONFIG'),
    PAGE_CONFIGS: pageConfigs,
  };
}
