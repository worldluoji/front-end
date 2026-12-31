/**
 * 配置页 UI 通用小工具
 */

export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const escapeAttr = escapeHtml;

export function getPath(obj, path) {
  const keys = path.split('.');
  let cur = obj;
  for (const k of keys) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[k];
  }
  return cur;
}

export function setPath(obj, path, value) {
  const keys = path.split('.');
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (cur[keys[i]] == null || typeof cur[keys[i]] !== 'object') {
      cur[keys[i]] = {};
    }
    cur = cur[keys[i]];
  }
  cur[keys[keys.length - 1]] = value;
}

/**
 * 简单嗅探：用户经常从 DevTools 复制 outerHTML 当 selector 粘贴进来。
 * 真实场景里的 CSS selector 几乎不会以 "<" 或 "</" 开头。
 * （不能 100% 准 —— 比如组合符 [data-x="<"] 是合法 CSS 不过极度罕见）
 */
export function looksLikeHtml(s) {
  if (!s) return false;
  const trimmed = s.trim();
  return /^<[a-zA-Z!]/.test(trimmed) || /^<\/[a-zA-Z]/.test(trimmed);
}
