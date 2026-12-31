/**
 * DOM 工具
 * - nativeInputValueSetter: 绕过 React/Vue 的 patch，触发 v-model 更新
 * - wait: 异步延迟
 * - 等待下拉面板出现的 helper
 */

const inputValueSetter = Object.getOwnPropertyDescriptor(
  HTMLInputElement.prototype,
  'value'
)?.set;

const textareaValueSetter = Object.getOwnPropertyDescriptor(
  HTMLTextAreaElement.prototype,
  'value'
)?.set;

/**
 * 通过原生 setter 设置值，让 React/Vue 能监听到变化
 * @param {HTMLInputElement|HTMLTextAreaElement} el
 * @param {string} value
 */
export function setNativeValue(el, value) {
  if (!el) return;
  const setter = el.tagName === 'TEXTAREA' ? textareaValueSetter : inputValueSetter;
  if (setter) {
    setter.call(el, value);
  } else {
    el.value = value;
  }
}

/**
 * 触发 input + change 事件（bubble）
 */
export function triggerInputEvents(el) {
  if (!el) return;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

/**
 * 触发 focus + setNativeValue + input + change
 * 这是 el-input 的标准填充序列
 */
export function fillInput(el, value) {
  if (!el) return false;
  if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') return false;
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
  setNativeValue(el, value);
  triggerInputEvents(el);
  return true;
}

/**
 * 模拟用户点击 checkbox/radio：真实浏览器 click() 会切换状态并派发 change，
 * 但 happy-dom 等环境不一定派发。这里监听一次是否已有 change，没有才补发，
 * 避免真实页面 @change 逻辑被执行两次。
 * @param {HTMLInputElement} input
 * @param {boolean} desiredChecked
 * @returns {boolean} 点击期间是否收到过原生 change
 */
export function clickAndEnsureChange(input, desiredChecked) {
  // 禁用控件不强行改状态，也不补发 change
  if (input.disabled) return false;
  let sawChange = false;
  const onChange = () => {
    sawChange = true;
  };
  input.addEventListener('change', onChange);
  try {
    input.click();
  } finally {
    input.removeEventListener('change', onChange);
  }
  if (typeof desiredChecked === 'boolean' && input.checked !== desiredChecked) {
    input.checked = desiredChecked;
  }
  if (!sawChange) {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return sawChange;
}

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 等待直到 predicate 返回真值，或超时
 * @param {() => T} predicate
 * @param {number} timeout
 * @param {number} interval
 * @returns {Promise<T|null>}
 */
export async function waitFor(predicate, timeout = 2000, interval = 50) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const result = predicate();
    if (result) return result;
    await wait(interval);
  }
  return predicate();
}

/**
 * 监听下拉面板出现
 * @param {() => boolean} visibleCheck - 返回 truthy 表示面板已就绪
 * @param {number} timeout - 毫秒
 * @returns {Promise<any>}
 */
export function observeUntil(visibleCheck, timeout = 2000) {
  return new Promise((resolve) => {
    let resolved = false;
    let timer = null;
    const finish = (value) => {
      if (resolved) return;
      resolved = true;
      observer.disconnect();
      if (timer != null) clearTimeout(timer);
      resolve(value);
    };

    const observer = new MutationObserver(() => {
      const v = visibleCheck();
      if (v) finish(v);
    });
    const root = document.body || document.documentElement;
    if (root) {
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class', 'hidden'],
      });
    }

    const immediate = visibleCheck();
    if (immediate) {
      finish(immediate);
      return;
    }

    timer = setTimeout(() => finish(visibleCheck()), timeout);
  });
}

/**
 * 安全的 querySelector：捕获无效选择器（如用户从 DevTools 复制 outerHTML
 * 当成 selector 填进来）抛出的 SyntaxError，返回 null + 打 warning。
 * 整个填充链路 tryFill / executeFill / cycleProfile 都用这个，避免一个
 * 错选择器把整批字段都阻塞掉。
 * @param {Document|Element} root
 * @param {string} selector
 * @returns {Element|null}
 */
export function querySelectorSafe(root, selector) {
  if (!root || typeof selector !== 'string' || selector.trim() === '') return null;
  try {
    return root.querySelector(selector);
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn(
      `[自动填充] 无效的 CSS selector，已跳过：${selector.slice(0, 80)}${selector.length > 80 ? '...' : ''}`
    );
    return null;
  }
}

/**
 * 安全 querySelectorAll：与 querySelectorSafe 一致，但返回所有匹配元素数组。
 * @param {Document|Element} root
 * @param {string} selector
 * @returns {Element[]}
 */
export function querySelectorAllSafe(root, selector) {
  if (!root || typeof selector !== 'string' || selector.trim() === '') return [];
  try {
    return Array.from(root.querySelectorAll(selector));
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn(
      `[自动填充] 无效的 CSS selector，已跳过：${selector.slice(0, 80)}${selector.length > 80 ? '...' : ''}`
    );
    return [];
  }
}
