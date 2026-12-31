/**
 * 原生表单填充器
 *
 * 支持：input / textarea / select / checkbox / radio
 */

import {
  setNativeValue,
  triggerInputEvents,
  fillInput,
  clickAndEnsureChange,
} from '../dom-utils.js';

function fillCheckbox(el, value) {
  if (el.type !== 'checkbox') return false;

  const desired = !!value;
  if (el.checked === desired) return true;

  // 用 click() 模拟用户操作；只有 click 未派发 change 时才兜底补发
  clickAndEnsureChange(el, desired);
  return el.checked === desired;
}

function fillRadio(el, value) {
  if (el.type !== 'radio') return false;
  // value === true 表示"选中该 radio"，否则按 value/label 匹配
  if (value !== true) {
    if (value == null) return false;
    const strValue = String(value).trim();
    const labelText = (el.closest('label')?.textContent || '').trim();
    if (el.value !== strValue && labelText !== strValue) {
      return false;
    }
  }
  if (el.checked) return true;

  clickAndEnsureChange(el, true);
  return el.checked;
}

function fillRange(el, value) {
  if (el.type !== 'range') return false;
  setNativeValue(el, value);
  triggerInputEvents(el);
  return true;
}

function normalizeOptionText(s) {
  return String(s ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fillSelect(el, value) {
  if (el.tagName !== 'SELECT') return false;
  const options = Array.from(el.options || el.querySelectorAll('option'));
  const values = (Array.isArray(value) ? value : [value]).map((v) =>
    v == null ? '' : String(v)
  );

  if (el.multiple) {
    let matchedAny = false;
    for (const opt of options) {
      const shouldSelect =
        values.includes(opt.value)
        || values.some((v) => normalizeOptionText(v) === normalizeOptionText(opt.textContent));
      if (shouldSelect) matchedAny = true;
      if (opt.selected !== shouldSelect) opt.selected = shouldSelect;
    }
    if (!matchedAny && values.some((v) => v !== '')) return false;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  const target = values[0] ?? '';
  let option = options.find((o) => o.value === target);
  if (!option) {
    const normalizedTarget = normalizeOptionText(target);
    option = options.find(
      (o) => normalizeOptionText(o.textContent) === normalizedTarget
    );
  }
  if (!option) return false;
  el.value = option.value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

export const nativeFiller = {
  name: 'native',
  match(el /* , item */) {
    if (!el) return false;
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return false;
  },
  fill(el, value, item) {
    if (!el) return false;

    const type = (item && item.type) || (el.type || el.tagName).toLowerCase();

    switch (type) {
      case 'input':
      case 'textarea':
      case 'text':
      case 'number':
      case 'password':
      case 'email':
        return fillInput(el, value);

      case 'checkbox':
      case 'switch':
        return fillCheckbox(el, value);

      case 'radio':
        return fillRadio(el, value);

      case 'range':
      case 'slider':
        return fillRange(el, value);

      case 'select':
        return fillSelect(el, value);

      default: {
        // 默认按 input 处理
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
          return fillInput(el, value);
        }
        return false;
      }
    }
  },
};
