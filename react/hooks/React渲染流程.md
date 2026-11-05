# React 渲染流程（Render / Commit）

理解 React 的渲染流程，是理解 `useEffect` 执行时机、`useMemo` 什么时候重新计算、以及"为什么组件会莫名重渲染"的基础。

## 一、为什么 React 要把渲染拆成两个阶段

核心原因：**渲染要能被"打断/丢弃"，而 DOM 修改不能。**

假设一个页面很慢，用户点了一下就切走了。如果 React 一边算一边改 DOM，用户会看到"改了一半"的界面。所以 React 把工作分成两步：

| 阶段 | 做什么 | 关键性质 |
| --- | --- | --- |
| **Render 阶段** | 执行组件函数，算出"UI 应该长什么样" | 纯计算、**可被打断、可被丢弃、可执行多次** |
| **Commit 阶段** | 把算出来的结果真正写进 DOM | **同步、不可中断、只执行一次** |

Render 阶段产出的是**描述**（React element / Fiber tree），不是真实 DOM。Commit 阶段做的是「拿新描述和旧描述做 diff → 改真实 DOM」。

```
setState()
 ↓
[Render 阶段]  组件函数重新执行 → 产生新 Fiber tree（描述）
   ↓  （这一步可能被丢弃）
[Commit 阶段]  diff → 真实 DOM 更新
   ↓
[Layout 阶段]  useLayoutEffect 回调
   ↓
[浏览器绘制]
   ↓
[Passive 阶段] useEffect 回调     ← 异步，通常在绘制之后
```

## 二、Render 阶段发生了什么

组件函数被调用（也就是你写的 `function Counter()`），在里面：

- `useState` → 从 Fiber 上取出当前 state
- `useMemo` / `useCallback` → 计算并缓存
- `useRef` → 返回同一个对象
- `useEffect(callback, deps)` → **只做一件事：把 callback 登记到一个 effect 列表里，此刻 callback 并不执行**

最后组件返回 JSX。

这个阶段的特性：

1. **必须是纯函数**，不能有副作用（所以 render 里不能直接发请求、改 DOM）
2. **可能被执行多次**：
   - React 18+ `StrictMode` 在开发环境会故意调用两次组件函数，帮你发现 render 里的副作用
   - 并发模式下渲染可能被中断后重来
3. **可能被丢弃**：算了一半发现优先级变了（用户又点了别的），这次 render 的结果直接扔掉

> 这就是为什么 `useEffect` 的依赖项必须是**已经算出来**的量，而不能在 render 阶段就触发副作用。

## 三、Commit 阶段发生了什么

一旦 render 阶段顺利产出结果且没被打断，React 进入 commit。这个阶段**同步、不可中断**，做三类事：

### 1. Mutation 阶段（突变）—— 真正动 DOM

- 对比新旧 Fiber tree，把差异应用到真实 DOM（增删改属性、插入节点）
- 被卸载的组件，其 `useLayoutEffect` 的 cleanup 在这里执行

### 2. Layout 阶段（布局）—— 同步，在浏览器绘制前

- `useLayoutEffect` 的 cleanup + 回调
- 类组件的 `componentDidMount` / `componentDidUpdate`
- 浏览器**还没绘制**，所以这里可以同步读取 DOM 布局（`getBoundingClientRect`）并立即修改，避免闪烁

### 3. Passive 阶段（被动）—— 异步，在浏览器绘制后

- `useEffect` 的 cleanup + 回调
- 浏览器**已经绘制**了，用户可能已经看到旧画面

React 18 之后，`useEffect` 的回调被放进一个宏任务（`scheduler` 的 `MessageChannel`）里调度，所以它**必然发生在绘制之后**——这正是它和 `useLayoutEffect` 的根本差别。

## 四、时序图

```
用户点击 → setState(1)
│
├─ React 调度 → 发起新的 render
│
▼【Render 阶段】组件函数执行，产生新描述
│   └─ useEffect 只是把 callback 存起来，不执行
│
▼
【Commit · Mutation】DOM 被修改
│
▼
【Commit · Layout】useLayoutEffect 回调执行   ← 同步，绘制前
│
▼
╔═══════════════════════╗
║   浏览器绘制（paint）  ║  ← 用户看到新画面
╚═══════════════════════╝
│
▼
【Commit · Passive】useEffect 回调执行 ← 异步，绘制后
```

## 五、什么时候会触发 Render

这是排查"组件为什么重渲染"时最常查的一张清单。

### 1. 首次挂载（Mount）

组件第一次进入 React 树，执行一次 render + commit。这是所有 effect 第一次执行的时机。

### 2. 自身 state 更新

```jsx
const [count, setCount] = useState(0);
setCount(1);        // 触发
setCount(c => c + 1); // 触发（函数式更新）
```

React 会先用 `Object.is` 比较新旧 state，**如果值相同会直接中止，不触发 re-render**（少数场景会多渲染一次再放弃）。注意 `Object.is(NaN, NaN)` 为 `true`，所以 `NaN` 不会引发更新。

> `useReducer` 不同：reducer 每次都返回新对象时，即使内容等价也会触发渲染。

### 3. props 变化

父组件重新渲染并传入了新的 props 值。

### 4. 父组件重渲染（子组件跟着重渲染）

**这是最容易被忽略的一条**：父组件只要重渲染，子组件默认就会跟着重新执行 render 函数，**即使 props 的值完全没变**。

```jsx
function Parent() {
  const [n, setN] = useState(0);
  return (
    <>
      <button onClick={() => setN(n + 1)}>{n}</button>
      {/* n 变化 → Parent 重渲染 → Child 跟着重渲染（即使 child 的 props 没变） */}
      <Child />
    </>
  );
}
```

要阻止，用 `React.memo` 包一层：

```jsx
const Child = React.memo(function Child() { /* ... */ });
```

`React.memo` 做的是浅比较（`Object.is`），props 里若传了对象/数组字面量，比较必然不等，memo 会失效。

### 5. Context 的 value 变化

Provider 的 `value` 变了，所有消费该 Context 的组件都会重新渲染——**即使它们自己的 props 和 state 都没变**。

```jsx
<ThemeContext.Provider value={{ theme }}>  // 每次都是新对象
```

即使值内容相同，因为是引用比较，也会触发全量更新。用 `useMemo` 稳定 value 可以避免。

### 6. 外部 store 订阅更新

Redux / Zustand / MobX 等，本质上也是通过 `setState` 通知订阅者，最终触发 render。

### 7. 强制更新

- 类组件的 `this.forceUpdate()`（函数组件无对应 API）
- `useReducer` 的 `dispatch`

### 8. 开发环境特有

- React Fast Refresh（热更新）
- React DevTools 触发检查
- `StrictMode` 下 render 函数被**故意调用两次**（这是开发环境的探测行为，组件只挂载一次）

### 9. 并发特性相关

- `useTransition` / `useDeferredValue` 触发的低优先级渲染
- `Suspense` 边界内的渲染被挂起后重试
- React 19 的 `<Activity>` 组件在后台预渲染（隐藏时仍会 render）

### 不会触发 Render 的操作

| 操作 | 是否触发 render |
| --- | --- |
| 修改 `ref.current` | ❌ |
| 直接操作 DOM（`el.style.x = ...`） | ❌ |
| `useMemo` / `useCallback` 内部的计算 | ❌（本身只是缓存） |
| 读取 `useState` 返回的值 | ❌ |
| 修改普通外部变量 | ❌ |

> 这也是 React 的核心约束：**数据必须通过 state 才能驱动 UI**。绕开 state 直接改 DOM，React 不知道，你的下一次渲染就会把它覆盖掉。

### 重渲染 ≠ 重挂载

这是新手最容易混淆的一对概念：

| | 重新渲染（re-render） | 重新挂载（remount） |
| --- | --- | --- |
| 组件函数 | 再执行一次 | 再执行一次 |
| state | **保留** | **重置为初始值** |
| `useRef` | 保留 | 重置 |
| `useEffect` | 依赖变化时 cleanup → setup | cleanup → setup（等价于全新挂载） |
| DOM 节点 | 通常复用 | 销毁重建 |

`key` 变了会强制 remount：

```jsx
<Profile key={userId} />  // userId 变化 → 整个子树卸载重建
```

### 渲染次数 ≠ commit 次数

并发模式下 React 可能**渲染多次但只提交一次**。最典型的是 `useTransition`：

```jsx
const [isPending, startTransition] = useTransition();
startTransition(() => setQuery('a'));  // 可能先渲染一版旧内容，等新内容算完再一起提交
```

被丢弃的 render **不会触发任何 effect**，也不会改 DOM。

### 渲染优先级

React 18 的并发渲染让不同更新有了不同优先级：

| 优先级 | 来源 | 是否可被打断 |
| --- | --- | --- |
| 离散（sync） | 点击、输入等用户交互 | 不可被打断 |
| 默认 | `setTimeout`、Promise 回调 | 可被更高优先级打断 |
| 过渡（transition） | `useTransition` | 可被更高优先级打断 |

低优先级渲染算到一半遇到高优先级更新，会被**丢弃并重来**。所以一次交互最终可能触发多次 render，但只 commit 一次。

## 六、render 次数 ≠ effect 次数

这是 `useEffect` 依赖项最核心的心智模型：

| | 触发条件 | 闭包里的 state |
| --- | --- | --- |
| `useEffect(fn)` | 每次 commit 后 | 始终是最新值 |
| `useEffect(fn, [])` | 仅挂载后一次 | 首次 render 的快照 |
| `useEffect(fn, [a])` | 挂载后 + `a` 变化时 | 同上，但 `a` 变了会重建闭包 |

另外，React 18+ `StrictMode`（开发环境）会**故意**把 mount 阶段的 effect 执行两次（setup → cleanup → setup），用来暴露副作用里没做清理的问题。生产构建不会这样。

## 七、回到 hooks.md 那句"每次组件 render() 完后都执行"

这句话应该改写成更准确的版本：

> 不传依赖数组时，`useEffect` 的回调会在**每一次 commit 之后**执行一次（首次挂载那次 commit 也算）。

为什么强调 commit 而不是 render？因为：

- **render 次数 ≠ effect 次数**。`StrictMode` 下 render 跑两次但 effect 只跑一次（effect 的 setup→cleanup→setup 是 StrictMode 特有行为）。
- 一次 render 被丢弃时，根本没有 commit，也就没有 effect。
- 并发渲染下，React 可能算了很多遍 render，最后只 commit 一次。

所以更严谨的说法是：**effect 跟着"提交"走，不跟着"计算"走。**

## 八、为什么 effect 要放在绘制之后

因为 effect 里的代码通常是"和外部系统同步"——发请求、订阅、埋点、日志写入。这些事**用户看不到**，且**可以延后**，延后能避免阻塞交互。

但如果你需要在绘制前同步读取 DOM 布局（避免闪烁），就必须用 `useLayoutEffect`，它会阻塞绘制。

```jsx
// useEffect：绘制后执行，读到的可能已经是"下一帧"的布局
useEffect(() => {
  console.log('effect', el.offsetHeight);
}, []);

// useLayoutEffect：绘制前执行，保证读到的是刚提交的那一帧布局
useLayoutEffect(() => {
  console.log('layout', el.offsetHeight);
}, []);
```

## 九、一句话记忆

| Hook | 时机 | 能否被打断 | 阻塞绘制 |
| --- | --- | --- | --- |
| 组件函数体（render） | 计算 UI 描述 | 能 | 不阻塞（本来就还没画） |
| `useLayoutEffect` | commit 后、绘制前 | 否 | **阻塞** |
| `useEffect` | commit 后、绘制后 | 否 | 不阻塞 |

> **Render 负责"想清楚"，Commit 负责"改"，Layout 负责"看一眼刚改的结果"，Passive 负责"事后收尾"。**

## 十、排查工具

定位"为什么重渲染"时，可以用 React DevTools 的 **Highlight updates** 功能：开启后，任何组件发生 re-render 都会闪烁高亮，鼠标悬停还能看到是哪些 props / hooks 变化导致的。

配合 `<Profiler>` 组件可以直接量化每次 commit 的实际耗时：

```jsx
<Profiler id="App" onRender={(id, phase, actualDuration) => {
  console.log(id, phase, actualDuration);
}}>
  <App />
</Profiler>
```
