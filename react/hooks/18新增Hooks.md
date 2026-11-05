# React 18 新增 Hooks

React 18 的并发渲染（Concurrent Rendering）带来了 5 个新 Hook，它们共同解决一个核心问题：**在保证用户交互不卡顿的前提下，把"不紧急"的更新延后处理**。

| Hook | 作用 |
| --- | --- |
| `useTransition` | 把一组 state 更新标记为"非紧急"，并拿到 pending 状态 |
| `useDeferredValue` | 把一个值标记为"可延迟"，等价于单个值的 transition |
| `useId` | 生成服务端/客户端一致的唯一 id |
| `useSyncExternalStore` | 安全地订阅 React 之外的数据源 |
| `useInsertionEffect` | 在 DOM 变更前插入样式，仅供 CSS-in-JS 库使用 |

配套阅读：[React渲染流程.md](./React渲染流程.md)（Render / Commit 两阶段、调度优先级、哪些更新会触发 Render）

## 理解前提：调度优先级

React 18 给更新分了优先级，核心区分是**紧急更新（urgent）**和**非紧急更新（transition）**：

| 优先级 | 来源 | 能否被打断 |
| --- | --- | --- |
| 紧急（sync） | 点击、输入框等用户交互 | 不可被打断 |
| 默认 | `setTimeout`、Promise 回调 | 可被更高优先级打断 |
| 过渡（transition） | `useTransition` / `startTransition` | 可被更高优先级打断 |

transition 执行期间，调度器每 5 毫秒会把控制权交还主线程，检查有没有更紧急的工作，有就暂停 transition。**这就是为什么 transition 里的更新不会卡住输入框**。

同时记住两条规则（细节见 [React渲染流程.md](./React渲染流程.md)）：

1. transition 里的 state 在**渲染期间仍然是旧值**，直到这次 transition 被提交才变成新值。
2. transition 期间被丢弃的渲染**不会执行 effect**，也不会改 DOM。

---

## useTransition

把"代价大的、非紧急的" state 更新标记出来，让 React 先处理用户交互。

```
const [isPending, startTransition] = useTransition();
//     ---------  ---------------
//         ^                  ^
//         |                  |
//   是否有待执行的 transition   与全局 startTransition API 相同的函数
```

### 1. 全局 startTransition

不需要 pending 状态时，直接用 `react` 导出的 `startTransition`：

```jsx
import { startTransition } from 'react';

function handleInputChange(event) {
  startTransition(() => {
    setInputValue(event.target.value);
  });
}
```

上面的写法告诉 React：`inputValue` 的更新不紧急，可以等用户输入这个紧急更新处理完再算。

### 2. useTransition

需要知道"是否还在处理中"（比如要显示 loading）时，用 Hook 版本：

```jsx
const [isPending, startTransition] = useTransition();

function handleSubmit() {
  startTransition(async () => {
    const error = await updateName(name);
    if (error) {
      setError(error);
      return;
    }
    redirect("/path");
  });
}
```

`isPending` 会在 transition 开始时立刻变成 `true`，所有 transition 结束后变回 `false`，**不需要开发者手工维护 loading state**。

> **React 18 和 React 19 的差别**：React 18 要求 `startTransition` 的回调**整体是同步的**，如果里面有 `await`，`await` 之后的 state 更新就**不会**被标记成 transition（会变成紧急更新，阻塞交互）。
> React 19 起回调可以是 async，`await` 之后的更新仍然属于这个 transition。这带来的直接收益是：短时间内多次请求服务端不会产生竞态，中间状态不会一闪而过，用户只看到最终结果。

### 3. 注意事项

- **不要在 transition 里 `await` 之后读 ref**。transition 中的 state 更新是延后的，读到的可能还是旧值。
- **transition 不会让紧急更新等待**。它只是把非紧急更新往后排，不是加锁。
- 包裹的更新越少越好，transition 的价值在于"标记哪些更新不紧急"，而不是"把整个函数包起来"。

---

## useDeferredValue

`startTransition` 标记的是**一组 state 更新**，`useDeferredValue` 标记的是**一个变量**。两者背后是同一套优先级机制。

```jsx
import { useState, useDeferredValue } from 'react';

function SearchInput() {
  const [query, setQuery] = useState('');
  // 创建一个延迟的 query 值
  const deferredQuery = useDeferredValue(query);

  return (
    <div>
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {/* 用 deferredQuery 去渲染"不紧急"的部分 */}
      <SearchResults query={deferredQuery} />
    </div>
  );
}
```

输入框本身用的是**即时值** `query`，所以打字始终跟手；而搜索结果是"不紧急"的，用**延迟值** `deferredQuery` 渲染，React 会先保证输入框流畅，再去算搜索结果。

### 什么时候用哪个

| | `useTransition` | `useDeferredValue` |
| --- | --- | --- |
| 标记对象 | 一组 state 更新 | 一个变量 |
| 典型场景 | 点击后切换 tab、拉取数据 | 输入框联动搜索、筛选列表 |
| 需要自己写 setState 吗 | 需要 | 不需要 |

如果只是想让某个 state 变更"晚一点生效"，`useDeferredValue` 更省事——它不需要你把更新包进回调里。

### React 19 新增：第二个参数

React 19 为 `useDeferredValue` 增加了可选的初始值，避免首次渲染时闪烁：

```jsx
function Search({ deferredValue }) {
  // 首次渲染时 value 是 ''，之后才更新为 deferredValue
  const value = useDeferredValue(deferredValue, '');
  return <Results query={value} />;
}
```

### 注意事项

- **不要过度使用**。延迟是用户能感知到的，延迟的部分应该是"非关键路径"。
- 常见于搜索建议、滚动加载、大列表筛选这类场景。
- 需要更细粒度控制（比如"某些立即发生、某些稍后发生"）时，配合 `useTransition` 使用。

---

## useId

生成一个在服务端渲染和客户端 hydration 时**完全一致**的唯一 id。

```jsx
import { useId } from 'react';

function PasswordField() {
  const id = useId();
  return (
    <>
      <label htmlFor={id}>密码</label>
      <input id={id} type="password" />
    </>
  );
}
```

### 它解决什么问题

`label` 的 `htmlFor` 和 `input` 的 `id` 必须配对。如果自己用自增计数器或 `Math.random()` 生成：

- SSR 时服务器生成的 id 是 `:0:`、`:1:`
- 客户端 hydration 时重新生成，顺序或随机数可能对不上
- → React 报 hydration mismatch 警告，且无障碍关联失效

`useId` 由 React 统一生成，保证两端一致。

### 注意事项

- 只用于**无障碍属性**（`id`、`htmlFor`、`aria-describedby`、`aria-labelledby`）。
- **不要**用来生成列表 key，也不要用来当业务 ID。

---

## useSyncExternalStore

订阅 React 之外的数据源（浏览器 API、WebSocket、第三方 SDK 的 store 等），并且保证在并发渲染下读到的是**一致的**数据。

```jsx
import { useSyncExternalStore } from 'react';

function useOnlineStatus() {
  const subscribe = (callback) => {
    window.addEventListener('online', callback);
    window.addEventListener('offline', callback);
    return () => {
      window.removeEventListener('online', callback);
      window.removeEventListener('offline', callback);
    };
  };
  // 注意：必须返回缓存的值，不能每次 new 一个新对象
  const getSnapshot = () => navigator.onLine;
  // SSR 时没有 navigator，给一个默认值
  const getServerSnapshot = () => true;

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
```

### 什么时候用

如果用 `useEffect` + `useState` 手写订阅，会遇到两个问题：

1. **tearing（撕裂）**：并发渲染时，不同组件可能在同一次渲染中读到 store 的不同版本的数据。
2. **effect 时机太晚**：store 在 commit 之后才通知，React 要再渲染一次才能拿到新值，中间有一帧的旧数据。

`useSyncExternalStore` 把读取变成**渲染期同步读取**，绕开了这两个问题。

> ⚠️ **`getSnapshot` 必须返回稳定引用的值**。如果每次调用都返回一个新对象，React 会认为数据一直在变，进而陷入无限循环。

---

## useInsertionEffect

```jsx
useInsertionEffect(callback, deps);
```

在 **DOM 变更之前**执行。存在的唯一理由是：CSS-in-JS 库需要在浏览器应用 DOM 变更**之前**把样式规则插入 `<head>`，否则会出现一帧的无样式闪烁。

```jsx
useInsertionEffect(() => {
  const style = document.createElement('style');
  style.textContent = `.btn { color: ${color}; }`;
  document.head.appendChild(style);
  return () => style.remove();
}, [color]);
```

> ⚠️ **业务代码不要用 `useInsertionEffect`**。React 官方明确说明它不面向一般用途。大多数场景 `useLayoutEffect` 就够了（它同样在 DOM 变更后、绘制前执行）。

---

## 小结

| Hook | 解决的问题 | 一句话 |
| --- | --- | --- |
| `useTransition` | 非紧急更新阻塞交互 | 把更新标记成"可以等一等" |
| `useDeferredValue` | 联动更新拖慢输入 | 把一个变量标记成"可以等一等" |
| `useId` | SSR hydration id 不一致 | 生成两端一致的 id |
| `useSyncExternalStore` | 订阅外部数据时 tearing | 在渲染期同步读外部 store |
| `useInsertionEffect` | CSS-in-JS 样式闪烁 | DOM 变更前插入样式（仅库用） |
