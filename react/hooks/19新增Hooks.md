# React 19 新增 Hooks

React 19 新增了 4 个 Hook，它们几乎都围绕同一个核心概念：**Action**。

| Hook | 作用 |
| --- | --- |
| `useActionState` | 管理 Action 的返回状态 + pending 状态 |
| `useOptimistic` | 在请求完成前先展示"乐观"的结果 |
| `useFormStatus` | 在 `<form>` 的子组件里读取父级表单状态 |
| `use` | 在渲染中读取 Promise 或 Context |

配套阅读：[React渲染流程.md](./React渲染流程.md)、[18新增Hooks.md](./18新增Hooks.md)

## 先理解 Action

React 19 把**使用异步 transition 的函数**统称为 "Action"。约定上，Action 用来描述"用户想做的一件事"。

Action 自动帮你处理了四件事：

- **Pending 状态**：请求开始时为 true，最终 state 更新提交后自动重置
- **乐观更新**：配合 `useOptimistic`，请求还没回来就先给用户反馈
- **错误处理**：请求失败时触发 Error Boundary，并自动回滚乐观更新
- **表单**：`action` 和 `formAction` 属性现在可以直接传函数，提交后自动重置表单

> React 19 中，**同步和异步的 transition 触发函数都叫 Action**。和 Redux 的 action 概念类似，都代表一个意图并最终更新 state。

---

## useActionState

```js
const [state, formAction, isPending] = useActionState(fn, initialState, permalink?);
```

`fn` 的签名是 `async (previousState, formData) => newState`，它**返回的值就是新的 state**。

```jsx
import { useActionState } from 'react';

function ChangeName({ name, setName }) {
  const [error, submitAction, isPending] = useActionState(
    async (previousState, formData) => {
      const newName = formData.get('name');
      const error = await updateName(newName);
      if (error) {
        // 返回值会成为新的 state
        return error;
      }
      setName(newName);
      return null;
    },
    null, // initialState
  );

  return (
    <form action={submitAction}>
      <input type="text" name="name" defaultValue={name} />
      <button type="submit" disabled={isPending}>Update</button>
      {error && <p>{error}</p>}
    </form>
  );
}
```

要点：

- `state` 是 Action 最近一次返回的值，初始为 `initialState`
- `formAction` 直接给 `<form action={...}>`，React 会在提交时自动包一层 transition
- `isPending` 覆盖了整个异步过程（React 18 的 `startTransition` 做不到这一点，await 之后的更新会丢失 transition 标记）
- 第三个参数 `permalink` 用于渐进增强（SSR 时把状态编码到 URL），一般业务用不到

---

## useOptimistic

在请求完成之前，先把"乐观的结果"渲染出来；请求成功或失败后，React 自动切回真实值。

```js
const [optimisticState, addOptimistic] = useOptimistic(state, updateFn);
```

`updateFn` 的签名是 `(state, payload) => newState`，用来描述"在这个乐观状态下再叠加什么"。

```jsx
import { useOptimistic } from 'react';

function TodoList({ todos, addTodo }) {
  const [optimisticTodos, addOptimisticTodo] = useOptimistic(
    todos,
    (state, newTodoText) => [...state, { text: newTodoText, isPending: true }],
  );

  async function formAction(formData) {
    const newTodoText = formData.get('todo');
    // 立刻把新 todo 显示出来
    addOptimisticTodo(newTodoText);
    // 等真实数据写回
    await addTodo(newTodoText);
  }

  return (
    <form action={formAction}>
      <input type="text" name="todo" />
      <button type="submit">Add</button>
      <ul>
        {optimisticTodos.map((todo, i) => (
          <li key={i} style={{ opacity: todo.isPending ? 0.5 : 1 }}>
            {todo.text}
          </li>
        ))}
      </ul>
    </form>
  );
}
```

要点：

- `addOptimistic` **必须在 Action 或 transition 内部调用**，否则 React 会警告
- 请求失败时，React 会自动回滚到 `state`（真实的值）
- 第二个参数 `updateFn` 是 React 19 才有的，它可以让你在乐观状态上做增量更新，而不只是替换整个值

---

## useFormStatus

在 `<form>` 的**子组件**里读取父级 `<form>` 的状态。

```jsx
import { useFormStatus } from 'react-dom';

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}>
      {pending ? 'Saving...' : 'Submit'}
    </button>
  );
}

function MyForm() {
  return (
    <form action={submitAction}>
      <input type="text" name="name" />
      <SubmitButton />
    </form>
  );
}
```

要点：

- 从 **`react-dom`** 导入，不是 `react`
- 返回值包含 `pending`、`data`、`method`、`action`
- **必须在 `<form>` 的子组件中调用**，在 `<form>` 组件自身里调用拿到的是父级 form 的状态（通常为空）
- 和 `useActionState` 返回的 `isPending` 的区别：前者只反映**父级 form** 的状态，后者只反映**当前这个 Action**

---

## use

在渲染中读取 Promise 或 Context。

```jsx
import { use } from 'react';

function Comments({ commentsPromise }) {
  // use 会挂起（suspend），直到 promise resolve
  const comments = use(commentsPromise);
  return comments.map((comment) => <p key={comment.id}>{comment}</p>);
}

function Page({ commentsPromise }) {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <Comments commentsPromise={commentsPromise} />
    </Suspense>
  );
}
```

读取 Context 时，**可以放在条件分支里**——这是它和 `useContext` 最大的区别：

```jsx
import { use } from 'react';
import ThemeContext from './ThemeContext';

function Heading({ children }) {
  if (children == null) {
    return null;
  }
  // 提前 return 之后依然可以正常读取 Context
  const theme = use(ThemeContext);
  return <h1 style={{ color: theme.color }}>{children}</h1>;
}
```

### 和普通 Hooks 的区别

| | 普通 Hooks（`useState` 等） | `use` |
| --- | --- | --- |
| 能否条件调用 | ❌ 不能 | ✅ 可以 |
| 能否在循环里调用 | ❌ 不能 | ✅ 可以 |
| 能否在事件处理器里调用 | ❌ 不能 | ❌ 也不能 |
| 读取 Promise | ❌ | ✅（会挂起） |

也就是说，`use` 遵循 Hooks 的**调用位置**规则（只能在组件渲染期间调用），但不受"无条件调用"的限制。

### useEffect 仍然不可替代

`use` 只解决"读取数据"，不解决"执行副作用"：

- 定时器、事件监听、WebSocket 订阅、日志上报 —— 依然要 `useEffect`
- `useEffect` 提供的依赖项精细控制能力，`use` 给不了

另外注意：**不要在渲染中 `new Promise()`**，promise 应该在渲染外创建（或来自框架的缓存），否则每次渲染都会创建新 promise，导致永远挂起。

---

## 三个 Hook 配合使用

把 `useActionState` + `useOptimistic` + `useFormStatus` 组合起来，就是 React 19 推荐的表单写法：

```jsx
import { useActionState, useOptimistic } from 'react';
import { useFormStatus } from 'react-dom';

function TodoList({ todos, addTodo }) {
  const [optimisticTodos, addOptimisticTodo] = useOptimistic(
    todos,
    (state, text) => [...state, { text, isPending: true }],
  );

  const [error, formAction, isPending] = useActionState(
    async (prevError, formData) => {
      const text = formData.get('todo');
      try {
        addOptimisticTodo(text);
        await addTodo(text);
        return null;
      } catch (e) {
        return e.message;   // 返回值成为新的 state，错误信息直接展示
      }
    },
    null,
  );

  return (
    <form action={formAction}>
      <input type="text" name="todo" />
      <SubmitButton />
      <ul>
        {optimisticTodos.map((todo, i) => (
          <li key={i} style={{ opacity: todo.isPending ? 0.5 : 1 }}>{todo.text}</li>
        ))}
      </ul>
      {error && <p style={{ color: 'red' }}>{error}</p>}
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending}>{pending ? 'Saving...' : 'Add'}</button>;
}
```

数据流：

```
提交表单
  → Action 开始，pending = true
  → addOptimisticTodo 立刻把新项渲染出来（半透明）
  → await addTodo 请求发出
  → 成功：todos 更新，乐观状态与真实状态合并，pending = false
  → 失败：React 自动回滚乐观更新，error state 被设置
```

---

## React 19 的其它相关变更

这些不是新 Hook，但和上面的 Action 体系强相关，一并记一下：

| 变更 | 说明 |
| --- | --- |
| **ref 作为 prop** | 函数组件可以直接在 props 里接收 `ref`，不再需要 `forwardRef` |
| **ref 支持清理函数** | ref 回调可以返回清理函数，元素移除时自动调用 |
| **Context 直接当 Provider** | `<ThemeContext value={theme}>` 即可，不需要 `.Provider` 后缀 |
| **异步 transition** | `startTransition(async () => {...})` 里 `await` 之后的更新仍属于 transition（见 [18新增Hooks.md](./18新增Hooks.md)） |
| **`useDeferredValue` 初始值** | 新增第二个参数，避免首次渲染闪烁 |
| **文档元数据** | `<title>`、`<meta>`、`<link>` 可以直接在组件里渲染 |
| **hydration 错误降级** | 服务端和客户端不一致时不再抛错，改为在客户端重新渲染 |

---

## 小结

| Hook | 解决的问题 | 一句话 |
| --- | --- | --- |
| `useActionState` | Action 的状态管理和 pending | Action 返回什么，state 就是什么 |
| `useOptimistic` | 等请求返回的等待感 | 先展示乐观结果，失败自动回滚 |
| `useFormStatus` | 表单状态只能在 form 内读 | 在 form 子组件里读父级状态 |
| `use` | 异步数据和 Context 读取繁琐 | 渲染中直接读 Promise / Context |
