/**
 * 配置页 HTML 渲染（纯函数，不持有状态）
 */

import { getActiveProfile } from '../config-storage.js';
import { FIELD_TYPES, getFieldTypeLabel } from '../config-types.js';
import {
  detectPlatform,
  formatShortcutLabel,
  validateShortcut,
  findShortcutConflicts,
} from '../shortcuts.js';
import { escapeHtml, escapeAttr, getPath } from './helpers.js';

export const SHORTCUT_ROWS = [
  {
    path: 'SHORTCUT',
    label: '快捷键触发键',
    description: '输入框聚焦时不触发；点击后按下新的组合键，Backspace 清空（禁用）',
  },
  {
    path: 'SHORTCUT_PROFILE_SWITCH',
    label: '切换 profile 快捷键',
    description: '同一页面有 ≥2 个 profile 时循环切到下一个；输入框聚焦时也可用',
  },
  {
    path: 'SHORTCUT_OPEN_CONFIG',
    label: '打开配置页快捷键',
    description: '点击后按下新的组合键；Backspace 清空（禁用）',
  },
];

export function shortcutRowMeta(path) {
  return SHORTCUT_ROWS.find((r) => r.path === path);
}

export function getShortcutHintInfo(cfg, path) {
  const shortcut = getPath(cfg, path);
  const v = validateShortcut(shortcut, detectPlatform());
  const conflicts = findShortcutConflicts({
    SHORTCUT: cfg.SHORTCUT,
    SHORTCUT_PROFILE_SWITCH: cfg.SHORTCUT_PROFILE_SWITCH,
    SHORTCUT_OPEN_CONFIG: cfg.SHORTCUT_OPEN_CONFIG,
  });
  const messages = [];
  if (v.message) messages.push(v.message);
  const others = conflicts[path] || [];
  if (others.length > 0) {
    const labels = others.map((p) => shortcutRowMeta(p)?.label || p).join('、');
    messages.push(`与「${labels}」重复，请更换其中一个`);
  }
  const level = v.level === 'error' ? 'error' : messages.length > 0 ? 'warn' : 'info';
  const fallback =
    shortcutRowMeta(path)?.description ||
    '点击后按下新的组合键；Backspace 清空（禁用）';
  return {
    level,
    hintText: messages.length > 0 ? messages.join('；') : fallback,
  };
}

function renderShortcutRow(cfg, path) {
  const meta = shortcutRowMeta(path);
  const shortcut = getPath(cfg, path);
  const info = getShortcutHintInfo(cfg, path);
  const hintText = info.hintText || meta.description;
  const cls = info.level === 'warn' ? 'warn' : info.level === 'error' ? 'error' : '';
  return `
      <div class="form-row" style="align-items:flex-start">
        <label>${escapeHtml(meta.label)}</label>
        <div style="flex:1">
          <input type="text" readonly class="shortcut-recorder" data-shortcut-recorder="${path}" value="${escapeAttr(formatShortcutLabel(shortcut))}" title="点击后按下新的组合键；Backspace 清空（禁用）"/>
          <div class="hint shortcut-warning ${cls}" data-shortcut-warning="${path}">${escapeHtml(hintText)}</div>
        </div>
      </div>
    `;
}

export function renderGlobal(cfg) {
  return `
      <div class="form-row">
        <label>页面加载自动填充</label>
        <label style="width:auto"><input type="checkbox" data-bind="AUTO_FILL_ON_LOAD" ${cfg.AUTO_FILL_ON_LOAD ? 'checked' : ''}/> 开启后等待元素出现自动填</label>
      </div>
      <div class="form-row">
        <label>显示浮动按钮</label>
        <label style="width:auto"><input type="checkbox" data-bind="SHOW_FLOATING_BUTTON" ${cfg.SHOW_FLOATING_BUTTON !== false ? 'checked' : ''}/> 页面右下角显示配置入口 ⚙（关闭后仍可用快捷键打开）</label>
      </div>
      ${SHORTCUT_ROWS.map((row) => renderShortcutRow(cfg, row.path)).join('')}
    `;
}

export function renderPages(cfg, { activeIdx, editingKey, editingIdx }) {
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
              ? renderPageDetail(active, activeIdx, cfg, editingKey, editingIdx)
              : '<div class="empty">请选择左侧一个页面进行编辑</div>'
          }
        </div>
      </div>
    `;
}

function renderPageDetail(page, idx, cfg, editingKey, editingIdx) {
  const profileKeys = page.profiles ? Object.keys(page.profiles) : [];
  const profile = editingKey ? page.profiles?.[editingKey] : null;
  const fields = profile?.fields || [];
  const persistedActive = getActiveProfile(page);
  const shortcutLabel = formatShortcutLabel(cfg.SHORTCUT_PROFILE_SWITCH);
  const tabs = profileKeys
    .map((k, ki) => {
      const isEditing = ki === editingIdx;
      const isPersisted = k === persistedActive;
      const canDel = profileKeys.length > 1;
      return `
          <span class="profile-tab ${isEditing ? 'active' : ''}" data-act="select-profile" data-idx="${idx}" data-pi="${ki}" title="${escapeAttr(k)}${isPersisted ? '（运行时激活）' : ''}">
            <span class="name">${escapeHtml(k)}</span>
            ${isPersisted ? '<span class="badge">激活</span>' : ''}
            <span class="x rename" data-act="rename-profile" data-idx="${idx}" data-pi="${ki}" title="重命名此 profile">✎</span>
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
        <input type="text" class="${String(page.urlPattern ?? '').trim() ? '' : 'field-invalid'}" data-page-field="urlPattern" data-idx="${idx}" value="${escapeAttr(String(page.urlPattern ?? ''))}" placeholder="如 /order/apply 或 /\\/order\\/(apply|edit)/"/>
        <span class="hint">字符串包含匹配，或 <code>/regex/</code>；不能为空</span>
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
          <button type="button" class="btn sm" data-act="move-field-up" data-pi="${pageIdx}" data-fi="${fieldIdx}" title="上移" ${fieldIdx === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="btn sm" data-act="move-field-down" data-pi="${pageIdx}" data-fi="${fieldIdx}" title="下移">↓</button>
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

export function valueHint(type) {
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
