/**
 * 默认配置 + 用户覆盖逻辑
 */

import { normalizeShortcut } from './shortcuts.js';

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
 * @property {string} name
 * @property {string|RegExp} urlPattern
 * @property {FieldConfig[]} [fields] - 旧写法，自动归一为 profiles.default.fields
 * @property {Object<string, ProfileConfig>} [profiles] - 多套数据 profile，循环切换
 *
 * @typedef {Object} RuntimeConfig
 * @property {boolean} AUTO_FILL_ON_LOAD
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

/**
 * 解析运行时配置：优先级
 *   window.__AUTOFILL_CONFIG__ > localStorage(form_autofill_config_v3) > DEFAULT_CONFIG
 */
export function resolveConfig() {
  if (typeof window === 'undefined') return DEFAULT_CONFIG;
  const winOverride = window.__AUTOFILL_CONFIG__;

  // 同步读取 localStorage（避免循环依赖：直接在 resolveConfig 内处理，不引入 storage 模块）
  let stored = null;
  try {
    const raw = window.localStorage?.getItem('form_autofill_config_v3');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') stored = parsed;
    }
  } catch {
    // ignore
  }

  // 持久化配置里的旧默认快捷键执行迁移；window 注入属于显式覆盖，不迁移
  const normalizedStored = stored
    ? {
        SHORTCUT: normalizeShortcut(
          stored.SHORTCUT,
          DEFAULT_CONFIG.SHORTCUT,
          LEGACY_DEFAULT_SHORTCUTS.SHORTCUT
        ),
        SHORTCUT_PROFILE_SWITCH: normalizeShortcut(
          stored.SHORTCUT_PROFILE_SWITCH,
          DEFAULT_CONFIG.SHORTCUT_PROFILE_SWITCH,
          LEGACY_DEFAULT_SHORTCUTS.SHORTCUT_PROFILE_SWITCH
        ),
        SHORTCUT_OPEN_CONFIG: normalizeShortcut(
          stored.SHORTCUT_OPEN_CONFIG,
          DEFAULT_CONFIG.SHORTCUT_OPEN_CONFIG
        ),
      }
    : {};
  const merged = { ...DEFAULT_CONFIG, ...(stored || {}), ...normalizedStored, ...(winOverride || {}) };
  return {
    AUTO_FILL_ON_LOAD:
      typeof merged.AUTO_FILL_ON_LOAD === 'boolean'
        ? merged.AUTO_FILL_ON_LOAD
        : DEFAULT_CONFIG.AUTO_FILL_ON_LOAD,
    SHORTCUT: normalizeShortcut(merged.SHORTCUT, DEFAULT_CONFIG.SHORTCUT),
    SHORTCUT_PROFILE_SWITCH: normalizeShortcut(
      merged.SHORTCUT_PROFILE_SWITCH,
      DEFAULT_CONFIG.SHORTCUT_PROFILE_SWITCH
    ),
    SHORTCUT_OPEN_CONFIG: normalizeShortcut(
      merged.SHORTCUT_OPEN_CONFIG,
      DEFAULT_CONFIG.SHORTCUT_OPEN_CONFIG
    ),
    PAGE_CONFIGS: Array.isArray(merged.PAGE_CONFIGS)
      ? merged.PAGE_CONFIGS
      : DEFAULT_CONFIG.PAGE_CONFIGS,
  };
}
