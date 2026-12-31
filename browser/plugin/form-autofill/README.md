# form-autofill

通用表单自动填充油猴脚本。支持原生表单（input / textarea / select / checkbox / radio / range）和 Element UI / Element Plus 组件（el-input / el-select / el-cascader / el-date-picker / el-checkbox / el-radio / el-switch / el-slider 等）。

- **可视化配置页** — 右下角浮动按钮（可拖动，位置持久化）/ `Alt+Shift+K` 快捷键打开
- **多 profile（多套值）** — 同一页面可保存多套数据，按快捷键循环切换；适合「同一表单需要填两次、内容不一样」的场景
- **快捷键手动触发**（默认 `Alt+Shift+O`），或开启页面加载自动填充
- **profile 切换快捷键**（默认 `Alt+Shift+P`），三个快捷键均可在配置页录制修改
- **多页面配置**，按 URL pattern 匹配（支持字符串包含 / 正则）
- **并行组**（可选）— 显式声明同名字段并发填充，默认保持顺序以保护 select 级联 / 输入框联动等依赖
- 配置保存到 localStorage，跨设备可导入导出 JSON
- 走"原生 setter + 触发 input 事件"机制，Vue 2 / Vue 3 的 v-model 与 React 受控组件都能感知

> 深入原理见 [`docs/element-plus-filling.md`](./docs/element-plus-filling.md)（Element Plus 组件填充）与 [`docs/happy-dom.md`](./docs/happy-dom.md)（测试环境）；所属文档库入口见 [根 README](../README.md)。

## 快速开始

```bash
npm install
npm run build
```

把 `form-auto-fill.user.js` 拖到 Tampermonkey（或 Violentmonkey / Greasemonkey）即可。

## 安装油猴脚本

1. 安装浏览器扩展：[Tampermonkey](https://www.tampermonkey.net/)
2. 打开 Tampermonkey 控制面板 → 实用工具 → 把 `form-auto-fill.user.js` 拖入页面
3. 顶部菜单确认脚本已启用
4. 访问任意页面，按 `Alt+Shift+O`（Mac 上为 `Option+Shift+O`），控制台会输出填充日志
5. 同一个页面有多个 profile 时，按 `Alt+Shift+P` 循环切换；当前激活的 profile 会持久化到 localStorage

## 配置 — 三种方式

按推荐顺序：

### 方式 1：可视化配置页（推荐）

两种入口：

- **页面右下角浮动按钮** ⚙（圆形按钮，40×40，可拖动到任意位置，位置持久化）
- **快捷键 `Alt+Shift+K`**（与填充快捷键分离，专注于打开配置；可在配置页修改）

打开后是 Shadow DOM 隔离的弹窗，不受页面 CSS 影响。

**全局设置 Tab**
- 页面加载自动填充开关
- 页面右下角浮动按钮显示开关（关闭后仍可用快捷键打开配置页）
- 快捷键：点击输入框后直接按下新组合键即可录制（支持清空/禁用），分别对应填充触发键、profile 切换键和打开配置页快捷键；会对 Win/Meta、常见浏览器保留键、以及三个动作之间互相重复的组合给出冲突提示

**页面配置 Tab**
- 左侧：页面列表（含 name / urlPattern 预览），可增删
- 右侧：当前页面的 name / urlPattern / profile tabs / 字段表格
  - **profile tabs**：每个页面可保存多套数据（`default` + 自定义名）。支持新建/重命名/删除；当前编辑的 profile 高亮；运行时激活的 profile 标记为「激活」（与持久化的 localStorage 同步）。至少保留一个 profile
  - 每行字段：type 下拉（12 种）/ selector / **并行组** / value / 删除/上移/下移按钮
  - **selector 输入框可点击展开**为编辑弹窗（支持多行 / 等宽字体 / Cmd+Enter 保存）
  - value 输入框按 type 自动切换（checkbox 切换、数字 input、JSON 数组等）
  - 切换 type 自动重置 value 为该类型默认值

**底部按钮**
- 导入 JSON / 导出 JSON / 恢复默认 / 测试填充 / 取消 / 保存

配置保存到 `localStorage.form_autofill_config_v3`，下次打开页面直接生效，无需重新打包。
当前激活的 profile 单独存到 `localStorage.form_autofill_active_profiles`，按页面稳定 `id` 隔离（旧版按页面 name 存的记录会在首次读取时自动迁移；页面改名不再丢失激活态，同名页面之间也不会串）。

> 测试填充按钮会用当前 UI 内的配置（不保存也生效），并按当前选中的 profile 填充，方便边改边试。

### 方式 2：运行时注入（控制台 / DevTools）

在浏览器控制台执行一次，或在 Tampermonkey 里写一个先执行的脚本注入：

```js
window.__AUTOFILL_CONFIG__ = {
  PAGE_CONFIGS: [
    {
      name: '订单申请页',
      urlPattern: '/order/apply',
      profiles: {
        default: {
          fields: [
            { selector: '#orderId', value: 'ORD-001', type: 'input' },
            { selector: '.department .el-input__inner', value: 'tech', type: 'select' },
            { selector: '#agreeTerms', value: true, type: 'checkbox' },
          ],
        },
        demo: {
          fields: [
            { selector: '#orderId', value: 'DEMO-001', type: 'input' },
            // ...
          ],
        },
      },
    },
  ],
};
```

> 旧的 `fields: [...]` 写法仍兼容，自动归一化为 `profiles.default.fields`。

### 方式 3：修改源码（永久 + 默认值）

编辑 `src/config.js` 的 `DEFAULT_CONFIG`，然后 `npm run build` 重新打包。这个改的是默认值，用户配置页/注入的配置会覆盖它。

## 配置优先级链

```
window.__AUTOFILL_CONFIG__  >  localStorage(form_autofill_config_v3)  >  DEFAULT_CONFIG
```

逐级覆盖：注入 > 页面保存 > 源码默认值。

## 页面配置

```js
{
  name: '识别名（仅日志显示用）',
  urlPattern: '/order/apply',     // 字符串：URL includes 匹配
  // urlPattern: /\/order\/(apply|edit)/,  // 也支持正则（注意：localStorage / 导出会退化为空对象）
  profiles: {
    default: {
      fields: [
        { selector: '#orderId', value: 'ORD-001', type: 'input' },
        // ...
      ],
    },
    demo: {
      fields: [
        { selector: '#orderId', value: 'DEMO-001', type: 'input' },
        // ...
      ],
    },
  },
}
```

旧写法 `fields: [...]`（顶层）仍兼容，归一化为 `profiles.default.fields`。

`urlPattern`：
- **字符串**：`window.location.href.includes(pattern)`；空字符串不匹配任何页面（避免误匹配全站）
- **正则**：用 `pattern.test(currentUrl)` 测试；配置页里可直接写 `/pattern/flags` 字符串，导出 / 保存到 localStorage 时会序列化为 `/pattern/flags`，重新导入/读取时还原为 `RegExp`
- 兼容旧写法：字符串形式的 `/regex/`（含正则元字符或 flags）同样按正则匹配

## Profile（多套值）

一个 page config 下可保存多套 `fields`，称为 profile。运行时只有一个「激活 profile」参与填充。

- 命名：profile key 即名称（如 `default` / `demo` / `profile2`）
- 激活态：按 page id 持久化到 `localStorage.form_autofill_active_profiles`，跨刷新保留；旧版按 page name 的记录自动兼容迁移
- 切换：`SHORTCUT_PROFILE_SWITCH`（默认 `Alt+Shift+P`，配置页可改）循环到下一个；切换后立即清掉该 profile 字段的填充标记，下一次填充即可生效
- UI：page 详情顶部 tabs 显示所有 profile，当前活跃的标徽章；至少保留一个 profile

## 字段配置

每条 field 由 `selector` + `value` + `type` 组成，**可选** `parallelGroup` 控制是否与其他字段并行，**可选** `labelText` 作为 selector 找不到元素时的 label 文本兜底。

### select 的 value：按文本匹配，或按序号 `#N`

- 默认按选项的 `data-value` / 文本（label）精确匹配
- value 写成 `#N`（N 从 1 起）则直接选中面板中从上往下第 N 个**可见**选项，被 v-show 过滤掉的项不计数 —— 适合选项多、label 难抄的场景
- 若某个选项的文本恰好就是 `#2`，仍优先按文本匹配（序号只在文本都匹配不上时生效）
- 可过滤（filterable）的下拉用 `#N` 时不会把 `#2` 输进过滤框，仍是直接展开面板按序号点

### 并行组（同名字段并发填充）

默认所有字段按数组顺序**串行**填充 —— 这是有意为之，避免破坏 select 级联（A 选了才出 B 的 options）和输入框联动（A 的 input 事件跑完才推算 B）。

如果某些字段互相独立、可以同时填，给它们同一个 `parallelGroup`：

```js
fields: [
  { selector: '#city',      value: '北京',     type: 'select' },                       // 顺序
  { selector: '#district',  value: '朝阳区',   type: 'select' },                       // 等 city
  { selector: '#contact1',  value: '138...',   type: 'input',  parallelGroup: 'c' },  // 并行
  { selector: '#contact2',  value: '139...',   type: 'input',  parallelGroup: 'c' },  // 并行
  { selector: '#note',      value: '...',      type: 'input' },                        // 等 c 完成
],
```

**规则：**
- 无 `parallelGroup` / 空字符串 / 纯空白 → 视为未分组
- 同名字段在数组中**连续**出现时合并为一个并行组，组内 `Promise.all` 同时启动；**整组完成**后才执行下一段
- 同名字段被其他字段隔开时，按位置拆为多次独立的并行组（方便用户精确控制执行时机）

例：`[A("c"), B, C("c")]` 拆为 `c1=[A]` → `B` → `c2=[C]`，而非合并为 `c=[A,C]`。

**写在 UI：** 字段表格的"并行组"列，文本输入框。空 = 顺序；填名字（如 `c`）即加入同名并行组。空值会从配置中删除（不会留下空字符串字段）。

**⚠️ 不建议把多个 el-select / el-cascader 放进同一并行组。** Element Plus 在同一 tick 多次点击不同 select 的 wrapper 时只有一个能正常打开，另一个 wrapper 的 click 可能被 EP 内部吞掉 / 干扰 panel 互斥逻辑，导致看起来"填不上"。本工具已对每个 el-select / el-cascader 在打开新面板前主动派一次 outside-click 清理残留，但并行组里多个 select 仍属高风险场景，建议保持顺序。

### type 类型一览

| type | 适用组件 | value 格式 |
|---|---|---|
| `input` | `<input>` / `<textarea>` / el-input | 字符串 |
| `select` | `<select>` 或 el-select | 选项的 value 或文本 |
| `checkbox` | `<input type=checkbox>` / el-checkbox / el-checkbox-group | 单元素：`true`/`false`；组：`true`/`false` 或 JSON 数组（多选） |
| `radio` | `<input type=radio>` / el-radio / el-radio-group | 单元素：`true` 或匹配 value 的字符串；组：匹配 value/label 的字符串 |
| `range` / `slider` | `<input type=range>` / el-slider | 数字 |
| `switch` | el-switch | `true` / `false` |
| `input-number` | el-input-number | 数字 |
| `date` / `datetime` / `time` | el-date-picker / el-time-picker | 字符串（如 `'2026-09-21'`） |
| `cascader` | el-cascader | 字符串（单值）或数组（路径） |

> `checkbox` / `radio` 自动判定单元素还是组容器：若 selector 指向 `.el-checkbox-group` / `.el-radio-group`（或其子元素），按"按 label/value 匹配 + 可多选"处理；否则按单元素处理。

### selector 怎么写

CSS 选择器，写到目标元素即可。**推荐用配置页的「拾取页面元素」**：点击 selector 输入框打开编辑器 → 点「🎯 拾取页面元素」→ 在页面上点击目标元素，会自动生成 2~5 个唯一候选项（显示生成依据和匹配数量）供你选择，同时自动推荐 `type` 并提取 Label 文本兜底。

生成器会过滤 Element Plus / Vue / React 自动生成的动态 id（如 `el-id-3646-57`、`:r1:`），优先使用 `name`、`data-testid` 等稳定属性；如果目标没有稳定的纯 CSS 锚点，会退回「稳定祖先 + 结构路径」。

`labelText` 会在 selector 找不到元素时按表单 label 文本定位控件，特别适合 `el-form-item` 内部 input 没有稳定 `name`/`id` 的 Element Plus 表单。

对于 Element 组件，写**输入框本身**最简单：

```js
// el-input   → 直接用内部 input
{ selector: '.my-input .el-input__inner', type: 'input', value: '张三' }

// el-select → 也用内部 input，type: 'select' 会自动找 .el-select 容器
{ selector: '.my-select .el-input__inner', type: 'select', value: 'tech' }

// el-checkbox-group → 用容器，type=checkbox 自动按组处理（按 label/value 匹配，可多选）
{ selector: '.fruits-group', type: 'checkbox', value: ['苹果', '橘子'] }

// el-date-picker → 用内部 input，type: 'date' 自动找 .el-date-editor 容器
{ selector: '.my-date .el-input__inner', type: 'date', value: '2026-09-21' }
```

### 完整示例

```js
PAGE_CONFIGS: [
  {
    name: '员工档案',
    urlPattern: /\/employee\/(edit|new)/,
    fields: [
      { selector: '#name', type: 'input', value: '张三' },
      { selector: '#email', type: 'input', value: 'zhangsan@example.com' },
      { selector: '#age', type: 'input-number', value: 28 },
      { selector: '.dept-select .el-input__inner', type: 'select', value: 'tech' },
      { selector: '.region-select .el-input__inner', type: 'cascader', value: ['浙江', '杭州'] },
      { selector: '.skills-group', type: 'checkbox', value: ['JS', 'Vue'] },
      { selector: '.gender-group', type: 'radio', value: '女' },
      { selector: '.hire-date .el-input__inner', type: 'date', value: '2026-09-21' },
      { selector: '.active-switch', type: 'switch', value: true },
      { selector: '.level-slider', type: 'slider', value: 75 },
      { selector: '#agreeTerms', type: 'checkbox', value: true },
    ],
  },
],
```

## 快捷键

| 动作 | 默认组合 | 配置项 |
|---|---|---|
| 手动触发填充 | `Alt+Shift+O` | `SHORTCUT` |
| 切换 profile | `Alt+Shift+P` | `SHORTCUT_PROFILE_SWITCH` |
| 打开配置页 | `Alt+Shift+K` | `SHORTCUT_OPEN_CONFIG` |

快捷键对象结构：

```js
SHORTCUT_PROFILE_SWITCH: {
  key: 'P',         // 触发字母（大写，用于显示与兜底匹配）
  code: 'KeyP',     // KeyboardEvent.code，优先用它匹配（兼容 macOS Option 组合）
  ctrl: false,
  alt: true,
  shift: true,
  meta: false,
}
```

三个快捷键均可在配置页的"全局设置" Tab 点击输入框后**直接按组合键录制**；按 Backspace 清空即禁用。旧版本保存在 localStorage 里的 `Meta+Shift+O/P` 会自动迁移到新默认值。

> 填充触发键和打开配置页快捷键在 `<input>` / `<textarea>` / contenteditable 元素聚焦时**不触发**，避免误触；profile 切换快捷键在输入框聚焦时也生效。

## 自动填充

配置页"全局设置" → 勾选"页面加载自动填充"，或源码：

```js
AUTO_FILL_ON_LOAD: true
```

开启后脚本用 `MutationObserver` 监听 DOM，等所有目标元素出现后逐个填充。每个元素只填充一次（WeakSet 标记），不会重复。

## 备份与迁移

**导出**：配置页 → "导出 JSON" → 下载 `.json` 文件

**导入**：配置页 → "导入 JSON" → 选择文件；或编辑 JSON 后粘贴到控制台：

```js
window.__AUTOFILL_CONFIG__ = /* 粘贴 JSON 对象 */;
location.reload();
```

**跨设备同步**：因 localStorage 不跨设备，推荐用 export/import JSON 在多设备间搬运。

## 开发

```bash
npm install          # 装依赖
npm test             # 跑测试（Vitest + happy-dom）
npm run test:watch   # watch 模式
npm run test:coverage
npm run build        # 重新打包 form-auto-fill.user.js
```

修改 `src/` 下任何文件后必须 `npm run build` 才能让油猴脚本生效。配置页改动保存到 localStorage 即可，无需打包。

## 项目结构

```
src/
  matchers.js              URL 匹配（字符串 / 正则）
  dom-utils.js             原生 setter + wait / observeUntil
  config.js                DEFAULT_CONFIG + normalizeConfig + resolveConfig()（三级合并 / page id 派生）
  config-storage.js        localStorage 读写 + import/export + active profile（兼容旧 name key 迁移）
  config-types.js          12 种字段 type + 默认值
  config-ui.js             配置页状态 / 事件绑定 / 导入导出（Shadow DOM 隔离）
  floating-button.js       配置页浮动按钮（可拖动 / 位置持久化 / 视口裁剪）
  ui/
    styles.js              配置页 / 选择器弹窗样式
    helpers.js             escape / getPath / setPath / looksLikeHtml 等工具
    render.js              全局设置 / 页面配置 / 字段表格纯 HTML 渲染
    selector-editor.js     选择器编辑弹窗（拾取元素 / 候选 / label 兜底）
  fillers/
    native.js              原生表单填充
    element-plus.js        Element UI / Plus 组件填充
    index.js               注册表（按顺序匹配）
  shortcuts.js             快捷键归一化 / 录制 / 匹配 / 冲突提示
  selector-generator.js    CSS 选择器候选生成 / type 推荐 / label 文本提取
  field-resolver.js        selector → labelText 兜底定位目标元素
  element-picker.js        页面元素拾取悬浮层
  core.js                  tryFill / executeFill / autoFillIfEnabled / setupShortcut / cycleProfile / setupProfileSwitchShortcut
  index.js                 入口：装配、浮动按钮、油猴菜单命令、window.__AUTOFILL__
test/                      Vitest 单测（287 个）
build.js                   esbuild 打包脚本
form-auto-fill.user.js     打包产物（直接给油猴用）
user-script-header.txt     油猴 metadata header
```

## 配置页浮动按钮

- 默认位置：视口右下角，距边 24px
- 大小：40×40 圆形（仅 ⚙ 图标，不挡内容）
- 可拖动：pointer 事件（鼠标 / 触屏统一），超过 3px 视为拖动，避免和点击冲突；位置持久化到 `localStorage.form_autofill_fab_position`
- 视口边界裁剪，窗口缩放后也会自动夹回视口内
- 可在「全局设置」中关闭显示（`SHOW_FLOATING_BUTTON: false`）

## 原理（为什么会触发 Vue/React 更新）

直接 `el.value = 'x'` 在 Vue / React 中无效，因为它们 patch 了原生 setter 来追踪变化。本脚本通过 `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set` 拿到原生 setter，再 `setter.call(el, value)`，随后 dispatch `input` + `change` 事件 —— 这样 Vue 的 `@input` 监听、Element Plus 的内部状态、React 的 onChange 都会被触发。

el-select / el-cascader 因为下拉是异步渲染的面板，没法直接改值，所以走"click → 等面板出现 → 匹配 data-value / 文本 → click 选项"的链路，并带 2 秒超时保护。

## 限制

- 不支持 IE
- el-cascader / el-select 的异步面板依赖渲染时序，偶尔失败时再按一次快捷键即可
- 正则 urlPattern 在配置页/导出中以 `/pattern/flags` 字符串保存，重新读取时还原；源码注入方式可直接保留 RegExp
- 快捷键若与系统/浏览器冲突，可在配置页「全局设置」直接重新录制；三个动作之间重复绑定会给出警告
- 不支持 Ant Design / Naive UI / TDesign 等其他 UI 库（要扩展时，参考 `src/fillers/element-plus.js` 加一个新 filler 即可，core.js 无需改动）
- 元素拾取只支持主文档普通 DOM；跨域 iframe / Shadow DOM 内部元素无法拾取
- 运行时动态结构页面仍可能让结构路径失效，此时可改用 `labelText` 兜底
- 浏览器/系统级保留快捷键（如 Win/Meta 组合、Ctrl+W 等）无法被网页脚本稳定拦截，配置页会给出提示，建议改用其他组合

## 故障排查

**看不到右下角的 ⚙ 浮动按钮？**

- 检查浏览器控制台：是否有 `[自动填充] 快捷键已启用：...` 日志
- 按 `Alt+Shift+K` 打开配置页试试
- 确认脚本已启用：油猴图标 → 已安装脚本 → 通用表单自动填充（确认开关打开）
- 极少数站点会把 body 上的元素清掉。可以用 `document.body.appendChild(document.createElement('div'))` 验证 body 还在，然后查 `[data-autofill-fab]`

**profile 切换没生效？**

- 确认当前 URL 匹配了 page config（控制台应输出 `匹配到页面配置：xxx（profile: yyy）`）
- 仅 1 个 profile 时按切换快捷键会提示「无需切换」
- 配置保存的 active profile 隔离在 localStorage（按 page id，旧 name key 自动迁移），可清掉 `form_autofill_active_profiles` 复位

**selector 输入框写不下？**

- 点击输入框 → 弹出编辑器弹窗（760px 宽，支持换行）
- 编辑器内：`Cmd/Ctrl+Enter` 保存，`Esc` 取消，点击遮罩关闭
