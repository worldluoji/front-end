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
import { STORAGE_KEY, PROFILE_STORAGE_KEY } from './config-storage.js';
import { openConfigUI, mountFloatingButton } from './config-ui.js';

let locationWatcherInstalled = false;
let tempFillQueue = Promise.resolve();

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

  setupLocationWatcher();

  // 监听 UI 发出的事件
  window.addEventListener('autofill:open-config', () => openConfigUI());
  window.addEventListener('autofill:execute-fill', (e) => {
    // 配置页“测试填充”带 config 进来：只在本次填充期间临时覆盖，结束立即恢复，
    // 避免永久污染 window.__AUTOFILL_CONFIG__（其优先级高于已保存配置）。
    // 串行化多次测试填充，防止前一次恢复全局覆盖时打断后一次排队的填充。
    const detail = e?.detail || {};
    const hasTempConfig = detail.config && typeof detail.config === 'object';
    tempFillQueue = tempFillQueue
      .then(async () => {
        const hadPrev = Object.prototype.hasOwnProperty.call(window, '__AUTOFILL_CONFIG__');
        const prev = window.__AUTOFILL_CONFIG__;
        if (hasTempConfig) window.__AUTOFILL_CONFIG__ = detail.config;
        try {
          await executeFill(detail.profile);
        } finally {
          if (hasTempConfig) {
            if (hadPrev) window.__AUTOFILL_CONFIG__ = prev;
            else delete window.__AUTOFILL_CONFIG__;
          }
        }
      })
      .catch((err) => {
        // eslint-disable-next-line no-console
        console.error('[自动填充] 执行测试填充失败：', err);
      });
  });
  window.addEventListener('autofill:config-updated', () => {
    // 配置已更新：重新注册快捷键 + 重建自动填充观察器（开关/字段可能变化）
    setupShortcut();
    setupProfileSwitchShortcut();
    setupConfigShortcut();
    autoFillIfEnabled();
    mountFloatingButton();
  });
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY && e.key !== PROFILE_STORAGE_KEY) return;
    setupShortcut();
    setupProfileSwitchShortcut();
    setupConfigShortcut();
    autoFillIfEnabled();
    mountFloatingButton();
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

function setupLocationWatcher() {
  if (typeof window === 'undefined' || locationWatcherInstalled) return;
  locationWatcherInstalled = true;

  let lastHref = window.location.href;
  const onLocationChange = () => {
    // 有些库会原地 replaceState 同一 URL；href 没变就不必重建 observer
    if (window.location.href === lastHref) return;
    lastHref = window.location.href;
    // SPA 路由切换后重新评估 autoFill（匹配新页面配置 / 停止旧观察器）
    autoFillIfEnabled();
  };
  window.addEventListener('popstate', onLocationChange);
  window.addEventListener('hashchange', onLocationChange);
  // 常见 SPA 用 history.pushState / replaceState 改地址，浏览器不派发事件，这里包一层
  for (const method of ['pushState', 'replaceState']) {
    const original = window.history && window.history[method];
    if (typeof original !== 'function') continue;
    window.history[method] = function patchedHistoryMethod(...args) {
      const result = original.apply(this, args);
      onLocationChange();
      return result;
    };
  }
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
