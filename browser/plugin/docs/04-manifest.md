# manifest

`manifest.json` 是浏览器插件的「蓝图」，浏览器通过它了解如何加载、运行插件，以及授予哪些权限。MV3（Manifest V3）是当前 Chrome / Edge 主推且**唯一支持**的标准格式。

> 📌 **2026 现状**：MV2 在 Chrome 138（2025-07-24）起已对全部用户禁用且无法重新启用，Chrome 139 移除了企业豁免策略，Chrome Web Store 于 2026-08-31 移除了剩余 MV2 列表。Firefox 仍支持 MV2，但新插件一律选 `manifest_version: 3`。下面的字段均以 **MV3（Chrome）为基准**，跨浏览器差异单独标注。

> ⚠️ **格式提醒**：Chrome 要求 `manifest.json` 是严格 JSON——**不能有注释、不能有尾随逗号**。本文代码块里的 `//` 注释仅用于说明，复制时请删掉。

---

## 1. 一个最小可用示例

```json
{
  "manifest_version": 3,
  "name": "My Extension",
  "version": "1.0.0",
  "description": "一个简单的浏览器插件",
  "icons": {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  },
  "action": {
    "default_popup": "popup.html",
    "default_icon": { "16": "icons/icon16.png" },
    "default_title": "点击打开"
  },
  "permissions": ["storage"],
  "background": { "service_worker": "background.js" },
  "content_scripts": [
    {
      "matches": ["https://*.example.com/*"],
      "js": ["content.js"],
      "css": ["styles.css"],
      "run_at": "document_idle"
    }
  ],
  "host_permissions": ["https://*.example.com/*"]
}
```

---

## 2. 核心字段详解

### 2.1 基础信息

| 字段 | 作用 | 限制 |
|------|------|------|
| `manifest_version` | Manifest 协议版本，必须为数字 `3` | ❗ 只能是 `3`，不能是字符串 |
| `name` | 插件名，商店与工具栏通用 | 最大 **75** 字符（2024 年起从 45 放宽到 75） |
| `short_name` | 空间不足时显示的短名 | 建议 ≤ **12** 字符 |
| `version` | 版本号，发布/更新用 | 1~4 段点分整数（每段 0~65535），如 `1.0.0`、`1.2.3.4`；不能以 0 开头（如 `01`） |
| `version_name` | 展示用版本名（如 `1.2.3 beta`） | 只影响显示，不参与更新比较 |
| `description` | 简短描述 | 最大 **132** 字符，纯文本，商店必填 |
| `icons` | 图标映射，常给出 `16/32/48/128` | PNG（不支持 SVG）；各场景尺寸详见 [05-图标尺寸.md](./05-图标尺寸.md) |
| `minimum_chrome_version` | 最低 Chrome 版本要求 | 可选；用了新 API（如 `sidePanel`、`offscreen`、`userScripts`）时强烈建议填，避免旧版报错不一致 |
| `default_locale` | 国际化默认语言 | 有 `_locales/` 目录时必填；没有时**必须不填** |
| `homepage_url` | 插件主页 | 未填时默认指向商店页 |

### 2.2 用户界面

#### `action`（MV3 统一了 `browser_action` 与 `page_action`）

工具栏按钮的行为。**只要使用 `chrome.action.*` API 或监听 `chrome.action.onClicked`，manifest 里就必须有 `action` 字段**（哪怕只是 `"action": {}`）。

```json
"action": {
  "default_popup": "popup.html",
  "default_icon": {
    "16": "icons/icon16.png",
    "32": "icons/icon32.png"
  },
  "default_title": "点击打开我的插件"
}
```

> 若不需要 popup，可省略 `default_popup`，点击按钮时由 `chrome.action.onClicked` 监听处理。`default_icon` 建议给对象（16/32）以保证不同 DPI 清晰。

#### `side_panel`（MV3 新增）

侧边栏 UI，比 popup 更适合常驻工具类入口。**Chrome 114+**，需要 `"sidePanel"` 权限。

```json
"side_panel": {
  "default_path": "sidepanel.html"
}
```

```javascript
// background service worker：让点击工具栏图标直接切换侧边栏
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

// 或者按标签页设置不同面板 / 在用户手势中打开（Chrome 116+）
chrome.sidePanel.setOptions({ tabId, path: 'sidepanel-tab.html', enabled: true });
chrome.sidePanel.open({ tabId }); // 必须在用户手势中调用
```

> **常见坑**：
> - 仅声明 `side_panel.default_path` 并不会自动打开面板，必须提供打开入口（`openPanelOnActionClick`、`sidePanel.open()`、右键菜单等）。
> - `side_panel` 只有 `default_path` 字段，**没有** `open_at_install` 之类配置（那是框架/WXT 的封装选项，不是 Chrome manifest 字段）。
> - 同一扩展需要同时提供 `action`（图标）才能让 `setPanelBehavior` 的点击行为工作。
> - Chrome 141+ 新增 `sidePanel.close()` / `onOpened`，142+ 新增 `onClosed`，140+ 新增 `getLayout()`。
> - **Firefox 不支持** `side_panel`，对应的是 `sidebar_action` + `browser.sidebarAction` API。

### 2.3 后台脚本

#### `background`（MV3：Chrome 强制 Service Worker）

```json
"background": {
  "service_worker": "background.js",
  "type": "module"
}
```

关键约束：

- **无 DOM**，**无状态**（被回收时内存全清）；需要 DOM 用 `chrome.offscreen`。
- 不能用 `var`/`let` 长期存值，要存就写 `chrome.storage` / IndexedDB。
- **禁止远程代码**；本地 ES Module 用 `"type": "module"`，或 classic script 用 `importScripts()` 加载本地文件。
- 30 秒空闲会被终止；单次事件/API 超过 5 分钟也会被终止；长任务拆批，定时任务用 `chrome.alarms`。
- 所有事件监听器必须在顶层**同步**注册。

> **跨浏览器 manifest**：Chrome 121+ 忽略 MV3 的 `background.scripts`，Firefox 121+ 忽略 `background.service_worker` 并使用 Event Page（有 DOM）。想一份 manifest 同时跑 Chrome / Firefox / Safari，可以同时写：
> ```json
> "background": {
>   "service_worker": "background.js",
>   "scripts": ["background.js"],
>   "type": "module"
> }
> ```
> 代码要按 Chrome Service Worker 的严格约束来写（不要依赖 `window` / `document`）。

> MV2 用的是 `background: { page: "background.html", persistent: true }` 或 `scripts`，MV3 在 Chrome 已统一换成 Service Worker。

### 2.4 注入到目标网页

#### `content_scripts`

```json
"content_scripts": [
  {
    "matches": ["https://*.example.com/*"],
    "exclude_matches": ["https://*.example.com/admin/*"],
    "js": ["lib.js", "content.js"],
    "css": ["styles.css"],
    "run_at": "document_idle",
    "all_frames": false,
    "world": "ISOLATED"
  }
]
```

补充要点：

- **执行时机**：`document_start`（DOM 尚未构建，适合拦截/改初始样式）→ `document_end`（DOM 加载完，子资源可能未完成）→ `document_idle`（默认，页面加载完成后，最安全）。
- **`world`**：`ISOLATED`（默认，隔离于页面 JS，可访问 `chrome.runtime` 等有限 API）/ `MAIN`（与页面 JS 同世界，可读写页面变量，但**没有**扩展 API、受页面 CSP 约束；Chrome 111+）。`MAIN` 常用于拦截 `fetch` / XHR 或读取框架状态。
- **`all_frames`**：是否注入页面内所有 iframe；默认 `false` 只注入顶层 frame。
- **`match_about_blank` / `match_origin_as_fallback`**：处理 `about:blank`、`blob:`、`data:` 等派生 frame；后者为 true 时必须同时指定 `path`（`js` / `css` 用相对路径）。
- **`matches`** 精确控制作用域；浏览器会把它计入站点访问权限提示，能用具体域名就别用 `<all_urls>`。
- **动态注册**：`chrome.scripting.registerContentScripts()`（Chrome 96+）可在运行时注册持久化内容脚本；`executeScript()` 做一次性注入（需要 `scripting` + host 权限/`activeTab`）。

### 2.5 权限配置

详细分类见 [03-插件权限.md](./03-插件权限.md)，这里只看 manifest 中四种声明的位置：

```json
{
  "permissions": ["storage", "tabs", "activeTab"],
  "optional_permissions": ["bookmarks", "history"],
  "host_permissions": ["https://example.com/*"],
  "optional_host_permissions": ["https://*/*"]
}
```

### 2.6 资源与功能

#### `web_accessible_resources`（MV3 是对象数组）

让网页能加载插件里的资源（注入到页面的图片 / iframe / 脚本 / 字体等）。通过 `chrome.runtime.getURL('path')` 获取 URL。

```json
"web_accessible_resources": [
  {
    "resources": ["images/logo.png", "scripts/injected.js"],
    "matches": ["https://*.example.com/*"],
    "extension_ids": ["other-extension-id"],
    "use_dynamic_url": true
  }
]
```

- 每个条目必须有 `matches` 或 `extension_ids` 之一（Chrome 要求），不要用 `<all_urls>` 扩大暴露面。
- `use_dynamic_url: true`（Chrome 99+）让资源 URL 按会话动态生成，减少被指纹识别/滥用。
- 注入到页面的脚本若要被页面 `<script>` 加载，必须在此声明；Content Script 本身不受此限制。

#### `commands`（快捷键）

```json
"commands": {
  "_execute_action": {
    "suggested_key": { "default": "Alt+Shift+E", "mac": "Command+Shift+E" }
  },
  "toggle-feature": {
    "suggested_key": { "default": "Alt+Shift+Y" },
    "description": "触发/取消功能"
  }
}
```

- 不需要 `commands` 权限；监听 `chrome.commands.onCommand`（`_execute_action` 不触发 `onCommand`，它直接模拟点击图标/打开 popup）。
- **最多 4 个命令可以带 `suggested_key`**（包括 `_execute_action`）；其余命令仍可声明，只是默认无快捷键，用户在 `chrome://extensions/shortcuts` 手动绑定。
- 快捷键必须包含 `Ctrl` / `Alt` / `Command` 之一（仅 Shift 不行）；`global: true` 可让快捷键在 Chrome 未聚焦时生效（仅部分组合可用）。
- Chrome 不允许扩展在代码里改快捷键；Firefox 支持 `commands.update()`。

#### `options_ui` / `options_page`

```json
"options_ui": {
  "page": "options.html",
  "open_in_tab": true
}
```

- `options_ui` 更推荐：`open_in_tab: true` 在标签页打开，`false` 嵌入 `chrome://extensions` 的扩展详情页。
- `options_page` 是旧式写法（始终在新标签页打开）；新项目用 `options_ui`。
- 运行时可用 `chrome.runtime.openOptionsPage()` 打开。

#### `chrome_url_overrides`

覆盖浏览器内置页，目前可覆盖 `newtab`、`history`、`bookmarks`（同一种内置页只能有一个扩展覆盖）。会直接替换用户默认体验，非必要不用。

#### `omnibox`

在地址栏输入关键字（`"omnibox": { "keyword": "ext" }`）后进入扩展搜索模式，配合 `chrome.omnibox` API 使用。

#### `devtools_page`

声明一个在打开 DevTools 时加载的扩展页面（本身不可见），在该页里通过 `chrome.devtools.panels.create()` 创建自定义面板。**不是**「仅供 DevTools 内部刷新用」——它正是 DevTools 扩展的入口。

#### `sandbox`

声明运行在沙箱环境的页面（`"sandbox": { "pages": ["sandbox.html"] }`）。沙箱页面有更宽松的 CSP（允许 `eval` 等），但**无法访问任何 `chrome.*` API**，只能通过 `postMessage` 与扩展页面通信；主要用于渲染不可信 HTML / 运行第三方模板。

#### `externally_connectable`

控制哪些**网页**或**其他扩展**可以通过 `chrome.runtime.sendMessage` / `connect` 连接你的扩展：

```json
"externally_connectable": {
  "matches": ["https://example.com/*"],
  "ids": ["other-extension-id"]
}
```

显式列出而不是通配，能明显收紧攻击面。

#### `content_security_policy`

MV3 里是对象，包含 `extension_pages` 和 `sandbox`：

```json
"content_security_policy": {
  "extension_pages": "script-src 'self'; object-src 'self'",
  "sandbox": "sandbox allow-scripts; script-src 'self' 'unsafe-eval'"
}
```

- `extension_pages` 不能放宽到 `'unsafe-eval'` / 远程脚本，否则扩展无法加载；默认策略已经够用，通常无需配置。
- 远程代码（CDN 脚本、`eval` 远程字符串）在 MV3 被禁止；`userScripts` API 是官方允许的运行用户脚本的通道。

### 2.7 网络请求与拦截

#### `declarative_net_request`（MV3 替代 MV2 的 `webRequestBlocking`）

```json
"declarative_net_request": {
  "rule_resources": [
    { "id": "ruleset_1", "enabled": true, "path": "rules.json" }
  ]
}
```

- 需要 `"declarativeNetRequest"`（或受限版 `"declarativeNetRequestWithHostAccess"`）权限；规则是声明式 JSON，不阻塞主线程。
- Chrome 120+：最多可声明 **100** 个静态规则集，同时启用 **50** 个；每个扩展至少保证 **30,000** 条静态规则，超出部分与全局池共享（用 `getAvailableStaticRuleCount()` 查询）；动态规则上限 30,000 条，session 规则 5,000 条。规则文件在打包时静态校验，只有未打包扩展会显示错误，发布前务必本地测规则。
- 写规则前确认 action + condition 字段，`redirect` / `modifyHeaders` 规则通常需要对应 host 权限。

### 2.8 用户脚本（MV3 较新特性）

#### `userScripts` API（不再使用 `user_scripts` manifest 字段）

想在扩展里提供「运行用户自己写的脚本」能力（类似 Tampermonkey），MV3 用 `chrome.userScripts` API：

```json
{
  "manifest_version": 3,
  "minimum_chrome_version": "120",
  "permissions": ["userScripts"],
  "host_permissions": ["*://example.com/*"]
}
```

```javascript
// background.js（顶层注册，注意不要在 await 之后注册监听）
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== 'update') return;
  // 扩展更新后已注册的用户脚本会被清空，需要重新 register()
  await restoreUserScripts();
});
```

要点：

- Chrome 120+ 可用；旧的 `user_scripts` manifest 字段是 MV2 时代的配置，**MV3 不需要**。
- 用户必须在扩展详情页开启 **Allow User Scripts**（Chrome 138+；旧版是全局开发者模式），否则 `chrome.userScripts` 为 `undefined`；可在使用前用 `try { chrome.userScripts.getScripts(); } catch {}` 探测可用性。
- `userScripts.register()` 的脚本可以选择 `USER_SCRIPT` 世界（隔离、豁免页面 CSP）或 `MAIN` 世界；默认 `USER_SCRIPT`。
- 用户脚本默认不能发消息，需要 `chrome.userScripts.configureWorld({ messaging: true })` 后才能通过 `chrome.runtime.sendMessage` 与扩展通信（接收端用 `chrome.runtime.onUserScriptMessage`）。
- **Firefox** 的同款 API（Firefox 136+）把 `userScripts` 作为 **optional-only** 权限，需放在 `optional_permissions` 并在用户手势中申请。
- 扩展更新会清空已注册脚本，务必在 `runtime.onInstalled`（`reason === 'update'`）里重新注册。

#### `offscreen`（MV3）

用于在 Service Worker 里创建**隐藏的离屏 document**，使用必须在 DOM/BOM 环境里跑的 API（`DOMParser`、`Audio`、`Clipboard`、Canvas、WebRTC 等）：

```json
"permissions": ["offscreen"]
```

```javascript
await chrome.offscreen.createDocument({
  url: 'offscreen.html',
  reasons: ['DOM_PARSER'],
  justification: '解析页面 HTML 提取标题',
});

// 用完主动关闭（一个扩展同一时间只能有一个 offscreen document）
await chrome.offscreen.closeDocument();
```

- 需先检查是否已存在（Chrome 116+ 用 `chrome.runtime.getContexts({ contextTypes: 'OFFSCREEN_DOCUMENT' })`；Chrome 150+ 有 `chrome.offscreen.hasDocument()`）。
- offscreen document 是独立隐藏页面，**不是**「在 Service Worker 内部」；其中只有 `chrome.runtime` API 可用，不能调用 `chrome.storage` / `chrome.tabs` 等，需要通过消息让 Service Worker 代劳。
- URL 必须是本地打包的静态 HTML；`reasons` 只能取 Chrome 规定的枚举值（`TESTING`、`AUDIO_PLAYBACK`、`IFRAME_SCRIPTING`、`DOM_SCRAPING`、`BLOBS`、`DOM_PARSER`、`USER_MEDIA`、`DISPLAY_MEDIA`、`WEB_RTC`、`CLIPBOARD`、`LOCAL_STORAGE`、`WORKERS`、`BATTERY_STATUS`、`MATCH_MEDIA`、`GEOLOCATION` 等）。
- 生命周期：`AUDIO_PLAYBACK` 在 30 秒无音频后自动关闭；其他 reason 不自动关闭，记得调用 `closeDocument()`。
- Firefox 的 MV3 后台是 Event Page（有 DOM），不需要 offscreen；Safari 不支持 `chrome.offscreen`。

### 2.9 其他常用字段

| 字段 | 作用 | 说明 |
|------|------|------|
| `incognito` | 无痕模式行为 | `spanning`（默认，共享）/ `split`（独立）/ `not_allowed`；涉及无痕数据要遵守隐私承诺 |
| `key` | 固定开发期扩展 ID 的公钥 | 从首次打包生成的 `.pem` 提取公钥；方便本地调试保持 ID 不变 |
| `update_url` | 自托管扩展的更新地址 | 仅 Chrome Web Store 之外的分发需要；商店包不要填 |
| `storage` | 声明 `storage.managed` 的 schema | 用于企业策略下发配置，不是 `storage` 权限 |
| `requirements` | 声明技术/插件需求 | 旧式，一般不用 |
| `export` / `import` | 与其他扩展共享模块 | 较少使用，需要目标扩展配合 |

---

## 3. MV2 vs MV3 主要区别（速查）

| 方面 | MV2 | MV3 |
|------|-----|-----|
| Background | `background: { page: "bg.html", persistent: true }` / `scripts` | `background: { service_worker: "bg.js" }`（Firefox 用 `scripts` Event Page） |
| Action | `browser_action`（工具栏）/ `page_action`（页内） | 统一为 `action` |
| Host 权限 | 一并写在 `permissions` 里 | 拆分到 `host_permissions` / `optional_host_permissions` |
| 远程代码 | 允许 eval / CDN 远程脚本 | **禁止**（必须本地打包；`userScripts` API 例外） |
| 拦截请求 | `webRequestBlocking` | `declarativeNetRequest`（声明式；普通扩展不能用 blocking webRequest） |
| `chrome.tabs.executeScript` | ✅ | 改为 `chrome.scripting.executeScript` |
| `chrome.extension.getBackgroundPage()` | ✅ | ❌（Service Worker 没有 window） |
| `web_accessible_resources` | 平铺数组 | `{ resources, matches / extension_ids }` 对象数组 |
| `content_security_policy` | 字符串 | 对象：`extension_pages` / `sandbox` |
| `permissions` 运行时申请 | `optional_permissions` 已存在 | 增加 `optional_host_permissions`；`optional_permissions` 同样支持 |

> ⚠️ **MV2 已退出 Chrome 历史**：Chrome 138 起全部禁用且不可恢复，Chrome 139 移除企业策略，2026-08-31 商店清空剩余列表。Firefox 仍支持 MV2 和 blocking `webRequest`，但新项目建议直接 MV3 并为跨浏览器构建留好差异层。

---

## 4. 完整示例（覆盖常见 MV3 字段）

```json
{
  "manifest_version": 3,
  "name": "Demo Extension",
  "version": "1.0.0",
  "description": "演示 MV3 完整配置",
  "icons": {
    "16": "icons/icon16.png",
    "32": "icons/icon32.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  },
  "action": {
    "default_popup": "popup.html",
    "default_icon": {
      "16": "icons/icon16.png",
      "32": "icons/icon32.png"
    },
    "default_title": "Demo"
  },
  "side_panel": {
    "default_path": "sidepanel.html"
  },
  "background": {
    "service_worker": "background.js",
    "type": "module"
  },
  "permissions": ["storage", "activeTab", "sidePanel", "scripting"],
  "optional_permissions": ["bookmarks", "history"],
  "host_permissions": ["https://*.example.com/*"],
  "optional_host_permissions": ["https://*/*"],
  "content_scripts": [
    {
      "matches": ["https://*.example.com/*"],
      "js": ["content.js"],
      "css": ["styles.css"],
      "run_at": "document_idle"
    }
  ],
  "web_accessible_resources": [
    {
      "resources": ["images/logo.png"],
      "matches": ["https://*.example.com/*"],
      "use_dynamic_url": true
    }
  ],
  "declarative_net_request": {
    "rule_resources": [
      { "id": "ruleset_1", "enabled": true, "path": "rules.json" }
    ]
  },
  "commands": {
    "toggle-feature": {
      "suggested_key": { "default": "Alt+Shift+Y" },
      "description": "Toggle feature"
    }
  },
  "options_ui": {
    "page": "options.html",
    "open_in_tab": true
  }
}
```

---

## 5. 注意事项

1. **字段顺序**：JSON 字段顺序不影响功能，但建议按「基础信息 → UI → 后台 → 注入 → 权限 → 资源」的逻辑排，方便 diff。
2. **`manifest_version` 只能为 3**：新插件不要兼容 MV2；跨浏览器差异用构建脚本或 `background` 双字段处理。
3. **`name` / `description` 不要堆关键词**：商店有 spam 政策；描述需与功能一致。`action` 存在但未定义 `default_popup` 时点击走 `onClicked`。
4. **文件路径必须真实存在**：图标、content scripts、background、rules 文件路径写错会导致扩展加载失败或功能静默失效。
5. **测试渠道**：发布前用 `chrome://extensions/` 开发者模式「加载已解压的扩展程序」自测，检查「错误」按钮；上传商店前可用 Unlisted / Private 给内测用户验证升级路径。
6. **2026 商店审核重点**：MV3 合规、无远程代码、权限最小化及用途说明、隐私政策与数据披露一致、真实截图。

---

## 参考

- [Chrome Extensions Manifest 参考](https://developer.chrome.com/docs/extensions/reference/manifest)
- [Chrome 扩展权限列表](https://developer.chrome.com/docs/extensions/reference/permissions-list)
- [Chrome MV2 迁移指南](https://developer.chrome.com/docs/extensions/develop/migrate)
- [Chrome MV2 退场时间线](https://developer.chrome.com/docs/extensions/migrating/mv2-sunset)
- [MDN manifest.json](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json)
