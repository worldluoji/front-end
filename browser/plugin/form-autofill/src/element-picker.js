/**
 * 页面元素拾取器
 * - 独立 Shadow DOM 悬浮层，不影响页面
 * - 鼠标移动高亮目标元素并预览生成的候选选择器
 * - 点击选中、Esc 取消；返回 Promise<Element|null>
 */

import { generateSelectorCandidates } from './selector-generator.js';

const PICKER_STYLE = `
*, *::before, *::after { box-sizing: border-box; }
:host { all: initial; }
.tip {
  position: fixed; top: 12px; left: 50%; transform: translateX(-50%);
  max-width: 92vw; padding: 8px 14px; border-radius: 6px;
  background: rgba(32, 36, 46, .92); color: #fff;
  font: 13px/1.4 -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  box-shadow: 0 4px 16px rgba(0,0,0,.25);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  pointer-events: none;
}
.tip code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  color: #9fd4ff;
}
.box {
  position: fixed; display: none; pointer-events: none;
  border: 2px solid #409eff; background: rgba(64, 158, 255, .16);
  border-radius: 2px; box-shadow: 0 0 0 1px rgba(255,255,255,.7) inset;
}
.label {
  position: fixed; display: none; pointer-events: none;
  background: #409eff; color: #fff; padding: 2px 6px; border-radius: 3px;
  font: 11px/1.3 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  white-space: nowrap;
}
`;

export function pickElementFromPage() {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || !document.body) {
      resolve(null);
      return;
    }

    const host = document.createElement('div');
    host.setAttribute('data-autofill-picker', '');
    host.style.cssText =
      'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>${PICKER_STYLE}</style>
      <div class="tip">移动到要填充的元素上点击选择 · Esc 取消</div>
      <div class="box"></div>
      <div class="label"></div>
    `;
    document.body.appendChild(host);

    const tip = shadow.querySelector('.tip');
    const box = shadow.querySelector('.box');
    const labelEl = shadow.querySelector('.label');
    let current = null;
    let lastCandidate = '';
    let lastTagText = '';

    const isOurs = (el) =>
      !!el?.closest?.(
        '[data-autofill-picker], [data-autofill-config-ui], [data-autofill-fab]'
      );

    function getTarget(e) {
      const target = e.target;
      if (!target || target.nodeType !== 1) return null;
      if (isOurs(target)) return null;
      if (target === document.documentElement || target === document.body) return null;
      return target;
    }

    function updateHighlight() {
      if (!current) return;
      const r = current.getBoundingClientRect();
      box.style.display = 'block';
      box.style.left = `${r.left}px`;
      box.style.top = `${r.top}px`;
      box.style.width = `${Math.max(0, r.width)}px`;
      box.style.height = `${Math.max(0, r.height)}px`;
      labelEl.style.display = 'block';
      labelEl.style.left = `${Math.max(0, r.left)}px`;
      labelEl.style.top = `${Math.max(0, r.top - 22)}px`;
      labelEl.textContent = lastTagText;
    }

    function onMove(e) {
      const el = getTarget(e);
      if (!el) {
        current = null;
        box.style.display = 'none';
        labelEl.style.display = 'none';
        return;
      }
      if (el !== current) {
        current = el;
        const candidates = generateSelectorCandidates(el, { limit: 1 });
        lastCandidate = candidates[0]?.selector || '';
        lastTagText = `${el.tagName.toLowerCase()}${
          el.id ? `#${el.id}` : ''
        }`;
        const preview = lastCandidate
          ? `<code>${escapeHtml(lastCandidate)}</code>`
          : '将使用 label 文本匹配';
        tip.innerHTML = `点击选择：${escapeHtml(lastTagText)} · ${preview} · Esc 取消`;
      }
      updateHighlight();
    }

    function onClick(e) {
      const el = getTarget(e);
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') {
        e.stopImmediatePropagation();
      }
      cleanup();
      resolve(el);
    }

    function onKey(e) {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') {
        e.stopImmediatePropagation();
      }
      cleanup();
      resolve(null);
    }

    function onScrollOrResize() {
      updateHighlight();
    }

    // mousedown / pointerdown 发生在 click 之前；不拦截的话页面输入框会先被聚焦、
    // 下拉先展开/收起，拾取器还没点到元素页面状态已经变了
    function swallowDown(e) {
      const target = getTarget(e);
      if (!target) return;
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') {
        e.stopImmediatePropagation();
      }
    }

    function cleanup() {
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('pointerdown', swallowDown, true);
      document.removeEventListener('mousedown', swallowDown, true);
      document.removeEventListener('mouseup', swallowDown, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize, true);
      host.remove();
    }

    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('pointerdown', swallowDown, true);
    document.addEventListener('mousedown', swallowDown, true);
    document.addEventListener('mouseup', swallowDown, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize, true);
  });
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
