/**
 * 配置页浮动按钮（⚙）：可拖动、位置持久化、视口裁剪
 */

import { resolveConfig } from './config.js';
import { formatShortcutLabel } from './shortcuts.js';

const FAB_POSITION_KEY = 'form_autofill_fab_position';
const FAB_SIZE = 40;

function readFabPosition() {
  try {
    const raw = localStorage.getItem(FAB_POSITION_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (
      p &&
      typeof p.left === 'number' &&
      typeof p.top === 'number' &&
      Number.isFinite(p.left) &&
      Number.isFinite(p.top)
    ) {
      return p;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeFabPosition(p) {
  try {
    localStorage.setItem(FAB_POSITION_KEY, JSON.stringify(p));
  } catch {
    // ignore
  }
}

function defaultFabPosition() {
  return {
    left: Math.max(8, window.innerWidth - FAB_SIZE - 24),
    top: Math.max(8, window.innerHeight - FAB_SIZE - 24),
  };
}

function clampFabPosition(pos) {
  const maxLeft = Math.max(0, window.innerWidth - FAB_SIZE);
  const maxTop = Math.max(0, window.innerHeight - FAB_SIZE);
  return {
    left: Math.max(0, Math.min(maxLeft, pos.left)),
    top: Math.max(0, Math.min(maxTop, pos.top)),
  };
}

let fabResizeCleanup = null;

function buildFabTitle() {
  return `自动填充配置 · ${formatShortcutLabel(
    resolveConfig().SHORTCUT_OPEN_CONFIG
  )}（可拖动）`;
}

function unmountFloatingButton() {
  const existing = document.querySelector('[data-autofill-fab]');
  if (existing) existing.remove();
  if (fabResizeCleanup) {
    fabResizeCleanup();
    fabResizeCleanup = null;
  }
}

/**
 * 创建浮动按钮（可拖动，位置持久化）
 */
export function mountFloatingButton() {
  if (!document.body) return;
  if (resolveConfig().SHOW_FLOATING_BUTTON === false) {
    unmountFloatingButton();
    return;
  }
  const existing = document.querySelector('[data-autofill-fab]');
  if (existing) {
    // 配置更新后刷新快捷键提示，不重建按钮
    existing.title = buildFabTitle();
    return;
  }
  // 按钮被页面移除（如 SPA 替换 body）后重新挂载：先清掉旧 resize 监听，避免累积
  if (fabResizeCleanup) {
    fabResizeCleanup();
    fabResizeCleanup = null;
  }

  const btn = document.createElement('button');
  btn.setAttribute('data-autofill-fab', '');
  btn.setAttribute('aria-label', '自动填充配置');
  btn.textContent = '⚙';
  btn.title = buildFabTitle();

  const saved = readFabPosition();
  const pos = clampFabPosition(saved || defaultFabPosition());
  btn.style.cssText = [
    'all:initial',
    'box-sizing:border-box',
    'position:fixed',
    `left:${pos.left}px`,
    `top:${pos.top}px`,
    `width:${FAB_SIZE}px`,
    `height:${FAB_SIZE}px`,
    'padding:0',
    'margin:0',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'border:0',
    'border-radius:50%',
    'background:#409eff',
    'color:#fff',
    'cursor:grab',
    'box-shadow:0 2px 8px rgba(64,158,255,.45)',
    'font:18px/1 -apple-system,BlinkMacSystemFont,sans-serif',
    'z-index:2147483647',
    'user-select:none',
    '-webkit-user-select:none',
    'touch-action:none',
    'transition:transform .15s, box-shadow .15s',
  ].join(';');

  let isDragging = false;
  let didDrag = false;
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;

  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    isDragging = true;
    didDrag = false;
    startX = e.clientX;
    startY = e.clientY;
    startLeft = btn.offsetLeft;
    startTop = btn.offsetTop;
    try {
      btn.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    btn.style.cursor = 'grabbing';
    btn.style.transition = 'none';
  });

  btn.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) didDrag = true;
    const maxLeft = Math.max(0, window.innerWidth - FAB_SIZE);
    const maxTop = Math.max(0, window.innerHeight - FAB_SIZE);
    const newLeft = Math.max(0, Math.min(maxLeft, startLeft + dx));
    const newTop = Math.max(0, Math.min(maxTop, startTop + dy));
    btn.style.left = `${newLeft}px`;
    btn.style.top = `${newTop}px`;
  });

  const endDrag = (e) => {
    if (!isDragging) return;
    isDragging = false;
    try {
      btn.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    btn.style.cursor = 'grab';
    btn.style.transition = 'transform .15s, box-shadow .15s';
    if (didDrag) {
      const left = parseInt(btn.style.left, 10);
      const top = parseInt(btn.style.top, 10);
      if (Number.isFinite(left) && Number.isFinite(top)) {
        writeFabPosition({ left, top });
      }
      e.preventDefault();
      e.stopPropagation();
    }
  };
  btn.addEventListener('pointerup', endDrag);
  btn.addEventListener('pointercancel', endDrag);

  btn.addEventListener('click', (e) => {
    if (didDrag) {
      e.stopPropagation();
      e.preventDefault();
      didDrag = false;
      return;
    }
    openConfigUI();
  });

  btn.addEventListener('mouseenter', () => {
    if (!isDragging) btn.style.transform = 'scale(1.08)';
  });
  btn.addEventListener('mouseleave', () => {
    btn.style.transform = 'scale(1)';
  });

  // 窗口缩小/旋转后把按钮重新夹回视口内，避免位置持久化导致按钮跑到屏幕外
  const onResize = () => {
    const left = parseInt(btn.style.left, 10);
    const top = parseInt(btn.style.top, 10);
    if (!Number.isFinite(left) || !Number.isFinite(top)) return;
    const clamped = clampFabPosition({ left, top });
    btn.style.left = `${clamped.left}px`;
    btn.style.top = `${clamped.top}px`;
  };
  window.addEventListener('resize', onResize);
  fabResizeCleanup = () => window.removeEventListener('resize', onResize);

  document.body.appendChild(btn);
}
