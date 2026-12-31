/**
 * 配置页 UI
 * - Shadow DOM 隔离页面样式
 * - 全局设置（自动填充 / 快捷键）
 * - 页面配置列表 + 字段编辑
 * - 导入 / 导出 / 恢复默认 / 保存 / 测试填充
 */

import {
  loadStoredConfig,
  saveStoredConfig,
  normalizeConfig,
  exportConfigJson,
  importConfigJson,
  getActiveProfile,
  setActiveProfile,
} from './config-storage.js';
import { DEFAULT_CONFIG, derivePageId } from './config.js';
import { getDefaultValueByType } from './config-types.js';
import {
  detectPlatform,
  formatShortcutLabel,
  shortcutFromEvent,
  validateShortcut,
} from './shortcuts.js';
import { STYLES } from './ui/styles.js';
import { getPath, setPath, looksLikeHtml } from './ui/helpers.js';
import {
  SHORTCUT_ROWS,
  getShortcutHintInfo,
  renderGlobal,
  renderPages,
} from './ui/render.js';
import { openSelectorEditor } from './ui/selector-editor.js';

/**
 * 打开配置页（同一时间只允许一个实例）
 */
let activeHost = null;
let activeCleanup = null;

export function openConfigUI() {
  if (activeCleanup) {
    const cleanup = activeCleanup;
    activeCleanup = null;
    cleanup();
  } else if (activeHost) {
    activeHost.remove();
    activeHost = null;
  }

  const stored = loadStoredConfig();
  const initial = stored ? normalizeConfig(stored) : structuredClone(DEFAULT_CONFIG);

  const state = {
    config: initial,
    activePageIndex: 0,
    activeTab: 'global',
    // UI 当前编辑的 profile 索引（按对象 key 顺序），按 pageIdx 缓存
    activeProfileIndexByPage: {},
    // 正在录制快捷键的配置路径（如 SHORTCUT / SHORTCUT_PROFILE_SWITCH）
    recordingShortcut: null,
  };

  function getPageProfileKeys(page) {
    if (!page || !page.profiles) return [];
    return Object.keys(page.profiles);
  }

  function getEditingProfileKey(pageIdx) {
    const page = state.config.PAGE_CONFIGS[pageIdx];
    if (!page) return null;
    const keys = getPageProfileKeys(page);
    if (keys.length === 0) return null;
    let idx = state.activeProfileIndexByPage[pageIdx];
    if (!Number.isInteger(idx) || idx < 0 || idx >= keys.length) {
      idx = 0;
      state.activeProfileIndexByPage[pageIdx] = idx;
    }
    return keys[idx];
  }

  function setEditingProfileIndex(pageIdx, idx) {
    state.activeProfileIndexByPage[pageIdx] = idx;
  }

  const host = document.createElement('div');
  host.setAttribute('data-autofill-config-ui', '');
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = STYLES;
  shadow.appendChild(style);

  const root = document.createElement('div');
  root.className = 'backdrop';
  shadow.appendChild(root);

  function render() {
    root.innerHTML = `
      <div class="modal" role="dialog" aria-label="自动填充配置">
        <div class="header">
          <h2>⚙ 自动填充配置</h2>
          <button type="button" data-act="close" aria-label="关闭">×</button>
        </div>
        <div class="tabs">
          <button type="button" data-tab="global">全局设置</button>
          <button type="button" data-tab="pages">页面配置</button>
        </div>
        <div class="body"></div>
        <div class="footer">
          <button type="button" class="btn" data-act="import">导入 JSON</button>
          <button type="button" class="btn" data-act="export">导出 JSON</button>
          <button type="button" class="btn danger" data-act="reset">恢复默认</button>
          <span style="flex:1"></span>
          <button type="button" class="btn" data-act="test">测试填充</button>
          <button type="button" class="btn" data-act="cancel">取消</button>
          <button type="button" class="btn primary" data-act="save">保存</button>
        </div>
      </div>
    `;
    // 恢复 tab 激活态
    root
      .querySelectorAll('.tabs button')
      .forEach((b) =>
        b.classList.toggle('active', b.dataset.tab === state.activeTab)
      );
    const body = root.querySelector('.body');
    if (state.activeTab === 'global') {
      body.innerHTML = renderGlobal(state.config);
    } else {
      const editingKey = getEditingProfileKey(state.activePageIndex);
      const editingIdx = state.activeProfileIndexByPage[state.activePageIndex] ?? 0;
      body.innerHTML = renderPages(state.config, {
        activeIdx: state.activePageIndex,
        editingKey,
        editingIdx,
      });
    }
  }

  // ---------- 事件绑定 ----------

  // 保存所有在 shadow / document / window 上注册的 listener 句柄，
  // closeUI 时统一解绑，避免 listener 在已分离的 shadow root 上累计
  // （GC 最终会回收，但显式解绑让释放更及时、语义更清晰）
  const registeredListeners = [];

  function on(target, type, handler, opts) {
    target.addEventListener(type, handler, opts);
    registeredListeners.push({ target, type, handler, opts });
  }

  function off(target, type, handler, opts) {
    target.removeEventListener(type, handler, opts);
    const idx = registeredListeners.findIndex(
      (l) => l.target === target && l.type === type && l.handler === handler
    );
    if (idx >= 0) registeredListeners.splice(idx, 1);
  }

  function showToast(text, type = '') {
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.textContent = text;
    shadow.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  function updateShortcutHint(path) {
    const hint = shadow.querySelector(`[data-shortcut-warning="${path}"]`);
    if (!hint) return;
    const info = getShortcutHintInfo(state.config, path);
    hint.textContent = info.hintText;
    hint.classList.toggle('warn', info.level === 'warn');
    hint.classList.toggle('error', info.level === 'error');
  }

  function refreshShortcutHints() {
    for (const row of SHORTCUT_ROWS) updateShortcutHint(row.path);
  }

  function stopShortcutRecording() {
    const path = state.recordingShortcut;
    if (!path) return;
    const input = shadow.querySelector(`[data-shortcut-recorder="${path}"]`);
    if (input) {
      input.classList.remove('recording');
      input.value = formatShortcutLabel(getPath(state.config, path));
    }
    state.recordingShortcut = null;
    refreshShortcutHints();
  }

  function bindShortcutRecorder() {
    on(shadow, 'click', (e) => {
      const input = e.target.closest?.('[data-shortcut-recorder]');
      if (!input) return;
      const path = input.dataset.shortcutRecorder;
      if (state.recordingShortcut && state.recordingShortcut !== path) {
        stopShortcutRecording();
      }
      state.recordingShortcut = path;
      input.classList.add('recording');
      input.value = '按下组合键…';
      input.focus();
    });

    on(
      shadow,
      'keydown',
      (e) => {
        const path = state.recordingShortcut;
        if (!path) return;
        e.preventDefault();
        e.stopPropagation();

        if (e.key === 'Escape') {
          stopShortcutRecording();
          return;
        }
        if (e.key === 'Backspace' || e.key === 'Delete') {
          const empty = { key: '', code: '', ctrl: false, alt: false, shift: false, meta: false };
          setPath(state.config, path, empty);
          state.recordingShortcut = null;
          const input = shadow.querySelector(`[data-shortcut-recorder="${path}"]`);
          if (input) {
            input.classList.remove('recording');
            input.value = formatShortcutLabel(empty);
          }
          refreshShortcutHints();
          return;
        }
        if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'CapsLock'].includes(e.key)) {
          return;
        }

        const sc = shortcutFromEvent(e);
        if (!sc) return;
        const v = validateShortcut(sc, detectPlatform());
        if (!v.ok) {
          showToast(v.message, 'error');
          const hint = shadow.querySelector(`[data-shortcut-warning="${path}"]`);
          if (hint) {
            hint.textContent = v.message;
            hint.classList.add('error');
          }
          return;
        }
        setPath(state.config, path, sc);
        state.recordingShortcut = null;
        const input = shadow.querySelector(`[data-shortcut-recorder="${path}"]`);
        if (input) {
          input.classList.remove('recording');
          input.value = formatShortcutLabel(sc);
        }
        refreshShortcutHints();
        if (v.level === 'warn') showToast(v.message, 'warn');
      },
      true
    );

    on(shadow, 'focusout', (e) => {
      if (
        state.recordingShortcut &&
        e.target?.dataset?.shortcutRecorder === state.recordingShortcut
      ) {
        stopShortcutRecording();
      }
    });
  }

  function bindGlobal() {
    on(shadow, 'input', (e) => {
      const t = e.target;
      const bind = t.dataset.bind;
      if (!bind) return;
      if (t.type === 'checkbox') {
        setPath(state.config, bind, t.checked);
      } else if (t.type === 'number') {
        setPath(state.config, bind, Number(t.value));
      } else {
        setPath(state.config, bind, t.value);
      }
    });
  }

  function bindSelectorEditor() {
    // 点击 selector 输入框 → 弹出编辑器（用 mousedown 区分拖拽，但拖拽不影响此处）
    on(shadow, 'click', (e) => {
      const t = e.target;
      if (
        t &&
        t.dataset &&
        t.dataset.field === 'selector' &&
        (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')
      ) {
        const pi = Number(t.dataset.pi);
        const fi = Number(t.dataset.fi);
        const page = state.config.PAGE_CONFIGS[pi];
        const profileKey = getEditingProfileKey(pi);
        const field = page?.profiles?.[profileKey]?.fields?.[fi];
        openSelectorEditor({
          shadow,
          host,
          field,
          triggerInput: t,
          showToast,
          on,
          off,
          render,
        });
      }
    });
  }

  function bindTabs() {
    // 委托到 root：每次 render() 会重置 innerHTML，逐按钮绑定会失效
    on(root, 'click', (e) => {
      const btn = e.target.closest('.tabs button');
      if (!btn) return;
      state.activeTab = btn.dataset.tab;
      render();
    });
  }

  function bindActions() {
    on(shadow, 'click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      switch (act) {
        case 'close':
        case 'cancel':
          closeUI();
          return;
        case 'save':
          onSave();
          return;
        case 'test':
          onTest();
          return;
        case 'reset':
          if (confirm('恢复默认配置？当前保存的配置会被覆盖。')) {
            state.config = structuredClone(DEFAULT_CONFIG);
            state.activePageIndex = 0;
            render();
            showToast('已恢复默认（未保存）', 'success');
          }
          return;
        case 'export':
          onExport();
          return;
        case 'import':
          onImport();
          return;
        case 'add-page': {
          const pages = state.config.PAGE_CONFIGS;
          const name = `新页面 ${pages.length + 1}`;
          const usedIds = new Set(pages.map((p) => p.id).filter(Boolean));
          let attempt = 0;
          let id = derivePageId(name, '', pages.length, attempt);
          while (usedIds.has(id)) {
            attempt += 1;
            id = derivePageId(name, '', pages.length, attempt);
          }
          pages.push({
            id,
            name,
            urlPattern: '',
            profiles: { default: { fields: [] } },
          });
          state.activePageIndex = pages.length - 1;
          render();
          return;
        }
        case 'del-page': {
          const idx = Number(btn.dataset.idx);
          if (confirm('删除此页面？')) {
            state.config.PAGE_CONFIGS.splice(idx, 1);
            // activeProfileIndexByPage 按页面下标存，删页面后要同步平移/删除
            const next = {};
            for (const [k, v] of Object.entries(state.activeProfileIndexByPage)) {
              const n = Number(k);
              if (n === idx) continue;
              next[n > idx ? n - 1 : n] = v;
            }
            state.activeProfileIndexByPage = next;
            state.activePageIndex = Math.min(
              Math.max(0, idx),
              Math.max(0, state.config.PAGE_CONFIGS.length - 1)
            );
            render();
          }
          return;
        }
        case 'add-field': {
          const idx = Number(btn.dataset.idx);
          const page = state.config.PAGE_CONFIGS[idx];
          if (!page) return;
          const k = getEditingProfileKey(idx);
          if (!k) return;
          page.profiles[k].fields = page.profiles[k].fields || [];
          page.profiles[k].fields.push({
            selector: '',
            value: getDefaultValueByType('input'),
            type: 'input',
          });
          render();
          return;
        }
        case 'del-field': {
          const pi = Number(btn.dataset.pi);
          const fi = Number(btn.dataset.fi);
          const page = state.config.PAGE_CONFIGS[pi];
          if (!page) return;
          const k = getEditingProfileKey(pi);
          if (!k || !page.profiles[k].fields) return;
          page.profiles[k].fields.splice(fi, 1);
          render();
          return;
        }
        case 'add-profile': {
          const idx = Number(btn.dataset.idx);
          const page = state.config.PAGE_CONFIGS[idx];
          if (!page) return;
          const baseName = 'profile';
          let name = baseName;
          let i = 1;
          while (page.profiles[name]) {
            i += 1;
            name = `${baseName}${i}`;
          }
          page.profiles[name] = { fields: [] };
          const keys = getPageProfileKeys(page);
          setEditingProfileIndex(idx, keys.length - 1);
          render();
          return;
        }
        case 'del-profile': {
          if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
          e.stopPropagation();
          const idx = Number(btn.dataset.idx);
          const pi = Number(btn.dataset.pi);
          const page = state.config.PAGE_CONFIGS[idx];
          if (!page) return;
          const keys = getPageProfileKeys(page);
          if (keys.length <= 1) return;
          const removeKey = keys[pi];
          if (!confirm(`删除 profile “${removeKey}”？其所有字段会丢失。`)) return;
          delete page.profiles[removeKey];
          // 编辑索引回退
          const cur = state.activeProfileIndexByPage[idx] || 0;
          if (cur >= pi) {
            setEditingProfileIndex(idx, Math.max(0, cur - 1));
          }
          render();
          return;
        }
        case 'rename-profile': {
          if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
          e.stopPropagation();
          const idx = Number(btn.dataset.idx);
          const pi = Number(btn.dataset.pi);
          const page = state.config.PAGE_CONFIGS[idx];
          if (!page) return;
          const keys = getPageProfileKeys(page);
          const oldKey = keys[pi];
          if (!oldKey) return;
          const nextName = prompt('重命名 profile', oldKey);
          if (nextName == null) return;
          const newKey = nextName.trim();
          if (!newKey || newKey === oldKey) return;
          if (page.profiles[newKey]) {
            showToast(`profile “${newKey}” 已存在`, 'error');
            return;
          }
          const activeBefore = getActiveProfile(page);
          const rebuilt = {};
          for (const k of keys) {
            rebuilt[k === oldKey ? newKey : k] = page.profiles[k];
          }
          page.profiles = rebuilt;
          if (activeBefore === oldKey) setActiveProfile(page, newKey);
          render();
          return;
        }
        case 'move-field-up':
        case 'move-field-down': {
          const pi = Number(btn.dataset.pi);
          const fi = Number(btn.dataset.fi);
          const page = state.config.PAGE_CONFIGS[pi];
          if (!page) return;
          const k = getEditingProfileKey(pi);
          const fields = k ? page.profiles[k]?.fields : null;
          if (!fields) return;
          const target = act === 'move-field-up' ? fi - 1 : fi + 1;
          if (target < 0 || target >= fields.length) return;
          [fields[fi], fields[target]] = [fields[target], fields[fi]];
          render();
          return;
        }
        case 'cycle-active-profile': {
          const idx = Number(btn.dataset.idx);
          const page = state.config.PAGE_CONFIGS[idx];
          if (!page) return;
          const keys = getPageProfileKeys(page);
          if (keys.length <= 1) return;
          const cur = getActiveProfile(page);
          const curIdx = Math.max(0, keys.indexOf(cur));
          const next = keys[(curIdx + 1) % keys.length];
          setActiveProfile(page, next);
          showToast(`已切到下一 profile：${next}`, 'success');
          render();
          return;
        }
      }
    });

    // 切换选中页面 / 选中 profile
    on(shadow, 'click', (e) => {
      const item = e.target.closest('[data-page]');
      if (item && !e.target.closest('[data-act="select-profile"]') && !e.target.closest('[data-act="del-profile"]')) {
        const idx = Number(item.dataset.page);
        if (Number.isFinite(idx) && idx !== state.activePageIndex) {
          state.activePageIndex = idx;
          render();
        }
      }
      const selectTab = e.target.closest('[data-act="select-profile"]');
      if (selectTab) {
        const idx = Number(selectTab.dataset.idx);
        const pi = Number(selectTab.dataset.pi);
        if (Number.isFinite(idx) && Number.isFinite(pi)) {
          setEditingProfileIndex(idx, pi);
          render();
        }
      }
    });

    // 字段编辑：input / change
    on(shadow, 'input', (e) => {
      const t = e.target;
      if (t.dataset.pageField) {
        const idx = Number(t.dataset.idx);
        const page = state.config.PAGE_CONFIGS[idx];
        if (!page) return;
        page[t.dataset.pageField] = t.value;
        // urlPattern 变化时刷新左侧列表，并标红空值
        if (t.dataset.pageField === 'urlPattern' || t.dataset.pageField === 'name') {
          const listItem = root.querySelector(`[data-page="${idx}"] .${t.dataset.pageField === 'name' ? 'name' : 'url'}`);
          if (listItem) listItem.textContent = t.value;
          if (t.dataset.pageField === 'urlPattern') {
            t.classList.toggle('field-invalid', !t.value.trim());
          }
        }
        return;
      }
      if (t.dataset.field) {
        const pi = Number(t.dataset.pi);
        const fi = Number(t.dataset.fi);
        const page = state.config.PAGE_CONFIGS[pi];
        if (!page) return;
        const k = getEditingProfileKey(pi);
        if (!k || !page.profiles[k] || !page.profiles[k].fields[fi]) return;
        const f = page.profiles[k].fields[fi];
        const key = t.dataset.field;
        if (key === 'type') {
          f.type = t.value;
          // 切换类型时，重置 value 为该类型默认值（保留用户意图：如果旧 value 是该类型的合法值，保留）
          f.value = getDefaultValueByType(t.value);
          render();
          return;
        }
        if (key === 'value') {
          if (t.type === 'checkbox') {
            f.value = t.checked;
          } else if (t.type === 'number') {
            f.value = t.value === '' ? 0 : Number(t.value);
          } else if (f.type === 'cascader') {
            try {
              f.value = JSON.parse(t.value);
            } catch {
              // 解析中时暂存原值，避免破坏
              return;
            }
          } else if (f.type === 'checkbox') {
            // 文本框：true / false（单元素）或 ["a","b"]（组多选）
            const raw = (t.value || '').trim();
            if (raw === 'true') f.value = true;
            else if (raw === 'false') f.value = false;
            else if (raw === '') f.value = false;
            else if (raw.startsWith('[')) {
              try {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                  f.value = parsed;
                } else {
                  f.value = raw; // 非数组，留作字符串
                }
              } catch {
                f.value = raw; // JSON 未完成，暂存
              }
            } else {
              // 普通字符串：作为 group 内 label/value 匹配用
              f.value = raw;
            }
          } else {
            f.value = t.value;
          }
          return;
        }
        if (key === 'parallelGroup') {
          // 空串视为未分组：删除属性，避免 export JSON 里出现 ""
          const raw = (t.value || '').trim();
          if (raw) f.parallelGroup = raw;
          else delete f.parallelGroup;
          return;
        }
        if (key === 'selector') {
          const raw = t.value || '';
          // 用户经常粘贴 HTML 片段（从 DevTools "Copy outerHTML"）当 selector 用。
          // 提示一下，并把可见输入框标红。
          if (looksLikeHtml(raw)) {
            showToast('看起来是 HTML 片段；selector 应该是 CSS 选择器（#id / .class / [name=...]）', 'warn');
            t.classList.add('field-invalid');
          } else {
            t.classList.remove('field-invalid');
          }
          f.selector = raw;
          return;
        }
        f[key] = t.value;
      }
    });
  }

  function onSave() {
    state.config = normalizeConfig(state.config);
    if (saveStoredConfig(state.config)) {
      // 通知页面重新加载配置
      window.dispatchEvent(new CustomEvent('autofill:config-updated'));
      const emptyPatternPages = state.config.PAGE_CONFIGS.filter(
        (p) => !String(p.urlPattern ?? '').trim()
      ).length;
      if (emptyPatternPages > 0) {
        showToast('已保存（有页面未填写 URL 匹配，不会生效）', 'warn');
      } else {
        showToast('已保存', 'success');
      }
    } else {
      showToast('保存失败', 'error');
    }
  }

  function onTest() {
    // 走事件把 UI 内配置作为临时覆盖传给入口；入口在填充结束后立即恢复全局覆盖，
    // 不再永久污染 window.__AUTOFILL_CONFIG__。
    const editingKey = getEditingProfileKey(state.activePageIndex);
    window.dispatchEvent(
      new CustomEvent('autofill:execute-fill', {
        detail: { profile: editingKey, config: state.config },
      })
    );
  }

  function onExport() {
    const json = exportConfigJson(state.config);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `autofill-config-${Date.now()}.json`;
    shadow.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('已导出', 'success');
  }

  function onImport() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (!file) {
        input.remove();
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        input.remove();
        try {
          const imported = importConfigJson(reader.result);
          state.config = imported;
          state.activePageIndex = 0;
          render();
          showToast('已导入（未保存）', 'success');
        } catch (e) {
          showToast(`导入失败：${e.message}`, 'error');
        }
      };
      reader.onerror = () => {
        input.remove();
        showToast('读取文件失败', 'error');
      };
      reader.readAsText(file);
    });
    shadow.appendChild(input);
    input.click();
  }

  function closeUI() {
    // 解绑所有已注册的 listener（包括 selector-modal 在 document 上挂的 keydown）
    while (registeredListeners.length > 0) {
      const { target, type, handler, opts } = registeredListeners.pop();
      target.removeEventListener(type, handler, opts);
    }
    host.remove();
    if (activeHost === host) activeHost = null;
    if (activeCleanup === closeUI) activeCleanup = null;
  }

  // ---------- 启动 ----------

  render();
  bindTabs();
  bindGlobal();
  bindShortcutRecorder();
  bindActions();
  bindSelectorEditor();

  document.body.appendChild(host);
  activeHost = host;
  activeCleanup = closeUI;
}

export { mountFloatingButton } from './floating-button.js';
