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
  clearStoredConfig,
  normalizeConfig,
  exportConfigJson,
  importConfigJson,
  getActiveProfile,
  setActiveProfile,
} from './config-storage.js';
import { DEFAULT_CONFIG } from './config.js';
import { FIELD_TYPES, getDefaultValueByType, getFieldTypeLabel } from './config-types.js';
import {
  detectPlatform,
  formatShortcutLabel,
  shortcutFromEvent,
  validateShortcut,
} from './shortcuts.js';
import {
  generateSelectorCandidates,
  getLabelTextForElement,
  recommendFieldType,
} from './selector-generator.js';
import { pickElementFromPage } from './element-picker.js';

const STYLES = `
* { box-sizing: border-box; }
:root, :host { all: initial; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }

.backdrop {
  position: fixed; inset: 0;
  background: rgba(0, 0, 0, 0.4);
  z-index: 2147483646;
  display: flex; align-items: center; justify-content: center;
}
.modal {
  width: min(1100px, 95vw); max-height: 90vh;
  background: #fff; color: #222;
  border-radius: 8px; box-shadow: 0 10px 40px rgba(0,0,0,.3);
  display: flex; flex-direction: column; overflow: hidden;
  font-size: 14px;
}
.header {
  padding: 12px 16px; background: #409eff; color: #fff;
  display: flex; justify-content: space-between; align-items: center;
}
.header h2 { margin: 0; font-size: 16px; font-weight: 600; }
.header button {
  background: transparent; color: #fff; border: 0; cursor: pointer;
  font-size: 20px; line-height: 1;
}
.tabs {
  display: flex; border-bottom: 1px solid #eee; background: #fafafa;
}
.tabs button {
  flex: 1; padding: 10px; border: 0; background: transparent; cursor: pointer;
  font-size: 14px; color: #606266;
}
.tabs button.active { background: #fff; color: #409eff; border-bottom: 2px solid #409eff; }
.body { flex: 1; overflow: auto; padding: 16px; }
.footer {
  padding: 12px 16px; border-top: 1px solid #eee; background: #fafafa;
  display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap;
}
.btn {
  padding: 6px 14px; border: 1px solid #dcdfe6; background: #fff; border-radius: 4px;
  cursor: pointer; font-size: 13px; color: #606266;
}
.btn:hover { border-color: #409eff; color: #409eff; }
.btn.primary { background: #409eff; color: #fff; border-color: #409eff; }
.btn.primary:hover { background: #66b1ff; color: #fff; }
.btn.danger { color: #f56c6c; border-color: #fbc4c4; }
.btn.danger:hover { background: #f56c6c; color: #fff; }
.btn.sm { padding: 3px 8px; font-size: 12px; }

.form-row { display: flex; align-items: center; margin-bottom: 12px; gap: 8px; }
.form-row label { width: 110px; color: #606266; flex-shrink: 0; }
.form-row input[type=text], .form-row input[type=number], .form-row select, .form-row textarea {
  flex: 1; padding: 6px 10px; border: 1px solid #dcdfe6; border-radius: 4px;
  font-size: 13px;
}
.form-row textarea { min-height: 60px; resize: vertical; font-family: inherit; }
.form-row .hint { color: #909399; font-size: 12px; }

.split { display: flex; gap: 16px; height: 100%; }
.list-pane { width: 240px; border-right: 1px solid #eee; padding-right: 12px; display: flex; flex-direction: column; }
.list-pane .list { flex: 1; overflow: auto; margin-bottom: 8px; }
.list-item {
  padding: 8px 10px; border-radius: 4px; cursor: pointer; margin-bottom: 4px;
  border: 1px solid transparent;
}
.list-item:hover { background: #f5f7fa; }
.list-item.active { background: #ecf5ff; border-color: #b3d8ff; color: #409eff; }
.list-item .name { font-weight: 500; }
.list-item .url { font-size: 11px; color: #909399; margin-top: 2px; word-break: break-all; }
.detail-pane { flex: 1; overflow: auto; }

.fields-table { width: 100%; border-collapse: collapse; margin-top: 8px; table-layout: fixed; }
.fields-table th { text-align: left; padding: 6px; background: #f5f7fa; font-size: 12px; color: #606266; font-weight: 600; }
.fields-table td { padding: 4px; border-bottom: 1px solid #eee; vertical-align: top; }
.fields-table input, .fields-table select {
  width: 100%; padding: 4px 6px; border: 1px solid #dcdfe6; border-radius: 3px; font-size: 12px;
  box-sizing: border-box; min-width: 0;
}
.fields-table input[data-field="selector"] {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
}
.fields-table .type-col { width: 120px; }
.fields-table .selector-col { width: auto; }
.fields-table .group-col { width: 90px; }
.fields-table .value-col { width: 180px; }
.fields-table .act-col { width: 60px; text-align: center; }
.fields-table .hint { color: #909399; font-size: 11px; margin-top: 2px; word-wrap: break-word; }
.fields-table .value-col .hint { white-space: normal; }

.empty { color: #909399; text-align: center; padding: 40px 0; font-size: 13px; }

.profile-tabs {
  display: flex; gap: 6px; align-items: center;
  margin: 0 0 8px 0; flex-wrap: wrap;
}
.profile-tab {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 4px 10px; border: 1px solid #dcdfe6; background: #fff; border-radius: 14px;
  cursor: pointer; font-size: 12px; color: #606266;
  user-select: none;
}
.profile-tab:hover { border-color: #409eff; color: #409eff; }
.profile-tab.active { background: #409eff; color: #fff; border-color: #409eff; }
.profile-tab .badge {
  font-size: 10px; padding: 1px 5px; border-radius: 8px;
  background: #67c23a; color: #fff;
}
.profile-tab.active .badge { background: rgba(255,255,255,.3); }
.profile-tab .x {
  margin-left: 2px; color: #f56c6c; font-weight: 700; opacity: 0.6;
}
.profile-tab.active .x { color: #fff; opacity: 0.8; }
.profile-tab .x:hover { opacity: 1; }
.profile-tabs .add-btn {
  border-style: dashed; background: transparent;
}
.profile-hint { color: #909399; font-size: 11px; margin-bottom: 8px; }

.selector-clickable {
  cursor: pointer !important;
  background: #fafbfc;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
  font-size: 12px !important;
}
.selector-clickable:hover { border-color: #409eff; background: #ecf5ff; }
.fields-table input.field-invalid { color: #f56c6c; border-color: #f56c6c; background: #fef0f0; }

.selector-overlay {
  position: fixed; inset: 0;
  background: rgba(0,0,0,.5);
  z-index: 2147483647;
  display: flex; align-items: center; justify-content: center;
}
.selector-modal {
  width: 760px; max-width: 92vw;
  background: #fff; color: #222;
  border-radius: 8px;
  box-shadow: 0 10px 40px rgba(0,0,0,.35);
  padding: 16px;
  display: flex; flex-direction: column; gap: 10px;
}
.selector-modal h3 { margin: 0; font-size: 14px; color: #303133; font-weight: 600; }
.selector-modal textarea {
  width: 100%; min-height: 140px;
  padding: 10px 12px;
  border: 1px solid #dcdfe6; border-radius: 4px;
  font: 13px/1.5 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  box-sizing: border-box;
  resize: vertical;
}
.selector-modal textarea:focus { outline: 0; border-color: #409eff; }
.selector-modal .hint { color: #909399; font-size: 12px; }
.selector-modal .actions {
  display: flex; gap: 8px; justify-content: flex-end;
}
.selector-toolbar {
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
}
.selector-candidates {
  display: flex; flex-direction: column; gap: 4px;
  max-height: 170px; overflow: auto;
  padding: 8px; border: 1px solid #e4e7ed; border-radius: 4px; background: #fafafa;
}
.candidate-item {
  display: flex; align-items: center; gap: 8px; cursor: pointer;
  padding: 4px 6px; border-radius: 3px; font-size: 12px;
}
.candidate-item:hover { background: #ecf5ff; }
.candidate-item input { margin: 0; }
.candidate-item code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  color: #303133; word-break: break-all;
}
.candidate-meta { color: #909399; font-size: 11px; white-space: nowrap; }
.selector-modal .form-row { margin: 0; }
.selector-modal .form-row input[type=text] {
  flex: 1; padding: 6px 10px; border: 1px solid #dcdfe6; border-radius: 4px;
  font-size: 13px; box-sizing: border-box;
}

.shortcut-group { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.shortcut-group label { width: auto; display: inline-flex; align-items: center; gap: 4px; }

.shortcut-recorder {
  cursor: pointer !important;
  background: #fafbfc;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
  font-size: 12px !important;
}
.shortcut-recorder:hover { border-color: #409eff; background: #ecf5ff; }
.shortcut-recorder.recording {
  border-color: #409eff !important;
  background: #ecf5ff !important;
  color: #409eff;
}
.shortcut-warning { margin-top: 4px; }
.shortcut-warning.warn { color: #e6a23c; }
.shortcut-warning.error { color: #f56c6c; }

.toast {
  position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
  background: rgba(0,0,0,.8); color: #fff; padding: 8px 16px; border-radius: 4px;
  font-size: 13px; z-index: 2147483647;
}
.toast.error { background: #f56c6c; }
.toast.success { background: #67c23a; }
.toast.warn { background: #e6a23c; }
`;

/**
 * 打开配置页（同一时间只允许一个实例）
 */
let activeHost = null;

export function openConfigUI() {
  if (activeHost) {
    activeHost.remove();
    activeHost = null;
  }

  const initial = loadStoredConfig()
    ? normalizeConfig(loadStoredConfig())
    : structuredClone(DEFAULT_CONFIG);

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
      body.innerHTML = renderPages(state.config, state.activePageIndex);
    }
  }

  function renderShortcutRow(cfg, label, path, description) {
    const shortcut = getPath(cfg, path);
    const v = validateShortcut(shortcut, detectPlatform());
    const hintText = v.message || description;
    return `
      <div class="form-row" style="align-items:flex-start">
        <label>${escapeHtml(label)}</label>
        <div style="flex:1">
          <input type="text" readonly class="shortcut-recorder" data-shortcut-recorder="${path}" value="${escapeAttr(formatShortcutLabel(shortcut))}" title="点击后按下新的组合键；Backspace 清空（禁用）"/>
          <div class="hint shortcut-warning ${v.level === 'warn' ? 'warn' : ''}" data-shortcut-warning="${path}">${escapeHtml(hintText)}</div>
        </div>
      </div>
    `;
  }

  function renderGlobal(cfg) {
    return `
      <div class="form-row">
        <label>页面加载自动填充</label>
        <label style="width:auto"><input type="checkbox" data-bind="AUTO_FILL_ON_LOAD" ${cfg.AUTO_FILL_ON_LOAD ? 'checked' : ''}/> 开启后等待元素出现自动填</label>
      </div>
      ${renderShortcutRow(cfg, '快捷键触发键', 'SHORTCUT', '输入框聚焦时不触发；点击后按下新的组合键，Backspace 清空（禁用）')}
      ${renderShortcutRow(cfg, '切换 profile 快捷键', 'SHORTCUT_PROFILE_SWITCH', '同一页面有 ≥2 个 profile 时循环切到下一个；输入框聚焦时也可用')}
      ${renderShortcutRow(cfg, '打开配置页快捷键', 'SHORTCUT_OPEN_CONFIG', '点击后按下新的组合键；Backspace 清空（禁用）')}
    `;
  }

  function renderPages(cfg, activeIdx) {
    const pages = cfg.PAGE_CONFIGS || [];
    const active = pages[activeIdx];
    return `
      <div class="split">
        <div class="list-pane">
          <div class="list">
            ${pages.length === 0
              ? '<div class="empty">还没有配置，点击下方新增</div>'
              : pages
                  .map(
                    (p, i) => `
                <div class="list-item ${i === activeIdx ? 'active' : ''}" data-page="${i}">
                  <div class="name">${escapeHtml(p.name || '(未命名)')}</div>
                  <div class="url">${escapeHtml(String(p.urlPattern ?? ''))}</div>
                </div>
              `
                  )
                  .join('')}
          </div>
          <button type="button" class="btn primary sm" data-act="add-page">+ 新增页面</button>
        </div>
        <div class="detail-pane">
          ${
            active
              ? renderPageDetail(active, activeIdx)
              : '<div class="empty">请选择左侧一个页面进行编辑</div>'
          }
        </div>
      </div>
    `;
  }

  function renderPageDetail(page, idx) {
    const profileKeys = getPageProfileKeys(page);
    const editingKey = getEditingProfileKey(idx);
    const editingIdx = state.activeProfileIndexByPage[idx] || 0;
    const profile = editingKey ? page.profiles[editingKey] : null;
    const fields = profile?.fields || [];
    const persistedActive = getActiveProfile(page);
    const shortcutLabel = formatShortcutLabel(
      state.config.SHORTCUT_PROFILE_SWITCH
    );
    const tabs = profileKeys
      .map((k, ki) => {
        const isEditing = ki === editingIdx;
        const isPersisted = k === persistedActive;
        const canDel = profileKeys.length > 1;
        return `
          <span class="profile-tab ${isEditing ? 'active' : ''}" data-act="select-profile" data-idx="${idx}" data-pi="${ki}" title="${escapeAttr(k)}${isPersisted ? '（运行时激活）' : ''}">
            <span class="name">${escapeHtml(k)}</span>
            ${isPersisted ? '<span class="badge">激活</span>' : ''}
            ${canDel ? `<span class="x" data-act="del-profile" data-idx="${idx}" data-pi="${ki}" title="删除此 profile">×</span>` : ''}
          </span>
        `;
      })
      .join('');
    return `
      <div class="form-row">
        <label>页面名称</label>
        <input type="text" data-page-field="name" data-idx="${idx}" value="${escapeAttr(page.name || '')}"/>
      </div>
      <div class="form-row">
        <label>URL 匹配</label>
        <input type="text" data-page-field="urlPattern" data-idx="${idx}" value="${escapeAttr(String(page.urlPattern ?? ''))}"/>
        <span class="hint">字符串包含匹配，或 <code>/regex/</code></span>
      </div>
      <div class="form-row" style="align-items:flex-start">
        <label>Profiles</label>
        <div style="flex:1">
          <div class="profile-tabs">
            ${tabs}
            <span class="profile-tab add-btn" data-act="add-profile" data-idx="${idx}" title="新建 profile">+ 新建</span>
            ${
              profileKeys.length >= 2
                ? `<span class="profile-tab add-btn" data-act="cycle-active-profile" data-idx="${idx}" title="把运行时激活态切到下一个 profile（模拟快捷键 ${escapeAttr(shortcutLabel)}）">⤵ 切到下一激活</span>`
                : ''
            }
          </div>
          <div class="profile-hint">
            编辑中的 profile：<b>${escapeHtml(editingKey || '')}</b>。<br>
            运行时激活态（持久化）以 <span style="color:#67c23a">激活</span> 标记；按 <code>${escapeHtml(shortcutLabel)}</code> 或点上面的"切到下一激活"循环切换。
          </div>
          <table class="fields-table">
            <colgroup>
              <col class="type-col"><col class="selector-col"><col class="group-col"><col class="value-col"><col class="act-col">
            </colgroup>
            <thead>
              <tr><th class="type-col">类型</th><th class="selector-col">选择器 (CSS)</th><th class="group-col">并行组</th><th class="value-col">值</th><th class="act-col">操作</th></tr>
            </thead>
            <tbody>
              ${fields.map((f, fi) => renderFieldRow(f, idx, fi)).join('')}
              ${
                fields.length === 0
                  ? '<tr><td colspan="5" class="empty" style="padding:16px">当前 profile 还没有字段，点击下方新增</td></tr>'
                  : ''
              }
            </tbody>
          </table>
          <button type="button" class="btn sm" data-act="add-field" data-idx="${idx}" style="margin-top:8px">+ 新增字段</button>
          <button type="button" class="btn danger sm" data-act="del-page" data-idx="${idx}" style="margin-top:8px;float:right">删除此页面</button>
        </div>
      </div>
    `;
  }

  function renderFieldRow(field, pageIdx, fieldIdx) {
    const type = field.type || 'input';
    const opts = FIELD_TYPES.map(
      (t) =>
        `<option value="${t.value}" ${t.value === type ? 'selected' : ''}>${escapeHtml(t.label)}</option>`
    ).join('');
    // selector 的 title：优先用 type 的用法提示（hover 看完整说明），
    // 没提示时回退到 "点击展开编辑"。行内的 hint div 已去掉以释放列宽。
    const baseTitle = valueHint(type) || '点击展开编辑';
    const selectorTitle = field.labelText
      ? `${baseTitle}（label 兜底：${field.labelText}）`
      : baseTitle;
    return `
      <tr data-field-row="${fieldIdx}">
        <td class="type-col">
          <select data-field="type" data-pi="${pageIdx}" data-fi="${fieldIdx}">${opts}</select>
        </td>
        <td class="selector-col">
          <input type="text" data-field="selector" data-pi="${pageIdx}" data-fi="${fieldIdx}" value="${escapeAttr(field.selector || '')}" placeholder="#id / .class / [name=...]" class="selector-clickable" title="${escapeAttr(selectorTitle)}"/>
        </td>
        <td class="group-col">
          <input type="text" data-field="parallelGroup" data-pi="${pageIdx}" data-fi="${fieldIdx}" value="${escapeAttr(field.parallelGroup || '')}" placeholder="(顺序)" title="同名字段并行填充；空 = 按顺序"/>
        </td>
        <td class="value-col">
          ${renderValueInput(field, pageIdx, fieldIdx)}
        </td>
        <td class="act-col">
          <button type="button" class="btn danger sm" data-act="del-field" data-pi="${pageIdx}" data-fi="${fieldIdx}">删除</button>
        </td>
      </tr>
    `;
  }

  function renderValueInput(field, pageIdx, fieldIdx) {
    const v = field.value;
    const t = field.type || 'input';
    const baseAttrs = `data-field="value" data-pi="${pageIdx}" data-fi="${fieldIdx}"`;
    if (t === 'switch') {
      const checked = !!v ? 'checked' : '';
      return `<label style="display:flex;align-items:center;gap:6px;padding-top:6px"><input type="checkbox" ${baseAttrs} ${checked}/> ${escapeHtml(getFieldTypeLabel(t))}</label>`;
    }
    if (t === 'checkbox') {
      // 兼容 bool（单元素）和 数组（组多选）：用文本框 + 占位符提示两种用法
      let displayValue;
      if (typeof v === 'boolean') displayValue = v ? 'true' : 'false';
      else if (Array.isArray(v)) displayValue = JSON.stringify(v);
      else displayValue = String(v ?? '');
      return `<input type="text" ${baseAttrs} value="${escapeAttr(displayValue)}" placeholder="true / false  或  [&quot;a&quot;,&quot;b&quot;]"/>`;
    }
    if (t === 'radio') {
      // 单个 radio 文本框：true 或匹配 value 的字符串；组内也是字符串匹配
      let displayValue;
      if (typeof v === 'boolean') displayValue = v ? 'true' : 'false';
      else displayValue = String(v ?? '');
      return `<input type="text" ${baseAttrs} value="${escapeAttr(displayValue)}" placeholder="true 或 radio 的 value"/>`;
    }
    if (t === 'range' || t === 'slider' || t === 'input-number') {
      return `<input type="number" ${baseAttrs} value="${escapeAttr(String(v ?? 0))}"/>`;
    }
    if (t === 'cascader') {
      const arrStr = JSON.stringify(v || []);
      return `<input type="text" ${baseAttrs} value='${escapeAttr(arrStr)}' placeholder='["level1","level2"]' title="字符串（单值路径）或 JSON 数组"/>`;
    }
    return `<input type="text" ${baseAttrs} value="${escapeAttr(String(v ?? ''))}"/>`;
  }

  function valueHint(type) {
    switch (type) {
      case 'select':
        return 'value 匹配 data-value 或选项文本';
      case 'radio':
        return 'true 选中该 radio；其他值匹配 input.value；组内按 value/label';
      case 'checkbox':
        return 'true / false 切换；JSON 数组勾选复选框组';
      case 'switch':
        return 'true / false';
      case 'range':
      case 'slider':
      case 'input-number':
        return '数字';
      case 'cascader':
        return '字符串（取匹配路径）或 ["level1","level2"]';
      case 'date':
      case 'datetime':
      case 'time':
        return '字符串，如 2026-09-21 / 12:30:00';
      default:
        return '';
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

  /**
   * 简单嗅探：用户经常从 DevTools 复制 outerHTML 当 selector 粘贴进来。
   * 真实场景里的 CSS selector 几乎不会以 "<" 或 "</" 开头。
   * （不能 100% 准 —— 比如组合符 [data-x="<"] 是合法 CSS 不过极度罕见）
   */
  function looksLikeHtml(s) {
    if (!s) return false;
    const trimmed = s.trim();
    return /^<[a-zA-Z!]/.test(trimmed) || /^<\/[a-zA-Z]/.test(trimmed);
  }

  function updateShortcutHint(path) {
    const hint = shadow.querySelector(`[data-shortcut-warning="${path}"]`);
    if (!hint) return;
    const v = validateShortcut(getPath(state.config, path), detectPlatform());
    hint.textContent = v.message || '点击后按下新的组合键；Backspace 清空（禁用）';
    hint.classList.toggle('warn', v.level === 'warn');
    hint.classList.toggle('error', v.level === 'error');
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
    updateShortcutHint(path);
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
          updateShortcutHint(path);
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
        updateShortcutHint(path);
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
        openSelectorEditor(t);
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
        case 'add-page':
          state.config.PAGE_CONFIGS.push({
            name: `新页面 ${state.config.PAGE_CONFIGS.length + 1}`,
            urlPattern: '',
            fields: [],
          });
          state.activePageIndex = state.config.PAGE_CONFIGS.length - 1;
          render();
          return;
        case 'del-page': {
          const idx = Number(btn.dataset.idx);
          if (confirm('删除此页面？')) {
            state.config.PAGE_CONFIGS.splice(idx, 1);
            state.activePageIndex = Math.max(0, idx - 1);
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
        // urlPattern 变化时刷新左侧列表
        if (t.dataset.pageField === 'urlPattern' || t.dataset.pageField === 'name') {
          const listItem = root.querySelector(`[data-page="${idx}"] .${t.dataset.pageField === 'name' ? 'name' : 'url'}`);
          if (listItem) listItem.textContent = t.value;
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
    if (saveStoredConfig(state.config)) {
      // 通知页面重新加载配置
      window.dispatchEvent(new CustomEvent('autofill:config-updated'));
      showToast('已保存', 'success');
    } else {
      showToast('保存失败', 'error');
    }
  }

  function openSelectorEditor(triggerInput) {
    if (!triggerInput) return;
    const pi = Number(triggerInput.dataset.pi);
    const fi = Number(triggerInput.dataset.fi);
    const page = state.config.PAGE_CONFIGS[pi];
    const profileKey = getEditingProfileKey(pi);
    const field = page?.profiles?.[profileKey]?.fields?.[fi];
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

function onTest() {
    // 临时把当前 UI 内配置应用到 window，再触发填充
    window.__AUTOFILL_CONFIG__ = state.config;
    const editingKey = getEditingProfileKey(state.activePageIndex);
    window.dispatchEvent(
      new CustomEvent('autofill:execute-fill', { detail: { profile: editingKey } })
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
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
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
  }

  // ---------- 工具 ----------

  function getPath(obj, path) {
    const keys = path.split('.');
    let cur = obj;
    for (const k of keys) {
      if (cur == null || typeof cur !== 'object') return undefined;
      cur = cur[k];
    }
    return cur;
  }

  function setPath(obj, path, value) {
    const keys = path.split('.');
    let cur = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      if (cur[keys[i]] == null || typeof cur[keys[i]] !== 'object') cur[keys[i]] = {};
      cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = value;
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  const escapeAttr = escapeHtml;

  // ---------- 启动 ----------

  render();
  bindTabs();
  bindGlobal();
  bindShortcutRecorder();
  bindActions();
  bindSelectorEditor();

  document.body.appendChild(host);
  activeHost = host;
}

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

/**
 * 创建浮动按钮（可拖动，位置持久化）
 */
export function mountFloatingButton() {
  if (!document.body) return;
  if (document.querySelector('[data-autofill-fab]')) return;

  const btn = document.createElement('button');
  btn.setAttribute('data-autofill-fab', '');
  btn.setAttribute('aria-label', '自动填充配置');
  btn.textContent = '⚙';
  btn.title = '自动填充配置 · Cmd+Ctrl+Shift+K（可拖动）';

  const saved = readFabPosition();
  const pos = saved || defaultFabPosition();
  btn.style.cssText = [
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

  document.body.appendChild(btn);
}
