/**
 * 配置页 / 选择器弹窗的 Shadow DOM 样式
 */

export const STYLES = `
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
.form-row input.field-invalid { border-color: #f56c6c; background: #fef0f0; }
.btn[disabled] { opacity: 0.4; cursor: not-allowed; }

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
.fields-table .act-col { width: 108px; text-align: center; }
.fields-table .act-col .btn { padding: 2px 4px; font-size: 11px; }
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
.profile-tab .x.rename { color: #409eff; }
.profile-tab.active .x.rename { color: #fff; }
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
