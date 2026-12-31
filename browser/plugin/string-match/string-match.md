# 字符串匹配（组合键关键词检查器）

该脚本允许通过自定义组合键（默认 `Ctrl+Alt+O`），在指定的页面区域中快速检查预设关键词是否全部存在，并在页面右上角给出清晰的提示。

- **多站点规则**：按当前 URL（包含匹配或正则）选择不同的 `selectors` / `strings` / `combo`
- **实时查询**：每次按下快捷键时重新 `querySelectorAll`，AJAX / SPA 后加载的内容也能被检查到
- **不区分大小写**：匹配前统一转小写
- **轻量**：`@grant none`，不依赖任何管理器特权 API

> 安装方式：Tampermonkey → 新建脚本 → 粘贴下面整段代码并保存。**Chrome 138+** 还需要到 `chrome://extensions` → Tampermonkey 详情页打开 **Allow User Scripts** 开关（旧版 Chrome 打开开发者模式），否则脚本不会执行。

```javascript
// ==UserScript==
// @name         组合键关键词检查器 Pro
// @namespace    http://tampermonkey.net/
// @version      2.1
// @description  按下组合键在指定区域内检查关键词（支持按域名/URL多配置）
// @author       worldluoji
// @match        *://*/*
// @grant        none
// @run-at       document-idle
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  // ==================== 配置区域（请根据需要修改） ====================

  // ---------- 默认全局组合键 ----------
  // 注意：Mac 上 Command 键对应 metaKey: true，Option 键对应 altKey: true
  // code 为 KeyboardEvent.code，优先用它匹配（macOS 上 Option+O 的 event.key 会变成 'ø'）
  const DEFAULT_COMBO = {
    ctrlKey: true,
    altKey: true,
    shiftKey: false,
    metaKey: false,
    key: 'o',
    code: 'KeyO',
  };

  // ---------- 默认配置（当没有规则匹配时使用） ----------
  const DEFAULT_SELECTORS = ['body'];
  const DEFAULT_STRINGS = ['示例关键词1', '示例关键词2'];

  // ---------- 按域名/URL 的独立配置规则 ----------
  // 每条规则包含：
  //   match    : 字符串（包含匹配）或正则表达式（匹配当前页面 URL），按数组顺序取第一条命中的规则
  //   selectors: 在该页面下使用的 DOM 选择器数组
  //   strings  : 在该页面下需要检查的关键词数组
  //   combo    : (可选) 针对该页面的特定组合键，不填则使用 DEFAULT_COMBO
  const RULES = [
    {
      // 示例1：匹配特定域名（URL 包含 .example.com）
      match: '.example.com',
      selectors: ['#content', '.main-area'],
      strings: ['产品详情', '价格', '库存'],
      combo: {
        ctrlKey: true,
        altKey: true,
        shiftKey: false,
        metaKey: false,
        key: 'k',
        code: 'KeyK',
      },
    },
    {
      // 示例2：匹配特定路径（正则；不要加 g 标志，避免 lastIndex 状态影响重复 test）
      match: /github\.com\/.*\/issues/,
      selectors: ['.js-issue-row', '.discussion-timeline'],
      strings: ['bug', 'enhancement', 'question'],
    },
    {
      // 示例3：匹配本地文件或特定完整 URL
      match: 'http://localhost:3000',
      selectors: ['#app'],
      strings: ['开发环境', '调试信息'],
    },
  ];

  // ---------- 提示框显示时长（毫秒）----------
  const TOAST_DURATION = 3000;

  // ==================== 以下为脚本逻辑，一般无需修改 ====================

  /**
   * 根据当前 URL 获取匹配的配置（按顺序取第一条命中的规则）
   */
  function getCurrentConfig() {
    const currentUrl = window.location.href;

    for (const rule of RULES) {
      let isMatch = false;
      if (typeof rule.match === 'string') {
        isMatch = currentUrl.includes(rule.match);
      } else if (rule.match instanceof RegExp) {
        rule.match.lastIndex = 0;
        isMatch = rule.match.test(currentUrl);
      }
      if (isMatch) {
        return {
          selectors: rule.selectors || DEFAULT_SELECTORS,
          strings: rule.strings || DEFAULT_STRINGS,
          combo: rule.combo || DEFAULT_COMBO,
        };
      }
    }

    return {
      selectors: DEFAULT_SELECTORS,
      strings: DEFAULT_STRINGS,
      combo: DEFAULT_COMBO,
    };
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[ch]));
  }

  /**
   * 创建并显示提示浮层
   */
  function showToast(message, type = 'info') {
    const existingToast = document.getElementById('keyword-checker-toast');
    if (existingToast) existingToast.remove();

    const toast = document.createElement('div');
    toast.id = 'keyword-checker-toast';
    toast.innerHTML = message;

    const style = toast.style;
    style.position = 'fixed';
    style.top = '20px';
    style.right = '20px';
    style.maxWidth = '400px';
    style.padding = '12px 20px';
    style.borderRadius = '8px';
    style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
    style.fontSize = '14px';
    style.fontFamily = 'system-ui, sans-serif';
    style.zIndex = '999999';
    style.transition = 'opacity 0.3s';
    style.color = '#fff';
    style.backgroundColor =
      type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : '#3b82f6';

    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 300);
    }, TOAST_DURATION);
  }

  /**
   * 获取指定选择器区域内的合并文本
   */
  function getCombinedText(selectors) {
    let combinedText = '';
    selectors.forEach((selector) => {
      try {
        const elements = document.querySelectorAll(selector);
        elements.forEach((el) => {
          combinedText += ' ' + (el.innerText || el.textContent || '');
        });
      } catch (e) {
        console.warn(`[关键词检查器] 无效的选择器: "${selector}"`, e);
      }
    });
    return combinedText;
  }

  /**
   * 执行检查
   */
  function performCheck(config) {
    const { selectors, strings } = config;

    if (!selectors.length) {
      showToast('⚠️ 未配置任何 DOM 选择器', 'error');
      return;
    }
    if (!strings.length) {
      showToast('⚠️ 未配置任何待检查关键词', 'error');
      return;
    }

    const combinedText = getCombinedText(selectors);
    if (!combinedText.trim()) {
      showToast('⚠️ 指定区域未获取到任何文本内容', 'error');
      return;
    }

    const lowerCaseText = combinedText.toLowerCase();
    const missingStrings = strings.filter(
      (str) => !lowerCaseText.includes(String(str).toLowerCase())
    );

    if (missingStrings.length === 0) {
      const successMsg = `
        <div style="display:flex; align-items:center;">
          <span style="font-size:18px; margin-right:8px;">✅</span>
          <span>所有关键词均已找到！</span>
        </div>
        <div style="margin-top:6px; font-size:12px; opacity:0.9;">
          共检查 ${strings.length} 个关键词
        </div>
      `;
      showToast(successMsg, 'success');
    } else {
      const missingList = missingStrings
        .map((s) => `<li style="margin:2px 0;">• ${escapeHtml(s)}</li>`)
        .join('');
      const errorMsg = `
        <div style="display:flex; align-items:center; margin-bottom:8px;">
          <span style="font-size:18px; margin-right:8px;">❌</span>
          <span>缺少以下关键词 (${missingStrings.length}/${strings.length})：</span>
        </div>
        <ul style="margin:0; padding-left:16px; list-style-type:none;">
          ${missingList}
        </ul>
      `;
      showToast(errorMsg, 'error');
    }
  }

  /**
   * 键盘事件监听
   */
  function onKeyDown(event) {
    const { combo } = getCurrentConfig();

    // 修饰键必须完全匹配（注意 metaKey 在 Mac 上对应 Command）
    if (event.ctrlKey !== combo.ctrlKey) return;
    if (event.altKey !== combo.altKey) return;
    if (event.shiftKey !== combo.shiftKey) return;
    if (event.metaKey !== combo.metaKey) return;

    // 有 code 时优先按物理按键匹配，兼容 macOS Option 等特殊组合
    if (combo.code) {
      if (event.code !== combo.code) return;
    } else if (event.key.toLowerCase() !== String(combo.key).toLowerCase()) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    performCheck(getCurrentConfig());
  }

  document.addEventListener('keydown', onKeyDown);

  // 启动时输出当前匹配的配置，方便调试
  const currentConfig = getCurrentConfig();
  const combo = currentConfig.combo;
  const comboDesc = [
    combo.ctrlKey ? 'Ctrl' : '',
    combo.altKey ? 'Alt/Option' : '',
    combo.shiftKey ? 'Shift' : '',
    combo.metaKey ? 'Command/Win' : '',
    combo.key.toUpperCase(),
  ]
    .filter(Boolean)
    .join('+');
  console.log('[关键词检查器 Pro] 脚本已启动。当前页面匹配的配置：', currentConfig);
  console.log(`[关键词检查器 Pro] 请按下组合键 ${comboDesc} 进行检查。`);
})();
```

### 使用方法与配置说明

1. **安装脚本**：在 Tampermonkey（或 Violentmonkey）中新建脚本，将上述代码完整粘贴并保存；按上文提示开启 Chrome 的 Allow User Scripts。
2. **修改配置**（脚本开头的「配置区域」）：
   - **默认组合键**：修改 `DEFAULT_COMBO`。例如改成 `Shift+Alt+X`：`{ ctrlKey: false, altKey: true, shiftKey: true, metaKey: false, key: 'x', code: 'KeyX' }`。
   - **默认检查区域**：修改 `DEFAULT_SELECTORS` 数组，如 `['#article-body']`、`['.post-content']`。
   - **默认关键词列表**：修改 `DEFAULT_STRINGS` 数组。
   - **按站点覆盖**：在 `RULES` 中增加规则。`match` 支持字符串包含匹配或正则；`selectors` / `strings` / `combo` 都可省略（省略时回退默认值）。规则按数组顺序匹配，**第一条命中即返回**。
3. **触发检查**：在目标网页按下组合键，页面右上角弹出提示框告知结果；没有匹配到任何 `RULES` 时使用默认配置，所以默认的 `DEFAULT_STRINGS` 建议改成你真实要检查的关键词，或把 `@match` 收窄到实际使用的站点。
4. **调试**：打开控制台可以看到启动时匹配到的规则和快捷键；如果弹窗提示「未配置任何 DOM 选择器」或「未获取到任何文本内容」，检查选择器是否写错或区域未渲染。

### 核心逻辑说明

- **文本聚合**：脚本通过 `querySelectorAll` 获取所有匹配选择器区域的文本并拼接，关键词只要出现在任意一个指定区域内即视为存在。
- **动态内容**：检查发生在按键触发时，所以 AJAX / SPA 后加载进 DOM 的文本也能被检查到；但 **Shadow DOM 内部**和**跨域 iframe** 无法被 `document.querySelectorAll` 访问，需要额外处理。
- **不区分大小写**：比较前统一转小写。
- **组合键匹配**：优先使用 `KeyboardEvent.code`（物理键位），避免 macOS 上 Option+字母产生的特殊字符导致匹配失败；同时完全匹配四个修饰键，防止 `Ctrl+Alt+O` 与 `Ctrl+O` 互相误触。
- **提示友好**：成功时显示绿色对勾与检查数量；失败时列出所有缺失关键词，并对关键词做 HTML 转义。

> 相关笔记：[油猴脚本](../docs/07-油猴脚本.md) · [稳定定位元素](../docs/08-稳定定位元素.md)
