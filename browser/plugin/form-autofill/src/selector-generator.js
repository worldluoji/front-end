/**
 * CSS 选择器生成器 + 字段类型推荐 + 表单 label 文本提取
 *
 * 原则：
 * - 不无条件信任 id：Element Plus / Vue / React 会自动生成会变化的 id
 * - 优先稳定语义属性（name / data-testid / 稳定 id），其次稳定 class，
 *   再其次锚定稳定祖先的相对结构路径，最后兜底绝对结构路径
 * - 所有候选都必须能唯一命中当前元素
 */

const TEST_ATTRS = ['data-testid', 'data-test', 'data-test-id', 'data-cy', 'data-qa'];
const SEMANTIC_ATTRS = ['formcontrolname', 'aria-label'];

const STATE_CLASS_RE =
  /(^|[-_])(active|hover|focused|focus|open|opened|closed|selected|checked|disabled|loading|visible|hidden|show|hide|enter|leave|dark|light|current|pressed)($|[-_])/i;
const HASH_CLASS_RE = /(^|[-_])(?=[a-z0-9_-]*\d)(?=[a-z0-9_-]*[a-z])[a-z0-9]{7,}($|[-_])/i;
const UTILITY_CLASS_RE =
  /^(text|bg|border|p[trblxy]?|m[trblxy]?|w|h|min-|max-|flex|grid|gap|space|items|justify|font|leading|tracking|rounded|shadow|opacity|z|top|left|right|bottom|inset|ring|divide|overflow|cursor|transition|transform|translate|scale|rotate)-/;

function cssEscape(value) {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(String(value));
  }
  return String(value).replace(/([^a-zA-Z0-9_-])/g, '\\$1');
}

function quoteAttr(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function normalizeLabelText(text) {
  return String(text || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s*]+/, '')
    .replace(/[:：]\s*$/, '')
    .trim();
}

/**
 * 过滤明显自动生成 / 会变化的 id
 */
export function isStableId(id) {
  if (!id || typeof id !== 'string') return false;
  const value = id.trim();
  if (!value || value.length > 64) return false;
  // Vue / React useId 常见形态：:r1: / _r_0_ / «r0»
  if (/[:«»]/.test(value) || /^_r_/.test(value)) return false;
  // Element Plus: el-id-3646-57 / el-id-xxxx-yy
  if (/^el-id-/i.test(value)) return false;
  // 常见 UI 库自动 id 前缀
  if (/^(mui|radix|headlessui|react-select|downshift|rc[-_]|ember\d+|yui_|ext-gen|gwt-uid|j_id)/i.test(value)) {
    return false;
  }
  // 纯数字 / 数字开头 / 含长数字或 hash
  if (/^\d/.test(value)) return false;
  if (/\d{3,}/.test(value)) return false;
  if (/[0-9a-f]{8,}/i.test(value)) return false;
  const uuidLike = /[0-9a-f]{8}-[0-9a-f]{4}-/i;
  if (uuidLike.test(value)) return false;
  // 只接受语义化的单词 / 下划线 / 连字符形式
  return /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(value);
}

function isStableClass(cls) {
  if (!cls || cls.length < 2 || cls.length > 48) return false;
  if (STATE_CLASS_RE.test(cls)) return false;
  if (HASH_CLASS_RE.test(cls)) return false;
  if (UTILITY_CLASS_RE.test(cls)) return false;
  if (/^css-|^sc-|^jsx-|^emotion-|^styled-|^_[a-z0-9]/i.test(cls)) return false;
  if (/\d{3,}/.test(cls)) return false;
  if (/[0-9a-f]{8,}/i.test(cls)) return false;
  return /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(cls);
}

function getStableClasses(el) {
  if (!el || !el.classList) return [];
  return Array.from(el.classList).filter(isStableClass);
}

function uniqueCount(doc, selector) {
  try {
    return doc.querySelectorAll(selector).length;
  } catch {
    return -1;
  }
}

function buildPath(el, stopEl) {
  const parts = [];
  let cur = el;
  while (cur && cur !== stopEl && cur.nodeType === 1) {
    let seg = cur.tagName.toLowerCase();
    const parent = cur.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter(
        (c) => c.tagName === cur.tagName
      );
      if (siblings.length > 1) {
        seg += `:nth-of-type(${siblings.indexOf(cur) + 1})`;
      }
    }
    parts.unshift(seg);
    cur = parent;
  }
  if (stopEl && cur !== stopEl) return '';
  return parts.join(' > ');
}

function collectAnchors(el, doc) {
  const anchors = [];
  let p = el.parentElement;
  let depth = 0;
  while (p && p !== doc.documentElement && depth < 8) {
    if (p !== doc.body) {
      if (p.id && isStableId(p.id)) {
        anchors.push({ el: p, selector: `#${cssEscape(p.id)}`, score: 700 });
      }
      for (const attr of TEST_ATTRS) {
        const val = p.getAttribute(attr);
        if (val) {
          anchors.push({
            el: p,
            selector: `[${attr}="${quoteAttr(val)}"]`,
            score: 690,
          });
        }
      }
      for (const attr of SEMANTIC_ATTRS) {
        const val = p.getAttribute(attr);
        if (val) {
          anchors.push({
            el: p,
            selector: `${p.tagName.toLowerCase()}[${attr}="${quoteAttr(val)}"]`,
            score: 670,
          });
        }
      }
      const tag = p.tagName.toLowerCase();
      for (const cls of getStableClasses(p).slice(0, 2)) {
        anchors.push({
          el: p,
          selector: `${tag}.${cssEscape(cls)}`,
          score: 620 - depth * 4,
        });
      }
    }
    p = p.parentElement;
    depth += 1;
  }
  return anchors;
}

/**
 * 生成候选选择器（按评分从高到低），全部保证唯一匹配；默认返回最多 5 个
 * @param {Element} el
 * @param {{ limit?: number }} [options]
 * @returns {{ selector: string, score: number, label: string, matchCount: number }[]}
 */
export function generateSelectorCandidates(el, options = {}) {
  if (!el || el.nodeType !== 1) return [];
  const doc = el.ownerDocument || document;
  const limit = options.limit || 5;
  const results = [];
  const seen = new Set();

  const add = (selector, score, label) => {
    const value = String(selector || '').trim();
    if (!value || seen.has(value)) return;
    const count = uniqueCount(doc, value);
    if (count !== 1) return;
    seen.add(value);
    results.push({ selector: value, score, label, matchCount: count });
  };

  const tag = el.tagName.toLowerCase();

  // 1) 测试属性
  TEST_ATTRS.forEach((attr, idx) => {
    const val = el.getAttribute(attr);
    if (val) add(`[${attr}="${quoteAttr(val)}"]`, 1000 - idx * 2, '测试属性');
  });

  // 2) name 属性（表单最稳的语义属性；仅 radio/checkbox 同名组再拼 value）
  const name = el.getAttribute('name');
  if (name) {
    const nameSelector = `${tag}[name="${quoteAttr(name)}"]`;
    const nameUnique = uniqueCount(doc, nameSelector) === 1;
    add(nameSelector, 950, 'name 属性');
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (
      !nameUnique &&
      el.value &&
      (type === 'radio' || type === 'checkbox')
    ) {
      add(
        `${tag}[name="${quoteAttr(name)}"][value="${quoteAttr(el.value)}"]`,
        940,
        'name + value'
      );
    }
  }

  // 3) 通过稳定性过滤的 id
  if (el.id && isStableId(el.id)) {
    add(`#${cssEscape(el.id)}`, 900, '稳定 ID');
  }

  // 4) 其他语义属性
  SEMANTIC_ATTRS.forEach((attr, idx) => {
    const val = el.getAttribute(attr);
    if (val) {
      add(
        `${tag}[${attr}="${quoteAttr(val)}"]`,
        860 - idx * 10,
        attr
      );
    }
  });
  const placeholder = el.getAttribute('placeholder');
  if (placeholder && placeholder.length <= 30) {
    add(`${tag}[placeholder="${quoteAttr(placeholder)}"]`, 420, 'placeholder');
  }

  // 5) 元素自身的稳定 class
  getStableClasses(el)
    .slice(0, 3)
    .forEach((cls, idx) => {
      add(`${tag}.${cssEscape(cls)}`, 800 - idx * 5, '稳定 class');
      add(`.${cssEscape(cls)}`, 790 - idx * 5, '稳定 class');
    });

  // 6) 稳定祖先锚点 + 相对结构路径
  const seenAnchors = new Set();
  for (const anchor of collectAnchors(el, doc)) {
    const anchorKey = `${anchor.selector}|${anchor.el?.tagName}`;
    if (seenAnchors.has(anchorKey)) continue;
    seenAnchors.add(anchorKey);
    const relative = buildPath(el, anchor.el);
    if (!relative) continue;
    const depthPenalty = (relative.match(/ > /g) || []).length * 8;
    add(
      `${anchor.selector} > ${relative}`,
      Math.max(350, anchor.score - depthPenalty),
      '锚点路径'
    );
  }

  // 7) 绝对结构路径兜底
  if (doc.body && (el === doc.body || doc.body.contains(el))) {
    if (el === doc.body) {
      add('body', 100, '结构路径');
    } else {
      const path = buildPath(el, doc.body);
      if (path) add(`body > ${path}`, 200, '结构路径');
    }
  } else {
    const path = buildPath(el, doc.documentElement);
    if (path) add(`html > ${path}`, 100, '结构路径');
  }

  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * 获取元素关联的表单 label 文本（用于 labelText 兜底）
 */
export function getLabelTextForElement(el) {
  if (!el || el.nodeType !== 1) return '';
  const doc = el.ownerDocument || document;

  const formItem = el.closest?.('.el-form-item');
  if (formItem) {
    const label = formItem.querySelector('.el-form-item__label, label');
    if (label) {
      const text = normalizeLabelText(label.textContent);
      if (text) return text;
    }
  }

  if (el.labels && el.labels.length > 0) {
    const text = normalizeLabelText(el.labels[0].textContent);
    if (text) return text;
  }
  if (el.id) {
    try {
      const label = doc.querySelector(
        `label[for="${quoteAttr(el.id)}"]`
      );
      if (label) {
        const text = normalizeLabelText(label.textContent);
        if (text) return text;
      }
    } catch {
      // ignore invalid id selector
    }
  }
  const parentLabel = el.closest?.('label');
  if (parentLabel) {
    const text = normalizeLabelText(parentLabel.textContent);
    if (text) return text;
  }
  const ariaLabel = el.getAttribute?.('aria-label');
  if (ariaLabel) return normalizeLabelText(ariaLabel);
  return '';
}

/**
 * 根据元素及其 Element Plus 祖先推荐字段 type
 */
export function recommendFieldType(el) {
  if (!el || el.nodeType !== 1) return null;

  if (el.closest('.el-select, .el-select-v2, .el-tree-select')) return 'select';
  if (el.closest('.el-cascader')) return 'cascader';
  if (el.closest('.el-input-number')) return 'input-number';
  if (el.closest('.el-date-editor')) {
    const cls = String(el.closest('.el-date-editor').className || '');
    // el-date-editor 类名本身带 date，先判断 time 特化类（如 el-date-editor--time）
    if (/--time\b|time-picker|time-range/i.test(cls)) return 'time';
    if (/datetime|datetimerange/i.test(cls)) return 'datetime';
    return 'date';
  }
  if (el.closest('.el-switch')) return 'switch';
  if (el.closest('.el-slider')) return 'slider';
  if (el.closest('.el-checkbox-group, .el-checkbox')) return 'checkbox';
  if (el.closest('.el-radio-group, .el-radio')) return 'radio';

  const tag = el.tagName;
  if (tag === 'SELECT') return 'select';
  if (tag === 'TEXTAREA') return 'input';
  if (tag === 'INPUT') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    if (type === 'checkbox') return 'checkbox';
    if (type === 'radio') return 'radio';
    if (type === 'range') return 'range';
    if (type === 'number') return 'input-number';
    if (type === 'date') return 'date';
    if (type === 'datetime-local') return 'datetime';
    if (type === 'time') return 'time';
    return 'input';
  }
  return null;
}
