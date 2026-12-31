/**
 * 字段目标元素解析：
 * 1. 先用 CSS selector（querySelectorSafe 容错）
 * 2. selector 找不到时，用可选的 labelText 按表单 label 文本兜底定位
 */

import { querySelectorAllSafe } from './dom-utils.js';
import { normalizeLabelText } from './selector-generator.js';

function computedProp(el, prop) {
  try {
    return window.getComputedStyle(el)[prop];
  } catch {
    return '';
  }
}

function isElementHidden(el) {
  if (!el || el.nodeType !== 1) return true;
  let cur = el;
  while (cur && cur.nodeType === 1) {
    if (cur.hidden) return true;
    if (cur.getAttribute?.('aria-hidden') === 'true') return true;
    if (cur.style && (cur.style.display === 'none' || cur.style.visibility === 'hidden')) {
      return true;
    }
    if (cur.tagName === 'INPUT' && String(cur.type).toLowerCase() === 'hidden') {
      return true;
    }
    if (cur !== document.body && cur !== document.documentElement) {
      if (computedProp(cur, 'display') === 'none') return true;
      if (computedProp(cur, 'visibility') === 'hidden') return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

function isElementDisabled(el) {
  if (!el) return false;
  if (el.disabled) return true;
  if (el.getAttribute?.('aria-disabled') === 'true') return true;
  try {
    return !!(el.matches && el.matches(':disabled'));
  } catch {
    return false;
  }
}

/**
 * 多个匹配时优先可见、未禁用的元素，避免响应式页面命中隐藏的桌面/移动副本
 */
function pickBestElement(list) {
  if (!list || list.length === 0) return null;
  if (list.length === 1) return list[0];
  const visible = list.filter((el) => !isElementHidden(el));
  const pool = visible.length > 0 ? visible : list;
  return pool.find((el) => !isElementDisabled(el)) || pool[0];
}

function queryBest(root, selector) {
  const list = querySelectorAllSafe(root, selector);
  return pickBestElement(list);
}

function findControlInContainer(container, type) {
  if (!container) return null;

  const typeSelectors = {
    select: ['.el-select', '.el-select-v2', '.el-tree-select', 'select'],
    cascader: ['.el-cascader'],
    'input-number': ['.el-input-number', 'input[type="number"]'],
    date: ['.el-date-editor', 'input[type="date"]'],
    datetime: ['.el-date-editor', 'input[type="datetime-local"]'],
    time: ['.el-date-editor', 'input[type="time"]'],
    switch: ['.el-switch', 'input[type="checkbox"]'],
    slider: ['.el-slider', 'input[type="range"]'],
    checkbox: ['.el-checkbox-group', '.el-checkbox', 'input[type="checkbox"]'],
    radio: ['.el-radio-group', '.el-radio', 'input[type="radio"]'],
  };

  const selectors = typeSelectors[type] || [];
  for (const selector of selectors) {
    const found = container.matches?.(selector)
      ? container
      : queryBest(container, selector);
    if (found) return found;
  }

  // 通用兜底：按常见 Element 组件容器 → 原生控件顺序查找
  const generic =
    queryBest(
      container,
      '.el-select, .el-select-v2, .el-tree-select, .el-cascader, .el-input-number, .el-date-editor, .el-switch, .el-slider, .el-checkbox-group, .el-checkbox, .el-radio-group, .el-radio'
    ) ||
    queryBest(container, 'input:not([type="hidden"]), textarea, select');
  return generic || null;
}

function resolveLabelControl(label, type, root) {
  const doc = label.ownerDocument || root;

  // 1) 原生 label[for]
  const forId = label.getAttribute && label.getAttribute('for');
  if (forId) {
    let target = doc.getElementById?.(forId);
    if (!target) {
      try {
        const escaped = forId.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        target = doc.querySelector?.(`[id="${escaped}"]`);
      } catch {
        // ignore invalid id
      }
    }
    if (target) {
      if (type === 'checkbox') {
        return target.closest?.('.el-checkbox-group') || target;
      }
      if (type === 'radio') {
        return target.closest?.('.el-radio-group') || target;
      }
      return target;
    }
  }

  // 2) Element Plus / UI 的 form-item 容器
  const formItem = label.closest?.('.el-form-item');
  if (formItem) {
    const found = findControlInContainer(formItem, type);
    if (found) return found;
  }

  // 3) label 内部包含的控件
  const inside = findControlInContainer(label, type);
  if (inside) return inside;

  // 4) label 后的相邻控件（<label>用户名</label><input> 这类结构）
  let sibling = label.nextElementSibling;
  let steps = 0;
  while (sibling && steps < 4) {
    const found = findControlInContainer(sibling, type);
    if (found) return found;
    sibling = sibling.nextElementSibling;
    steps += 1;
  }

  return null;
}

/**
 * 按 label 文本定位控件
 * @param {string} labelText
 * @param {{ type?: string }} [item]
 * @param {Document|Element} [root]
 * @returns {Element|null}
 */
export function findElementByLabel(labelText, item = {}, root = document) {
  const target = normalizeLabelText(labelText);
  if (!target || !root) return null;

  const labels = querySelectorAllSafe(root, 'label, .el-form-item__label');
  const matches = labels
    .filter((label) => normalizeLabelText(label.textContent) === target)
    .sort((a, b) => Number(isElementHidden(a)) - Number(isElementHidden(b)));
  for (const label of matches) {
    const control = resolveLabelControl(label, item.type || 'input', root);
    if (control && !isElementHidden(control)) return control;
  }
  for (const label of matches) {
    const control = resolveLabelControl(label, item.type || 'input', root);
    if (control) return control;
  }
  return null;
}

/**
 * 解析字段目标元素：selector 优先，失败时回退 labelText
 * @param {{ selector?: string, labelText?: string, type?: string }} item
 * @param {Document|Element} [root]
 * @returns {Element|null}
 */
export function resolveFieldElement(item, root = document) {
  if (!item) return null;
  const direct = queryBest(root, item.selector);
  if (direct) return direct;
  if (item.labelText) {
    return findElementByLabel(item.labelText, item, root);
  }
  return null;
}
