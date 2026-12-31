/**
 * 选择器编辑弹窗：手写 CSS selector / 页面元素拾取 / label 兜底
 */

import { getDefaultValueByType, getFieldTypeLabel } from '../config-types.js';
import {
  generateSelectorCandidates,
  getLabelTextForElement,
  recommendFieldType,
} from '../selector-generator.js';
import { pickElementFromPage } from '../element-picker.js';
import { escapeAttr, escapeHtml } from './helpers.js';
import { valueHint } from './render.js';

export function openSelectorEditor({
  shadow,
  host,
  field,
  triggerInput,
  showToast,
  on,
  off,
  render,
}) {
  if (!triggerInput) return;
  const initial = triggerInput.value || '';
  const initialLabel = field?.labelText || '';

  const overlay = document.createElement('div');
  overlay.className = 'selector-overlay';
  overlay.innerHTML = `
    <div class="selector-modal" role="dialog" aria-label="编辑 CSS 选择器">
      <h3>编辑 CSS 选择器</h3>
      <div class="selector-toolbar">
        <button type="button" class="btn sm" data-role="pick">🎯 拾取页面元素</button>
        <span class="hint">点击页面元素自动生成候选选择器并推荐 type</span>
      </div>
      <div class="selector-candidates" data-role="candidates" style="display:none"></div>
      <textarea data-role="selector-textarea" spellcheck="false" autocomplete="off"></textarea>
      <div class="hint">支持换行；保存后写回表格行。Cmd/Ctrl+Enter 保存，Esc 取消。</div>
      <div class="form-row">
        <label style="width:120px">Label 文本兜底</label>
        <input type="text" data-role="label-text" value="${escapeAttr(initialLabel)}" placeholder="可选：selector 找不到元素时按表单 label 文本定位"/>
      </div>
      <div class="hint" data-role="type-hint"></div>
      <div class="actions">
        <button type="button" class="btn" data-role="cancel">取消</button>
        <button type="button" class="btn primary" data-role="save">保存</button>
      </div>
    </div>
  `;
  const ta = overlay.querySelector('[data-role="selector-textarea"]');
  const labelInput = overlay.querySelector('[data-role="label-text"]');
  const candidatesBox = overlay.querySelector('[data-role="candidates"]');
  const typeHint = overlay.querySelector('[data-role="type-hint"]');
  const pickBtn = overlay.querySelector('[data-role="pick"]');
  ta.value = initial;
  shadow.appendChild(overlay);
  requestAnimationFrame(() => {
    ta.focus();
    ta.setSelectionRange(initial.length, initial.length);
  });

  let pendingType = null;
  let picking = false;
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    overlay.remove();
    // 提前移除 modal 作用域监听，避免每次打开/关闭累积
    off(shadow, 'keydown', onKey, true);
    off(document, 'keydown', onDocKey, true);
  }

  function renderCandidates(el) {
    const candidates = generateSelectorCandidates(el);
    if (candidates.length === 0) {
      candidatesBox.style.display = 'block';
      candidatesBox.innerHTML =
        '<div class="hint">无法生成唯一 CSS 选择器；可填写下方 Label 文本兜底后保存。</div>';
      ta.value = '';
      return candidates;
    }
    candidatesBox.style.display = 'flex';
    const groupName = `cand-${Date.now()}`;
    candidatesBox.innerHTML = candidates
      .map(
        (c, i) => `
        <label class="candidate-item">
          <input type="radio" name="${groupName}" value="${escapeAttr(c.selector)}" ${i === 0 ? 'checked' : ''}/>
          <code>${escapeHtml(c.selector)}</code>
          <span class="candidate-meta">${escapeHtml(c.label)} · 匹配 ${c.matchCount} 个</span>
        </label>
      `
      )
      .join('');
    ta.value = candidates[0].selector;
    return candidates;
  }

  async function onPick() {
    if (picking) return;
    picking = true;
    pickBtn.disabled = true;
    const prevDisplay = host.style.display;
    host.style.display = 'none';
    const fab = document.querySelector('[data-autofill-fab]');
    const prevFabDisplay = fab ? fab.style.display : '';
    if (fab) fab.style.display = 'none';
    let el = null;
    try {
      el = await pickElementFromPage();
    } finally {
      host.style.display = prevDisplay;
      if (fab) fab.style.display = prevFabDisplay;
      pickBtn.disabled = false;
      picking = false;
    }
    if (!el || closed) return;

    renderCandidates(el);
    const recommended = recommendFieldType(el);
    pendingType = recommended || null;
    typeHint.textContent = recommended
      ? `已自动识别 type：${getFieldTypeLabel(recommended)}（保存后应用到表格，可再手动修改）`
      : '未识别到特殊组件类型，保持当前 type';
    labelInput.value = getLabelTextForElement(el);
  }

  function onSave() {
    const newVal = ta.value;
    const labelVal = labelInput.value.trim();
    if (field) {
      field.selector = newVal;
      if (labelVal) field.labelText = labelVal;
      else delete field.labelText;
    }
    triggerInput.value = newVal;
    triggerInput.dispatchEvent(new Event('input', { bubbles: true }));
    const baseTitle = valueHint(field?.type || 'input') || '点击展开编辑';
    triggerInput.title = labelVal
      ? `${baseTitle}（label 兜底：${labelVal}）`
      : baseTitle;

    let typeChanged = false;
    if (field && pendingType && field.type !== pendingType) {
      field.type = pendingType;
      field.value = getDefaultValueByType(pendingType);
      typeChanged = true;
    }
    close();
    if (typeChanged) {
      render();
      showToast(`已自动识别 type：${getFieldTypeLabel(pendingType)}`, 'success');
    }
  }
  const onCancel = () => close();

  const focusables = () =>
    Array.from(
      overlay.querySelectorAll(
        'textarea, button, [href], input, select, [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => !el.hasAttribute('disabled'));

  function onKey(e) {
    if (e.key !== 'Tab') return;
    // 焦点陷阱：把 Tab 圈在 modal 内
    // 用 e.target 比 activeElement 更可靠：shadow DOM 里 document.activeElement
    // 返回的是 shadow host，不是 host 内部的元素
    const items = focusables();
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && e.target === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && e.target === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function onDocKey(e) {
    if (picking) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onCancel();
    } else if ((e.metaKey || e.ctrlKey) && (e.key || '').toLowerCase() === 'enter') {
      e.preventDefault();
      e.stopPropagation();
      onSave();
    }
  }

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) onCancel();
    const btn = e.target.closest('[data-role]');
    if (!btn) return;
    const role = btn.dataset.role;
    if (role === 'save') onSave();
    else if (role === 'cancel') onCancel();
    else if (role === 'pick') onPick();
  });
  overlay.addEventListener('change', (e) => {
    const radio = e.target;
    if (radio && radio.type === 'radio' && radio.name.startsWith('cand-')) {
      ta.value = radio.value;
    }
  });
  // 监听器挂在 shadow root 而非 document：shadow 内部元素的 keydown 在真实浏览器
  // 会冒泡到 document，但 happy-dom 不模拟该行为（composed path），挂 document 会
  // 导致测试里 dispatch 不到。在真实浏览器里 shadow 内部的 keydown 仍能被 document
  // 上的 cmd+enter / esc 监听器兜底（外层拦截 main UI 的快捷键），shadow root
  // 上的监听器只处理 modal 内的 Tab 陷阱 —— 互不冲突。
  on(shadow, 'keydown', onKey, true);
  // Esc/Cmd+Enter 保留在 document 上，避免与外层快捷键冲突
  on(document, 'keydown', onDocKey, true);
}
