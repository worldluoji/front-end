/**
 * 入口：注册所有填充器、初始化快捷键与自动观察、挂载浮动按钮
 */

import {
  setupShortcut,
  setupProfileSwitchShortcut,
  setupConfigShortcut,
  autoFillIfEnabled,
  executeFill,
  cycleProfile,
} from './core.js';
import { resolveConfig } from './config.js';
import { openConfigUI, mountFloatingButton } from './config-ui.js';

// 仅在浏览器中执行
if (typeof window !== 'undefined') {
  const start = () => {
    setupShortcut();
    setupProfileSwitchShortcut();
    setupConfigShortcut();
    autoFillIfEnabled();
    mountFloatingButton();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

  // 监听 UI 发出的事件
  window.addEventListener('autofill:open-config', () => openConfigUI());
  window.addEventListener('autofill:execute-fill', (e) => executeFill(e?.detail?.profile));
  window.addEventListener('autofill:config-updated', () => {
    // 配置已更新，重新注册快捷键
    setupShortcut();
    setupProfileSwitchShortcut();
    setupConfigShortcut();
  });
  window.addEventListener('autofill:profile-changed', (e) => {
    showProfileToast(e?.detail?.profile);
  });

  // 暴露给外部（如测试或用户控制台手动触发）
  window.__AUTOFILL__ = {
    executeFill,
    cycleProfile,
    openConfig: openConfigUI,
    getConfig: resolveConfig,
  };
}

let profileToastTimer = null;

function showProfileToast(profile) {
  if (typeof document === 'undefined' || !document.body || !profile) return;
  let el = document.querySelector('[data-autofill-toast]');
  if (!el) {
    el = document.createElement('div');
    el.setAttribute('data-autofill-toast', '');
    el.style.cssText = [
      'position:fixed',
      'left:50%',
      'bottom:24px',
      'transform:translateX(-50%)',
      'background:rgba(0,0,0,.82)',
      'color:#fff',
      'padding:8px 16px',
      'border-radius:4px',
      'font-size:13px',
      'z-index:2147483647',
      'pointer-events:none',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
    ].join(';');
    document.body.appendChild(el);
  }
  el.textContent = `当前 profile：${profile}`;
  clearTimeout(profileToastTimer);
  profileToastTimer = setTimeout(() => el.remove(), 1600);
}

export {
  setupShortcut,
  setupProfileSwitchShortcut,
  setupConfigShortcut,
  autoFillIfEnabled,
  executeFill,
  cycleProfile,
} from './core.js';
export { resolveConfig } from './config.js';
export { isUrlMatch, findMatchingConfig } from './matchers.js';
export { fillers, nativeFiller, elementPlusFiller } from './fillers/index.js';
export {
  setNativeValue,
  triggerInputEvents,
  fillInput,
  wait,
  waitFor,
  observeUntil,
  querySelectorSafe,
} from './dom-utils.js';
export {
  openConfigUI,
  mountFloatingButton,
} from './config-ui.js';
export {
  FIELD_TYPES,
  getDefaultValueByType,
  getFieldTypeLabel,
} from './config-types.js';
export {
  STORAGE_KEY,
  loadStoredConfig,
  saveStoredConfig,
  clearStoredConfig,
  normalizeConfig,
  exportConfigJson,
  importConfigJson,
} from './config-storage.js';
export {
  matchShortcut,
  shortcutFromEvent,
  formatShortcutLabel,
  validateShortcut,
} from './shortcuts.js';
export {
  generateSelectorCandidates,
  getLabelTextForElement,
  recommendFieldType,
  normalizeLabelText,
  isStableId,
} from './selector-generator.js';
export {
  resolveFieldElement,
  findElementByLabel,
} from './field-resolver.js';
export { pickElementFromPage } from './element-picker.js';
