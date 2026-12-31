# 浏览器插件开发 · 学习文档库

按主题整理的浏览器插件开发笔记，覆盖**开发方式 → 核心机制 → 权限配置 → manifest → 发布运维**完整链路，并附带三个实战项目。每一篇都围绕「快速查阅 + 上手能用」的目标写成。

> 内容更新于 **2026-12**，已按当前 Chrome MV3 生态校正（MV2 已退场、`userScripts` 权限模型、`sidePanel`、存储配额、Chrome Web Store 2026 政策等）。

---

## 目录

| 编号 | 文档 | 主题 |
|------|------|------|
| 1 | [01-开发方式.md](./docs/01-开发方式.md) | 选型：原生 / Plasmo / WXT，跨浏览器策略 |
| 2 | [02-核心组件.md](./docs/02-核心组件.md) | Popup / Content Script / Background（Service Worker）与通信 |
| 3 | [03-插件权限.md](./docs/03-插件权限.md) | `permissions` / `optional_permissions` / `host_permissions` / `optional_host_permissions` |
| 4 | [04-manifest.md](./docs/04-manifest.md) | `manifest.json` 字段全解（MV3） |
| 5 | [05-图标尺寸.md](./docs/05-图标尺寸.md) | 16/32/48/128 各尺寸用途与设计要点 |
| 6 | [06-插件发布.md](./docs/06-插件发布.md) | Chrome / Firefox / Edge / Opera / Safari 上架与运维 |
| 7 | [07-油猴脚本.md](./docs/07-油猴脚本.md) | Tampermonkey / Violentmonkey 脚本编写、Chrome 138+ 开关 |
| 8 | [08-稳定定位元素.md](./docs/08-稳定定位元素.md) | 选择器稳定性 / `data-testid` / 自动化定位 |
| 9 | [09-实战项目.md](./docs/09-实战项目.md) | 本仓库三个项目的索引与知识点对应 |

---

## 推荐阅读顺序

```
                    ┌──────────────────┐
                    │  1. 开发方式选型  │  ← 决定你的技术栈
                    └────────┬─────────┘
                             │
                ┌────────────▼────────────┐
                │ 2. 核心组件与通信       │  ← 必须搞懂插件架构
                └────────────┬────────────┘
                             │
                ┌────────────▼────────────┐
                │ 3. 权限 + 4. manifest  │  ← 配置你的插件
                └────────────┬────────────┘
                             │
                ┌────────────▼────────────┐
                │ 5. 图标 + 6. 发布      │  ← 上架准备
                └─────────────────────────┘

        辅助随时翻阅：
        7. 油猴脚本 ──── 小工具的轻量替代方案
        8. 稳定定位元素 ─ 自动化 / 表单填充 / 爬虫常见需求
        9. 实战项目 ──── 对照真实源码
```

---

## 各文档摘要

### 1. 开发方式（选型）

三种主流方案：**原生**（零依赖、产物透明）、**Plasmo**（React 友好、生态成熟）、**WXT**（Vite 体系、框架中立、多浏览器构建）。

| 项目规模 | 推荐方案 |
|----------|----------|
| 1~3 页面 / 小插件 | 原生 |
| React 团队、追求开发速度 | Plasmo |
| Vue / 跨框架、追求构建性能 | WXT |
| 计划上架多浏览器 | Plasmo / WXT |

> Chrome 148 起扩展 API 也提供 `browser` 命名空间；跨浏览器要注意 Firefox 用 Event Page、Safari 需要 Xcode/App Store 打包。

### 2. 三个核心组件（Popup / Content Script / Background）

插件的三个「世界」互相隔离，跨界数据交换走消息通道或 Storage。

- **Popup**：用户点工具栏弹出的临时页；作为扩展页面可直接用 `chrome.tabs.sendMessage` 发给 Content Script，**不必**经过 Background
- **Content Script**：操作目标页 DOM；默认 `ISOLATED` 世界，仅可直接访问 `chrome.runtime` / `chrome.storage` / `chrome.i18n` / `chrome.dom` 等有限 API；`world: "MAIN"` 可进页面 JS 世界
- **Background**（MV3 = Service Worker）：事件驱动、无 DOM、30 秒空闲回收；状态放 `chrome.storage`，定时用 `chrome.alarms`，需要 DOM 用 `offscreen`

关键通信方式：`chrome.runtime.sendMessage` / `chrome.tabs.sendMessage` / `chrome.runtime.connect`（Port）/ `chrome.storage` 共享状态。Storage 当前配额：`local` 10MB、`sync` 100KB（单项 8KB）、`session` 10MB（默认不对 Content Script 开放）。

### 3. 插件权限

权限是浏览器插件沙盒化的核心机制，**默认所有权限都需要在 manifest 里显式申请**。

- `permissions`：强制权限（安装时一并同意）
- `optional_permissions`：可选权限（运行时弹窗申请，用户可拒绝）
- `host_permissions`：域名访问（MV3 独立出来）
- `optional_host_permissions`：运行时按需申请域名

最佳实践：**最小权限原则**；`history` / `bookmarks` / `cookies` / `downloads` 等可选的敏感权限放 `optional_permissions`，但 `debugger` / `declarativeNetRequest` / `geolocation` / `proxy` 等不能设为 optional，需要单独权衡。

### 4. manifest.json

`manifest.json` 是插件的「蓝图」。MV3 是 Chrome / Edge 唯一支持的标准。

- 必备：`manifest_version: 3`、`name`（≤75 字符）、`version`（1~4 段整数）、`description`（≤132 字符）
- 常用：`action`、`background.service_worker`、`content_scripts`、`permissions`、`host_permissions`、`optional_host_permissions`、`icons`
- MV3 较新字段：`side_panel`、`offscreen`、`declarative_net_request`、`userScripts` 权限（旧的 `user_scripts` manifest 字段是 MV2 的）
- 跨浏览器：`background` 可同时写 `service_worker` 与 `scripts`（Chrome 121+ / Firefox 121+）；Firefox 侧边栏用 `sidebar_action`

> ⚠️ MV2 已退出 Chrome：Chrome 138 起禁用，Chrome Web Store 于 2026-08-31 移除剩余 MV2 列表。

### 5. 几种尺寸的 icon

| 尺寸 | 主要场景 |
|------|----------|
| 16×16 | 工具栏 |
| 32×32 | 高 DPI 工具栏 |
| 48×48 | 扩展管理页 / 安装提示 |
| 128×128 | 应用商店主图（商店图标建议 96×96 图形 + 16px 透明留白） |

> 设计原则：**先大后小**（先做 128px，再适配降尺寸），保证各尺寸风格统一；manifest 图标不支持 SVG，用 PNG 透明背景。

### 6. 插件发布

| 商店 | 注册费 | 审核时长 | 备注 |
|------|--------|----------|------|
| Chrome Web Store | $5 一次性 | 几小时 ~ 数天 | 需 2FA；新账号默认 2 个扩展名额；2026-08 起执行更严格数据披露规则 |
| Firefox Add-ons | 免费 | 1~2 周 | 隐私审查最严；MV3 需 `browser_specific_settings.gecko.id` |
| Edge Add-ons | 免费 | 1~7 个工作日 | 可复用 Chrome 的 ZIP |
| Opera Add-ons | 免费 | 1~3 个工作日 | 可复用 Chrome 的 ZIP |
| Safari | $99/年 | 较久 | Safari 15.4+ 支持 MV3；需打包成 App，可通过 Xcode 或 App Store Connect 网页工具 |

高频驳回点：**权限解释不清**、**隐私政策缺失/与代码不符**、**远程代码**、**单一用途不满足**。每个权限都要在描述/隐私声明里写清用途。

### 7. 油猴脚本

针对**单网站 + 明确小目标**的轻量化方案，比写完整插件更省事。

| 管理器 | 浏览器 | 特点 |
|--------|--------|------|
| Tampermonkey | 全平台 | 用户最多，生态最大 |
| Violentmonkey | 全平台 | 开源、隐私友好 |
| Greasemonkey | Firefox | 老牌 |

脚本头关键字段：`@name` / `@match`（最关键，影响范围）/ `@grant` / `@run-at`。示例含原生 setter 解决 Vue/React 控件赋值不触发响应的问题。

> ⚠️ **Chrome 138+ 用户必须额外打开**：`chrome://extensions` → 油猴管理器 → 详情 → **Allow User Scripts**（旧版为开发者模式），否则脚本静默不执行。

### 8. 稳定定位元素

DevTools「复制选择器」给的 `#el-id-1234 > div:nth-child(2)` 是**脆弱路径**，前端一改就废。稳定定位：

- **首选**：装 [SelectorsHub](https://www.selectorshub.com/) 扩展自动评分；或用本仓库的 `selector-picker-extension`
- **不装扩展**：用属性选择器 `[data-testid="..."]` / `[aria-label="..."]` / `[name="..."]` / `[placeholder="..."]`
- **终极方案**：让前端加 `data-testid`
- **过滤动态 ID**：Element Plus `el-id-*`、React `:r*:`、组件库自增 ID 不可用

属性优先级：`data-testid` > `aria-label` ≈ `name` ≈ `<label>` > `placeholder` > `title` > `id`（仅稳定 id）> 路径定位。

### 9. 实战项目

| 项目 | 形态 | 说明 |
|------|------|------|
| [form-autofill](./form-autofill/README.md) | 油猴脚本（模块化源码 + esbuild） | 通用表单自动填充，支持原生表单与 Element UI / Element Plus 全组件；287 个单测通过 |
| [selector-picker-extension](./selector-picker-extension/README.md) | 原生 MV3 插件 | 点击图标后拾取页面元素，生成稳定唯一 CSS 选择器 |
| [string-match](./string-match/string-match.md) | 单文件油猴脚本 | 组合键检查指定区域关键词，多站点规则配置 |

---

## 速查卡：必备资源链接

- Chrome 插件官方文档：<https://developer.chrome.com/docs/extensions>
- Chrome 权限列表：<https://developer.chrome.com/docs/extensions/reference/permissions-list>
- Chrome MV2 退场时间线：<https://developer.chrome.com/docs/extensions/migrating/mv2-sunset>
- MDN WebExtensions（多浏览器兼容参考）：<https://developer.mozilla.org/docs/Mozilla/Add-ons/WebExtensions>
- Chrome Web Store 政策：<https://developer.chrome.com/docs/webstore/program-policies/>
- GreasyFork（油猴脚本仓库）：<https://greasyfork.org/>

---

## 维护说明

这些笔记按主题拆分到 `docs/` 下独立文件，便于**单独更新、不互相干扰**。README 只做索引与入口。

> 文档版本变化时只需修改对应文件，README 内容是否同步更新以**摘要是否过期**为准——如果你发现某篇的摘要与对应文件不符，欢迎重整。
