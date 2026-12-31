/**
 * URL 匹配工具
 */

const REGEX_STRING_RE = /^\/(.+)\/([dgimsuvy]*)$/;
const REGEX_META_RE = /[\\^$*+?()[\]{}|]/;

/**
 * 把 `/pattern/flags` 字符串解析为 RegExp；普通路径字符串返回 null。
 * 为避免把 '/foo/bar/' 这类路径误判成正则，只有带 flags 或包含正则元字符时才解析。
 * @param {string|RegExp} pattern
 * @returns {RegExp|null}
 */
export function parseUrlPattern(pattern) {
  if (pattern instanceof RegExp) return pattern;
  if (typeof pattern !== 'string') return null;
  const trimmed = pattern.trim();
  if (!trimmed || trimmed.length < 2 || trimmed[0] !== '/') return null;
  const match = REGEX_STRING_RE.exec(trimmed);
  if (!match) return null;
  const [, source, flags] = match;
  if (!flags && !REGEX_META_RE.test(source)) return null;
  try {
    return new RegExp(source, flags);
  } catch {
    return null;
  }
}

/**
 * 判断当前 URL 是否匹配配置的 urlPattern
 * @param {string|RegExp|null|undefined} pattern
 * @param {string} currentUrl
 * @returns {boolean}
 */
export function isUrlMatch(pattern, currentUrl) {
  if (pattern == null) return false;
  if (pattern instanceof RegExp) {
    // 带 /g 的正则 .test() 依赖 lastIndex，同一对象复用时会交替返回 true/false
    pattern.lastIndex = 0;
    return pattern.test(currentUrl);
  }
  if (typeof pattern === 'string') {
    const trimmed = pattern.trim();
    // 空字符串不匹配任何页面（includes('') 恒为 true 会劫持所有 URL）
    if (!trimmed) return false;
    const regex = parseUrlPattern(trimmed);
    if (regex) {
      regex.lastIndex = 0;
      return regex.test(currentUrl);
    }
    return currentUrl.includes(trimmed);
  }
  return false;
}

/**
 * 在配置列表中按顺序找出第一个 URL 匹配的项
 * @param {Array} configs
 * @param {string} currentUrl
 * @returns {object|null}
 */
export function findMatchingConfig(configs, currentUrl) {
  if (!Array.isArray(configs)) return null;
  for (const config of configs) {
    if (isUrlMatch(config?.urlPattern, currentUrl)) return config;
  }
  return null;
}
