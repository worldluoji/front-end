# 浏览器插件开发 · 学习文档库

按主题整理的浏览器插件开发笔记，覆盖**开发方式 → 核心机制 → 权限配置 → 发布运维**完整链路。每一篇都围绕「快速查阅 + 上手能用」的目标写成。

---

## 目录

| 编号 | 文档 | 主题 |
|------|------|------|
| 1 | [1. plugin开发方式.md](./1.%20plugin开发方式.md) | 选型：原生 / Plasmo / WXT |
| 2 | [2. 三个核心组件.md](./2.%20三个核心组件.md) | Popup / Content Script / Background |
| 3 | [3. 插件权限.md](./3.%20插件权限.md) | `permissions` / `host_permissions` 速查 |
| 4 | [4. manifest.md](./4.%20manifest.md) | `manifest.json` 字段全解（MV3） |
| 5 | [5. 几种尺寸的icon.md](./5.%20几种尺寸的icon.md) | 16/32/48/128 各尺寸用途 |
| 6 | [6. 插件发布.md](./6.%20插件发布.md) | Chrome / Firefox / Edge / Opera 上架 |
| 7 | [7. 油猴脚本.md](./7.%20油猴脚本.md) | Tampermonkey / Violentmonkey 脚本编写 |
| 8 | [8. 稳定定位元素.md](./8.%20稳定定位元素.md) | 选择器稳定性 / `data-testid` |

---

## 推荐阅读顺序

```
                    ┌──────────────────┐
                    │  1. 开发方式选型  │  ← 决定你的技术栈
                    └────────┬─────────┘
                             │
                ┌────────────▼────────────┐
                │ 2. 三个核心组件与通信   │  ← 必须搞懂插件架构
                └────────────┬────────────┘
                             │
                ┌────────────▼────────────┐
                │ 3. 权限 + 4. manifest  │  ← 配置你的插件
                └────────────┬────────────┘
                             │
                ┌────────────▼────────────┐
                │ 5. icon + 6. 发布      │  ← 上架准备
                └─────────────────────────┘

        辅助随时翻阅：
        7. 油猴脚本 ──── 小工具的轻量替代方案
        8. 稳定定位元素 ─ 自动化测试 / 爬虫常见需求
```

---

## 各文档摘要

### 1. 开发方式（选型）

三种主流方案：**原生**（零依赖、产物透明）、**Plasmo**（React 友好、生态成熟）、**WXT**（Vite 体系、框架中立）。

| 项目规模 | 推荐方案 |
|----------|---------|
| 1~3 页面 / 小插件 | 原生 |
| React 团队、追求开发速度 | Plasmo |
| Vue / 跨框架、追求构建性能 | WXT |
| 计划上架多浏览器 | Plasmo / WXT |

### 2. 三个核心组件（Popup / Content Script / Background）

插件的三个「世界」互相隔离，**所有跨界数据交换都必须走消息通道**。
- **Popup**：用户点工具栏弹出的临时页
- **Content Script**：唯一能操作目标页 DOM 的脚本
- **Background**（MV3 = Service Worker）：插件的「大脑」，事件驱动、无 DOM、无状态

关键通信方式：`chrome.runtime.sendMessage` / `chrome.runtime.connect`（Port）/ `chrome.storage` 共享状态。MV3 起 API 几乎全部 Promise 化。

### 3. 插件权限

权限是浏览器插件沙盒化的核心机制，**默认所有权限都需要在 manifest 里显式申请**。

- `permissions`：强制权限（安装时一并同意）
- `optional_permissions`：可选权限（运行时弹窗申请，用户可拒绝）
- `host_permissions`：域名访问（V3 独立出来）

最佳实践：**最小权限原则**，敏感权限（`history` / `bookmarks` / `cookies` / `debugger`）一律扔进 `optional_permissions`。

### 4. manifest.json

`manifest.json` 是插件的「蓝图」。MV3 已是 Chrome / Edge 主推的标准。

- 必备：`manifest_version: 3`、`name`、`version`、`description`
- 常用：`action`、`background.service_worker`、`content_scripts`、`permissions`、`host_permissions`、`icons`
- MV3 较新字段：`side_panel`、`user_scripts`、`offscreen`、`declarative_net_request`

> ⚠️ MV2 已被 Chrome 自 2024 年起停止接收新插件。

### 5. 几种尺寸的 icon

| 尺寸 | 主要场景 |
|------|----------|
| 16×16 | 工具栏 |
| 32×32 | 高 DPI 工具栏 |
| 48×48 | 扩展管理页 / 安装提示 |
| 128×128 | 应用商店主图 |

> 设计原则：**先大后小**（先做 128px，再适配降尺寸），保证 4 个图标风格统一。

### 6. 插件发布

| 商店 | 注册费 | 审核时长 | 备注 |
|------|--------|----------|------|
| Chrome Web Store | $5 一次性 | 几小时 ~ 数天 | 权限敏感插件会被卡 |
| Firefox Add-ons | 免费 | 1~2 周 | 隐私审查最严 |
| Edge Add-ons | 免费 | 1~3 工作日 | 可复用 Chrome 的 ZIP |
| Opera Add-ons | 免费 | 1~3 工作日 | 可复用 Chrome 的 ZIP |
| Safari | $99/年 | 较久 | 仅支持 macOS 开发 |

高频驳回点：**「权限解释不清」**——每个权限都要在描述里写出用途。

### 7. 油猴脚本

针对**单网站 + 明确小目标**的轻量化方案，比写完整插件更省事。

| 管理器 | 浏览器 | 特点 |
|--------|--------|------|
| Tampermonkey | 全平台 | 用户最多，生态最大 |
| Violentmonkey | 全平台 | 开源、隐私友好 |
| Greasemonkey | Firefox | 老牌 |

脚本头关键字段：`@name` / `@match`（最关键，影响范围）/ `@grant` / `@run-at`。详见文档里的完整示例。

### 8. 稳定定位元素

DevTools「复制选择器」给的 `#el-id-1234 > div:nth-child(2)` 是**脆弱路径**，前端一改就废。稳定定位：

- **首选**：装 [SelectorsHub](https://www.selectorshub.com/) 扩展，自动评分稳定性
- **不装扩展**：用属性选择器 `[placeholder="..."]` / `[aria-label="..."]` / `[name="..."]`
- **终极方案**：让前端加 `data-testid`

属性优先级：`data-testid` > `aria-label` ≈ `name` > `placeholder` > `title` > `id`（仅稳定 id）> 路径定位。

---

## 速查卡：必备资源链接

- Chrome 插件官方文档：<https://developer.chrome.com/docs/extensions>
- MDN WebExtensions（多浏览器兼容参考）：<https://developer.mozilla.org/docs/Mozilla/Add-ons/WebExtensions>
- Chrome MV3 迁移指南：<https://developer.chrome.com/docs/extensions/develop/migrate>
- GreasyFork（油猴脚本仓库）：<https://greasyfork.org/>

---

## 维护说明

这些笔记按主题拆分到独立文件，便于**单独更新、不互相干扰**。README 只做索引、对外是个文档库入口。

> 文档版本变化时只需修改对应文件，README 内容是否同步更新以**摘要是否过期**为准——如果你发现某篇的摘要与对应文件不符，欢迎重整。
