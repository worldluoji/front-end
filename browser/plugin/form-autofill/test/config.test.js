import { describe, it, expect, beforeEach } from 'vitest';
import { DEFAULT_CONFIG, resolveConfig, normalizeConfig } from '../src/config.js';
import { STORAGE_KEY } from '../src/config-storage.js';

beforeEach(() => {
  localStorage.clear();
  delete window.__AUTOFILL_CONFIG__;
});

describe('resolveConfig', () => {
  it('无持久化配置时使用 DEFAULT_CONFIG', () => {
    const cfg = resolveConfig();
    expect(cfg.AUTO_FILL_ON_LOAD).toBe(DEFAULT_CONFIG.AUTO_FILL_ON_LOAD);
    expect(cfg.SHOW_FLOATING_BUTTON).toBe(true);
    expect(cfg.PAGE_CONFIGS).toHaveLength(DEFAULT_CONFIG.PAGE_CONFIGS.length);
  });

  it('读取持久化配置时归一化旧 type 与字符串正则', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        AUTO_FILL_ON_LOAD: true,
        SHOW_FLOATING_BUTTON: false,
        PAGE_CONFIGS: [
          {
            name: '旧配置',
            urlPattern: '/\\/order\\/(apply|edit)/',
            fields: [
              { selector: '.g', value: ['a'], type: 'checkbox-group' },
            ],
          },
        ],
      })
    );
    const cfg = resolveConfig();
    expect(cfg.AUTO_FILL_ON_LOAD).toBe(true);
    expect(cfg.SHOW_FLOATING_BUTTON).toBe(false);
    expect(cfg.PAGE_CONFIGS[0].urlPattern).toBeInstanceOf(RegExp);
    expect(cfg.PAGE_CONFIGS[0].profiles.default.fields[0].type).toBe('checkbox');
  });

  it('localStorage 内容变化后缓存失效', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        PAGE_CONFIGS: [
          { name: 'A', urlPattern: '/a', profiles: { default: { fields: [] } } },
        ],
      })
    );
    expect(resolveConfig().PAGE_CONFIGS[0].name).toBe('A');

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        PAGE_CONFIGS: [
          { name: 'B', urlPattern: '/b', profiles: { default: { fields: [] } } },
        ],
      })
    );
    expect(resolveConfig().PAGE_CONFIGS[0].name).toBe('B');
  });

  it('为旧配置派生稳定的 page id，且重复 id 会被去重', () => {
    const raw = {
      PAGE_CONFIGS: [{ name: 'A', urlPattern: '/a', fields: [] }],
    };
    const a = normalizeConfig(raw);
    const b = normalizeConfig(raw);
    expect(a.PAGE_CONFIGS[0].id).toMatch(/^page-/);
    expect(b.PAGE_CONFIGS[0].id).toBe(a.PAGE_CONFIGS[0].id);

    const kept = normalizeConfig({
      PAGE_CONFIGS: [{ id: 'my-id', name: 'B', urlPattern: '/b', fields: [] }],
    });
    expect(kept.PAGE_CONFIGS[0].id).toBe('my-id');

    const dup = normalizeConfig({
      PAGE_CONFIGS: [
        { id: 'same', name: 'A', urlPattern: '/a', fields: [] },
        { id: 'same', name: 'B', urlPattern: '/b', fields: [] },
      ],
    });
    expect(new Set(dup.PAGE_CONFIGS.map((p) => p.id)).size).toBe(2);
  });

  it('页面改名后保留已有 page id', () => {
    const before = normalizeConfig({
      PAGE_CONFIGS: [
        { name: '旧名', urlPattern: '/a', profiles: { default: { fields: [] } } },
      ],
    });
    const id = before.PAGE_CONFIGS[0].id;
    before.PAGE_CONFIGS[0].name = '新名';
    const after = normalizeConfig(before);
    expect(after.PAGE_CONFIGS[0].id).toBe(id);
  });

  it('window.__AUTOFILL_CONFIG__ 优先级最高，且不做旧快捷键迁移', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        SHORTCUT: {
          key: 'X',
          code: 'KeyX',
          ctrl: true,
          alt: false,
          shift: false,
          meta: false,
        },
        PAGE_CONFIGS: [
          { name: '存储', urlPattern: '/stored', profiles: { default: { fields: [] } } },
        ],
      })
    );
    window.__AUTOFILL_CONFIG__ = {
      PAGE_CONFIGS: [
        { name: '注入', urlPattern: '/injected', profiles: { default: { fields: [] } } },
      ],
      // 旧默认快捷键（无 code）：注入属于显式覆盖，不应被迁移
      SHORTCUT: { key: 'O', ctrl: false, alt: false, shift: true, meta: true },
    };
    const cfg = resolveConfig();
    expect(cfg.PAGE_CONFIGS[0].name).toBe('注入');
    expect(cfg.SHORTCUT.meta).toBe(true);
    expect(cfg.SHORTCUT.alt).toBe(false);
  });
});
