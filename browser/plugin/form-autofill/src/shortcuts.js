/**
 * 快捷键工具
 * - 归一化 / 迁移旧默认值
 * - 键盘事件录制（优先用 e.code，避免 macOS Option 组合改变 e.key）
 * - 匹配 / 格式化 / 冲突提示
 */

export function detectPlatform() {
  if (typeof navigator === 'undefined') return 'other';
  const uaDataPlatform = navigator.userAgentData?.platform;
  if (uaDataPlatform) {
    const p = uaDataPlatform.toLowerCase();
    if (p.includes('mac')) return 'mac';
    if (p.includes('win')) return 'windows';
    return 'other';
  }
  const ua = navigator.userAgent || '';
  if (/macintosh|mac os x/i.test(ua)) return 'mac';
  if (/windows/i.test(ua)) return 'windows';
  return 'other';
}

export function isMacPlatform() {
  return detectPlatform() === 'mac';
}

function deriveCode(key) {
  const k = String(key || '').toUpperCase();
  if (/^[A-Z]$/.test(k)) return `Key${k}`;
  if (/^[0-9]$/.test(k)) return `Digit${k}`;
  if (/^F([1-9]|1[0-2])$/.test(k)) return k;
  return '';
}

function sameModifiers(a, b) {
  return (
    !!a.ctrl === !!b.ctrl &&
    !!a.alt === !!b.alt &&
    !!a.shift === !!b.shift &&
    !!a.meta === !!b.meta
  );
}

/**
 * 判断 raw 是否正好是旧版本的默认组合（旧配置没有 code 字段）。
 * 用于把老用户持久化下来的 Meta+Shift+O/P 迁移到新默认值。
 */
export function isLegacyShortcut(raw, legacy) {
  if (!raw || !legacy) return false;
  if (raw.code) return false;
  if (String(raw.key || '').toUpperCase() !== String(legacy.key || '').toUpperCase()) {
    return false;
  }
  return sameModifiers(raw, legacy);
}

/**
 * 归一化单个快捷键配置；若恰好等于旧默认值且没有 code，则回退到 fallback。
 */
export function normalizeShortcut(raw, fallback, legacyDefault) {
  const base = fallback || { key: '', ctrl: false, alt: false, shift: false, meta: false };
  if (!raw || typeof raw !== 'object') {
    return { ...base, code: base.code || deriveCode(base.key) };
  }
  if (legacyDefault && isLegacyShortcut(raw, legacyDefault)) {
    return { ...fallback, code: fallback.code || deriveCode(fallback.key) };
  }
  const key = raw.key == null ? base.key : String(raw.key).toUpperCase();
  const merged = {
    key,
    code: raw.code != null ? String(raw.code) : deriveCode(key) || base.code || '',
    ctrl: raw.ctrl == null ? !!base.ctrl : !!raw.ctrl,
    alt: raw.alt == null ? !!base.alt : !!raw.alt,
    shift: raw.shift == null ? !!base.shift : !!raw.shift,
    meta: raw.meta == null ? !!base.meta : !!raw.meta,
  };
  if (!merged.key) merged.code = '';
  return merged;
}

function keyFromEvent(e) {
  const code = e.code || '';
  if (/^Key([A-Z])$/.test(code)) {
    return { key: code.slice(3), code };
  }
  if (/^Digit([0-9])$/.test(code)) {
    return { key: code.slice(5), code };
  }
  if (/^F([1-9]|1[0-2])$/.test(code)) {
    return { key: code, code };
  }
  const rawKey = e.key || '';
  if (rawKey.length === 1) {
    const key = rawKey.toUpperCase();
    return { key, code: deriveCode(key) || code };
  }
  return null;
}

/**
 * 从键盘事件生成快捷键配置。只按了修饰键 / 不支持的键返回 null。
 */
export function shortcutFromEvent(e) {
  const parsed = keyFromEvent(e);
  if (!parsed) return null;
  return normalizeShortcut({
    key: parsed.key,
    code: parsed.code,
    ctrl: !!e.ctrlKey,
    alt: !!e.altKey,
    shift: !!e.shiftKey,
    meta: !!e.metaKey,
  });
}

export function getShortcutCode(shortcut) {
  if (!shortcut || !shortcut.key) return '';
  return shortcut.code || deriveCode(shortcut.key);
}

/**
 * 匹配键盘事件与快捷键配置。
 */
export function matchShortcut(e, shortcut) {
  if (!shortcut || !shortcut.key) return false;
  if (!!e.ctrlKey !== !!shortcut.ctrl) return false;
  if (!!e.altKey !== !!shortcut.alt) return false;
  if (!!e.shiftKey !== !!shortcut.shift) return false;
  if (!!e.metaKey !== !!shortcut.meta) return false;

  const targetKey = String(shortcut.key).toUpperCase();
  const code = getShortcutCode(shortcut);
  // 优先用 e.code：macOS Option/Shift 组合会改变 e.key，但 code 仍是物理键位
  if (code && e.code) return e.code === code;
  return String(e.key || '').toUpperCase() === targetKey;
}

/**
 * 快捷键的规范化签名（用于冲突检测）：修饰键 + code（无 code 时回退 key）
 */
export function shortcutSignature(shortcut) {
  if (!shortcut || !shortcut.key) return '';
  const code = getShortcutCode(shortcut) || String(shortcut.key).toUpperCase();
  return [
    shortcut.ctrl ? 1 : 0,
    shortcut.alt ? 1 : 0,
    shortcut.shift ? 1 : 0,
    shortcut.meta ? 1 : 0,
    code,
  ].join('|');
}

/**
 * 找出多个动作间重复绑定的组合键
 * @param {Record<string, object>} shortcuts - { [path]: shortcut }
 * @returns {Record<string, string[]>} path -> 与之冲突的其他 path 列表
 */
export function findShortcutConflicts(shortcuts) {
  const groups = new Map();
  for (const [path, shortcut] of Object.entries(shortcuts || {})) {
    const sig = shortcutSignature(shortcut);
    if (!sig) continue;
    if (!groups.has(sig)) groups.set(sig, []);
    groups.get(sig).push(path);
  }
  const conflicts = {};
  for (const paths of groups.values()) {
    if (paths.length < 2) continue;
    for (const path of paths) {
      conflicts[path] = paths.filter((p) => p !== path);
    }
  }
  return conflicts;
}

export function formatShortcutLabel(shortcut, platform = detectPlatform()) {
  if (!shortcut || !shortcut.key) return '（未设置）';
  const parts = [];
  if (shortcut.ctrl) parts.push('Ctrl');
  if (shortcut.alt) parts.push('Alt');
  if (shortcut.shift) parts.push('Shift');
  if (shortcut.meta) {
    parts.push(platform === 'mac' ? 'Cmd' : platform === 'windows' ? 'Win' : 'Meta');
  }
  parts.push(String(shortcut.key).toUpperCase());
  return parts.join('+');
}

/**
 * 校验快捷键，返回 { ok, level, message }。
 * ok=false 表示不能保存；level='warn' 表示可保存但建议修改。
 */
export function validateShortcut(shortcut, platform = detectPlatform()) {
  if (!shortcut || !shortcut.key) {
    return { ok: true, level: 'info', message: '未设置（已禁用）' };
  }
  const key = String(shortcut.key).toUpperCase();
  const hasNonShiftModifier = !!(shortcut.ctrl || shortcut.alt || shortcut.meta);
  if (!hasNonShiftModifier && !/^F([1-9]|1[0-2])$/.test(key)) {
    return {
      ok: false,
      level: 'error',
      message: '至少需要 Ctrl / Alt / Meta 之一，避免输入时误触',
    };
  }
  const warnings = [];
  if (shortcut.meta && platform !== 'mac') {
    warnings.push('Win/Meta 组合容易被系统或浏览器拦截，建议换掉');
  }
  const hasPrimary = !!(shortcut.ctrl || shortcut.meta);
  if (hasPrimary && shortcut.shift && key === 'P') {
    warnings.push('在 Firefox 中该组合是「新建隐私窗口」');
  }
  if (hasPrimary && shortcut.shift && ['N', 'T', 'W', 'J', 'O'].includes(key)) {
    warnings.push('可能与常见浏览器快捷键冲突');
  }
  if (shortcut.ctrl && shortcut.alt && !shortcut.shift) {
    warnings.push('Windows 上 Ctrl+Alt 可能被输入法用作 AltGr');
  }
  if (warnings.length > 0) {
    return { ok: true, level: 'warn', message: warnings.join('；') };
  }
  return { ok: true, level: 'info', message: '' };
}
