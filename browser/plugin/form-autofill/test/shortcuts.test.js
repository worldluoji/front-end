import { describe, it, expect } from 'vitest';
import {
  matchShortcut,
  shortcutFromEvent,
  formatShortcutLabel,
  validateShortcut,
  normalizeShortcut,
  shortcutSignature,
  findShortcutConflicts,
} from '../src/shortcuts.js';
import { DEFAULT_CONFIG, LEGACY_DEFAULT_SHORTCUTS } from '../src/config.js';
import { normalizeConfig } from '../src/config-storage.js';

describe('shortcuts', () => {
  it('优先用 e.code 匹配（macOS Option+Shift 组合的 e.key 会变）', () => {
    const shortcut = DEFAULT_CONFIG.SHORTCUT_PROFILE_SWITCH;
    const event = {
      key: 'Ó',
      code: 'KeyP',
      altKey: true,
      shiftKey: true,
      ctrlKey: false,
      metaKey: false,
    };
    expect(matchShortcut(event, shortcut)).toBe(true);
  });

  it('modifier 必须严格匹配', () => {
    const shortcut = DEFAULT_CONFIG.SHORTCUT_PROFILE_SWITCH;
    expect(
      matchShortcut(
        { code: 'KeyP', key: 'P', altKey: true, shiftKey: true, ctrlKey: true, metaKey: false },
        shortcut
      )
    ).toBe(false);
  });

  it('shortcutFromEvent 生成带 code 的配置', () => {
    const s = shortcutFromEvent({
      key: 'P',
      code: 'KeyP',
      ctrlKey: false,
      altKey: true,
      shiftKey: true,
      metaKey: false,
    });
    expect(s).toEqual({
      key: 'P',
      code: 'KeyP',
      ctrl: false,
      alt: true,
      shift: true,
      meta: false,
    });
  });

  it('旧默认值迁移到新默认值（仅无 code 的旧配置）', () => {
    const migrated = normalizeConfig({
      SHORTCUT: { ...LEGACY_DEFAULT_SHORTCUTS.SHORTCUT },
      SHORTCUT_PROFILE_SWITCH: { ...LEGACY_DEFAULT_SHORTCUTS.SHORTCUT_PROFILE_SWITCH },
    });
    expect(migrated.SHORTCUT).toEqual(DEFAULT_CONFIG.SHORTCUT);
    expect(migrated.SHORTCUT_PROFILE_SWITCH).toEqual(
      DEFAULT_CONFIG.SHORTCUT_PROFILE_SWITCH
    );
  });

  it('新录制的相同组合（带 code）不会被误迁移', () => {
    const raw = {
      key: 'P',
      code: 'KeyP',
      ctrl: false,
      alt: false,
      shift: true,
      meta: true,
    };
    const s = normalizeShortcut(
      raw,
      DEFAULT_CONFIG.SHORTCUT_PROFILE_SWITCH,
      LEGACY_DEFAULT_SHORTCUTS.SHORTCUT_PROFILE_SWITCH
    );
    expect(s).toEqual(raw);
  });

  it('校验：无修饰键的单字母不合法，Win/Meta 给出警告', () => {
    expect(validateShortcut({ key: 'P', ctrl: false, alt: false, shift: false, meta: false }))
      .toMatchObject({ ok: false });
    expect(
      validateShortcut(
        { key: 'P', ctrl: false, alt: false, shift: true, meta: true },
        'windows'
      )
    ).toMatchObject({ ok: true, level: 'warn' });
  });

  it('格式化标签', () => {
    expect(formatShortcutLabel(DEFAULT_CONFIG.SHORTCUT_PROFILE_SWITCH, 'windows')).toBe(
      'Alt+Shift+P'
    );
    expect(formatShortcutLabel({ key: '', ctrl: false, alt: false, shift: false, meta: false }))
      .toBe('（未设置）');
  });

  it('检测动作间重复快捷键绑定', () => {
    const dup = {
      SHORTCUT: { key: 'K', code: 'KeyK', ctrl: false, alt: true, shift: true, meta: false },
      SHORTCUT_PROFILE_SWITCH: { key: 'P', code: 'KeyP', ctrl: false, alt: true, shift: true, meta: false },
      SHORTCUT_OPEN_CONFIG: { key: 'K', code: 'KeyK', ctrl: false, alt: true, shift: true, meta: false },
    };
    expect(shortcutSignature(dup.SHORTCUT)).toBe(shortcutSignature(dup.SHORTCUT_OPEN_CONFIG));
    const conflicts = findShortcutConflicts(dup);
    expect(conflicts.SHORTCUT).toEqual(['SHORTCUT_OPEN_CONFIG']);
    expect(conflicts.SHORTCUT_OPEN_CONFIG).toEqual(['SHORTCUT']);
    expect(conflicts.SHORTCUT_PROFILE_SWITCH).toBeUndefined();

    const none = findShortcutConflicts({
      SHORTCUT: { ...DEFAULT_CONFIG.SHORTCUT },
      SHORTCUT_PROFILE_SWITCH: { ...DEFAULT_CONFIG.SHORTCUT_PROFILE_SWITCH },
      SHORTCUT_OPEN_CONFIG: { ...DEFAULT_CONFIG.SHORTCUT_OPEN_CONFIG },
    });
    expect(none).toEqual({});
  });
});
