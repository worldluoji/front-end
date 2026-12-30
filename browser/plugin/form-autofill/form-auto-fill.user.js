// ==UserScript==
// @name         通用表单自动填充（多页面+快捷键版 · Element UI / Plus）
// @namespace    http://tampermonkey.net/
// @version      3.2.0
// @description  支持多页面配置 + Element UI / Element Plus 组件 + 原生表单，含可视化配置页（右下角浮动按钮 / Ctrl+Alt+C）
// @author       You
// @match        *://*/*
// @grant        none
// @run-at       document-end
// ==/UserScript==


(() => {
  // src/dom-utils.js
  var _a;
  var inputValueSetter = (_a = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )) == null ? void 0 : _a.set;
  var _a2;
  var textareaValueSetter = (_a2 = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value"
  )) == null ? void 0 : _a2.set;
  function setNativeValue(el, value) {
    if (!el) return;
    const setter = el.tagName === "TEXTAREA" ? textareaValueSetter : inputValueSetter;
    if (setter) {
      setter.call(el, value);
    } else {
      el.value = value;
    }
  }
  function triggerInputEvents(el) {
    if (!el) return;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function fillInput(el, value) {
    if (!el) return false;
    if (el.tagName !== "INPUT" && el.tagName !== "TEXTAREA") return false;
    el.focus();
    setNativeValue(el, value);
    triggerInputEvents(el);
    return true;
  }
  var wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function waitFor(predicate, timeout = 2e3, interval = 50) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const result = predicate();
      if (result) return result;
      await wait(interval);
    }
    return predicate();
  }
  function observeUntil(visibleCheck, timeout = 2e3) {
    return new Promise((resolve) => {
      let resolved = false;
      const finish = (value) => {
        if (resolved) return;
        resolved = true;
        observer.disconnect();
        resolve(value);
      };
      const observer = new MutationObserver(() => {
        const v = visibleCheck();
        if (v) finish(v);
      });
      observer.observe(document.body, { childList: true, subtree: true });
      const immediate = visibleCheck();
      if (immediate) {
        finish(immediate);
        return;
      }
      setTimeout(() => finish(visibleCheck()), timeout);
    });
  }
  function querySelectorSafe(root, selector) {
    if (!root || typeof selector !== "string" || selector.trim() === "") return null;
    try {
      return root.querySelector(selector);
    } catch (e) {
      console.warn(
        `[\u81EA\u52A8\u586B\u5145] \u65E0\u6548\u7684 CSS selector\uFF0C\u5DF2\u8DF3\u8FC7\uFF1A${selector.slice(0, 80)}${selector.length > 80 ? "..." : ""}`
      );
      return null;
    }
  }

  // src/fillers/native.js
  function fillCheckbox(el, value) {
    if (el.type !== "checkbox") return false;
    const desired = !!value;
    if (el.checked === desired) return true;
    el.click();
    if (el.checked !== desired) {
      el.checked = desired;
    }
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return el.checked === desired;
  }
  function fillRadio(el, value) {
    if (el.type !== "radio") return false;
    if (value !== true && (value == null || el.value !== String(value))) {
      return false;
    }
    if (el.checked) return true;
    el.click();
    if (!el.checked) el.checked = true;
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return el.checked;
  }
  function fillRange(el, value) {
    if (el.type !== "range") return false;
    setNativeValue(el, value);
    triggerInputEvents(el);
    return true;
  }
  function fillSelect(el, value) {
    if (el.tagName !== "SELECT") return false;
    el.value = value == null ? "" : String(value);
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  var nativeFiller = {
    name: "native",
    match(el) {
      if (!el) return false;
      const tag = el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      return false;
    },
    fill(el, value, item) {
      if (!el) return false;
      const type = item && item.type || (el.type || el.tagName).toLowerCase();
      switch (type) {
        case "input":
        case "textarea":
        case "text":
        case "number":
        case "password":
        case "email":
          return fillInput(el, value);
        case "checkbox":
        case "switch":
          return fillCheckbox(el, value);
        case "radio":
          return fillRadio(el, value);
        case "range":
        case "slider":
          return fillRange(el, value);
        case "select":
          return fillSelect(el, value);
        default: {
          if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
            return fillInput(el, value);
          }
          return false;
        }
      }
    }
  };

  // src/fillers/element-plus.js
  var SELECTOR = {
    // 兼容 Element Plus 2.5 及更早（.el-input__inner）与 2.6+（.el-select__input）
    // 同时兼容 .el-select-v2（虚拟列表 select）/ .el-tree-select —— 用户可能选中
    // placeholder / suffix / dropdown-item 等非输入元素，只要祖先里有 EP select 容器就算
    elSelect: ".el-select, .el-select-v2, .el-tree-select",
    elSelectInput: ".el-input__inner, .el-select__input, .el-select-v2__input, .el-tree-select__input",
    elSelectWrapper: ".el-input, .el-select__wrapper, .el-select-v2__wrapper, .el-tree-select__wrapper",
    elSelectDropdown: ".el-select-dropdown, .el-select-v2__popper, .el-tree-select__popper",
    elSelectItem: ".el-select-dropdown__item, .el-select-v2__list-item, li.el-vl__item",
    // 可过滤 select：EP 在容器上加 is-filterable class（或 input 上有 el-select__input 而非 readonly）
    elSelectFilterable: ".el-select.is-filterable, .el-select.is-searchable",
    elCascader: ".el-cascader",
    elCascaderPanel: ".el-cascader-panel",
    elCascaderMenu: ".el-cascader-menu",
    elCascaderNode: ".el-cascader-node",
    elCascaderSuggestionItem: ".el-cascader-suggestion__item",
    // el-date-editor 在 2.6+ 也改为 .el-input 容器，但内部 input 仍然可能是 .el-input__inner
    elDatePicker: ".el-date-editor, .el-date-editor.el-input, .el-date-editor.el-input__wrapper",
    elDatePickerInput: "input.el-input__inner, input.el-date-editor-input, .el-input__inner, .el-range-input",
    elInputNumber: ".el-input-number",
    elInputNumberInput: "input.el-input-number__input",
    elInputNumberDecrease: ".el-input-number__decrease",
    elInputNumberIncrease: ".el-input-number__increase",
    elSwitch: ".el-switch",
    elSwitchInput: 'input[type="checkbox"]',
    elSlider: ".el-slider",
    elSliderInput: 'input[type="range"]',
    elCheckboxGroup: ".el-checkbox-group",
    elCheckbox: ".el-checkbox",
    elCheckboxInput: 'input[type="checkbox"]',
    elCheckboxOriginal: ".el-checkbox__original",
    elRadioGroup: ".el-radio-group",
    elRadio: ".el-radio",
    elRadioInput: 'input[type="radio"]'
  };
  function findElSelectContainer(el) {
    const container = el.closest(SELECTOR.elSelect);
    if (container) return container;
    let p = el.parentElement;
    while (p) {
      if (p.matches('[class*="el-select__"], [class*="el-select-v2__"], [class*="el-tree-select__"]')) {
        return p;
      }
      p = p.parentElement;
    }
    return null;
  }
  function isDropdownVisible(d) {
    if (d.style.display === "none") return false;
    if (d.classList.contains("is-hidden")) return false;
    const popper = d.closest(".el-popper");
    if (popper && popper.style.display === "none") return false;
    return true;
  }
  function getVisibleDropdown() {
    const dropdowns = document.querySelectorAll(SELECTOR.elSelectDropdown);
    for (const d of dropdowns) {
      if (isDropdownVisible(d)) return d;
    }
    return null;
  }
  function findOwnDropdown(input) {
    const listId = input.getAttribute("aria-controls");
    if (!listId) return null;
    const list = document.getElementById(listId);
    const own = list ? list.closest(SELECTOR.elSelectDropdown) : null;
    return own && isDropdownVisible(own) ? own : null;
  }
  function findOption(dropdown, value) {
    const strValue = value == null ? "" : String(value);
    const items = dropdown.querySelectorAll(SELECTOR.elSelectItem);
    for (const opt of items) {
      if (opt.getAttribute("disabled") !== null) continue;
      const dv = opt.getAttribute("data-value");
      if (dv != null && dv === strValue) return opt;
    }
    const normalize = (s) => (s || "").replace(/\s+/g, " ").replace(/ /g, " ").trim();
    const target = normalize(strValue);
    for (const opt of items) {
      if (opt.getAttribute("disabled") !== null) continue;
      if (normalize(opt.textContent) === target) return opt;
    }
    const m = /^#(\d+)$/.exec(strValue);
    if (m) {
      const n = Number(m[1]);
      if (n >= 1) {
        let count = 0;
        for (const opt of items) {
          if (opt.style.display === "none") continue;
          count++;
          if (count === n) return opt;
        }
      }
      return null;
    }
    return null;
  }
  function closeOpenSelectDropdowns() {
    const dropdowns = document.querySelectorAll(SELECTOR.elSelectDropdown);
    for (const d of dropdowns) {
      if (!isDropdownVisible(d)) continue;
      document.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, cancelable: true })
      );
      return true;
    }
    return false;
  }
  function closeOpenCascaderPanels() {
    const panels = document.querySelectorAll(SELECTOR.elCascaderPanel);
    for (const p of panels) {
      if (!isDropdownVisible(p)) continue;
      document.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, cancelable: true })
      );
      return true;
    }
    return false;
  }
  function logSelectFailure(reason, details) {
    console.warn(`[\u81EA\u52A8\u586B\u5145] el-select \u586B\u5145\u5931\u8D25: ${reason}`, details == null ? "" : details);
    return false;
  }
  async function fillElSelect(el, value) {
    const container = findElSelectContainer(el);
    if (!container) return logSelectFailure("\u672A\u627E\u5230 el-select \u5BB9\u5668", el.className);
    const input = container.querySelector(SELECTOR.elSelectInput);
    if (!input) return logSelectFailure("\u5BB9\u5668\u5185\u672A\u627E\u5230 input", container.className);
    const strValue = value == null ? "" : String(value);
    if (input.value === strValue) return true;
    if (closeOpenSelectDropdowns()) {
      await waitFor(() => !getVisibleDropdown(), 500, 20);
    }
    const isFilterable = container.matches(SELECTOR.elSelectFilterable) || !!container.querySelector(SELECTOR.elSelectFilterable) || !!container.closest(SELECTOR.elSelectFilterable);
    const isIndexValue = /^#\d+$/.test(strValue);
    if (isFilterable && !input.readOnly && !isIndexValue) {
      return fillElSelectFilterable(container, input, value, strValue);
    }
    const wrapper = container.querySelector(SELECTOR.elSelectWrapper) || container.closest(SELECTOR.elSelectWrapper) || input;
    wrapper.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    wrapper.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    wrapper.click();
    input.dispatchEvent(new Event("focus", { bubbles: true }));
    const hasOwnRef = input.hasAttribute("aria-controls");
    const dropdown = await waitFor(
      () => findOwnDropdown(input) || (!hasOwnRef ? getVisibleDropdown() : null),
      2e3,
      25
    );
    if (!dropdown) {
      const panels = Array.from(document.querySelectorAll(SELECTOR.elSelectDropdown));
      const own = findOwnDropdown(input);
      closeOpenSelectDropdowns();
      input.dispatchEvent(new Event("blur", { bubbles: true }));
      return logSelectFailure("2s \u5185\u672A\u7B49\u5230\u53EF\u89C1\u7684\u4E0B\u62C9\u9762\u677F", {
        ariaControls: input.getAttribute("aria-controls"),
        ownPanelFound: !!document.getElementById(
          input.getAttribute("aria-controls") || "__none__"
        ),
        ownPanelVisible: !!own,
        panels: panels.map((d) => {
          const popper = d.closest(".el-popper");
          return {
            cls: d.className,
            own: own === d,
            display: d.style.display || "(inline\u7A7A)",
            popperDisplay: popper ? popper.style.display || "(inline\u7A7A)" : "(\u65E0popper\u7956\u5148)"
          };
        })
      });
    }
    await wait(30);
    const option = findOption(dropdown, value);
    if (!option) {
      const candidates = Array.from(
        dropdown.querySelectorAll(SELECTOR.elSelectItem)
      ).map((li) => ({
        text: (li.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40),
        disabled: li.classList.contains("is-disabled")
      }));
      closeOpenSelectDropdowns();
      input.dispatchEvent(new Event("blur", { bubbles: true }));
      return logSelectFailure("\u9762\u677F\u91CC\u627E\u4E0D\u5230\u5339\u914D\u9009\u9879", {
        value: strValue,
        isOwnPanel: findOwnDropdown(input) === dropdown,
        candidates
      });
    }
    option.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await wait(30);
    if (!option.classList.contains("is-selected") && !option.classList.contains("selected") && option.getAttribute("aria-selected") !== "true") {
      console.warn(
        "[\u81EA\u52A8\u586B\u5145] el-select: \u5DF2\u70B9\u51FB\u9009\u9879\uFF0C\u4F46 30ms \u5185\u672A\u89C1 is-selected/aria-selected\uFF0Cv-model \u53EF\u80FD\u6CA1\u6709\u66F4\u65B0\uFF08\u82E5\u9875\u9762\u4E0A\u9009\u4E2D\u503C\u4E0D\u5BF9\u8BF7\u68C0\u67E5\u914D\u7F6E\u7684 value \u4E0E\u9009\u9879 label \u662F\u5426\u4E00\u81F4\uFF09"
      );
    }
    return true;
  }
  async function fillElSelectFilterable(container, input, value, strValue) {
    input.focus();
    setNativeValue(input, "");
    triggerInputEvents(input);
    setNativeValue(input, strValue);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const hasOwnRef = input.hasAttribute("aria-controls");
    const dropdown = await waitFor(
      () => findOwnDropdown(input) || (!hasOwnRef ? getVisibleDropdown() : null),
      2e3,
      25
    );
    if (!dropdown) {
      closeOpenSelectDropdowns();
      input.dispatchEvent(new Event("blur", { bubbles: true }));
      return false;
    }
    await wait(80);
    const option = findOption(dropdown, value);
    if (!option) {
      closeOpenSelectDropdowns();
      input.dispatchEvent(new Event("blur", { bubbles: true }));
      return false;
    }
    option.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    option.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    option.click();
    await wait(30);
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  function fillElInputNumber(el, value) {
    const container = el.closest(SELECTOR.elInputNumber) || el.parentElement;
    const input = container && container.querySelector(SELECTOR.elInputNumberInput) || el;
    if (!input || input.tagName !== "INPUT") return false;
    input.focus();
    setNativeValue(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  function getCascaderPanel(container) {
    return container.querySelector(SELECTOR.elCascaderPanel);
  }
  function getCascaderMenus(container) {
    const panel = getCascaderPanel(container);
    if (!panel) return [];
    return Array.from(panel.querySelectorAll(SELECTOR.elCascaderMenu));
  }
  async function fillElCascader(el, value) {
    const container = el.closest(SELECTOR.elCascader);
    if (!container) return false;
    const input = container.querySelector(SELECTOR.elSelectInput);
    if (!input) return false;
    const path = Array.isArray(value) ? value.map(String) : [String(value)];
    if (closeOpenCascaderPanels()) {
      await wait(10);
    }
    input.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    input.click();
    input.dispatchEvent(new Event("focus", { bubbles: true }));
    const panel = await observeUntil(() => getCascaderPanel(container), 2e3);
    if (!panel) {
      closeOpenCascaderPanels();
      input.dispatchEvent(new Event("blur", { bubbles: true }));
      return false;
    }
    await wait(50);
    for (let i = 0; i < path.length; i++) {
      const target = path[i];
      const menus = getCascaderMenus(container);
      const menu = menus[i];
      if (!menu) {
        closeOpenCascaderPanels();
        input.dispatchEvent(new Event("blur", { bubbles: true }));
        return false;
      }
      const nodes = menu.querySelectorAll(SELECTOR.elCascaderNode);
      let matched = null;
      for (const node of nodes) {
        if (node.classList.contains("is-disabled")) continue;
        const dv = node.getAttribute("data-value");
        if (dv != null && dv === target) {
          matched = node;
          break;
        }
      }
      if (!matched) {
        closeOpenCascaderPanels();
        input.dispatchEvent(new Event("blur", { bubbles: true }));
        return false;
      }
      matched.click();
      await wait(60);
    }
    await wait(30);
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  function fillElDatePicker(el, value) {
    const container = el.closest(SELECTOR.elDatePicker) || el.parentElement;
    if (!container) return false;
    const rangeInputs = Array.from(
      container.querySelectorAll(".el-range-input")
    );
    if (rangeInputs.length >= 2) {
      if (Array.isArray(value) && value.length >= 2) {
        const ok1 = fillInput(rangeInputs[0], value[0]);
        const ok2 = fillInput(rangeInputs[1], value[1]);
        return ok1 || ok2;
      }
      return fillInput(rangeInputs[0], value);
    }
    const input = container && container.querySelector(SELECTOR.elDatePickerInput) || el;
    if (!input || input.tagName !== "INPUT") return false;
    return fillInput(input, value);
  }
  async function fillElCheckbox(el, value) {
    const input = el.tagName === "INPUT" && el.type === "checkbox" ? el : el.querySelector(SELECTOR.elCheckboxInput);
    if (!input) return false;
    const desired = !!value;
    if (input.checked === desired) return true;
    input.click();
    if (input.checked !== desired) {
      input.checked = desired;
    }
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return input.checked === desired;
  }
  function logGroupCandidates(kind, container, inputs, labelSelector, configured) {
    const candidates = inputs.map((input) => {
      const wrapper = input.closest(`.el-${kind}`);
      const labelEl = wrapper ? wrapper.querySelector(labelSelector) : null;
      return {
        value: input.value,
        label: labelEl ? (labelEl.textContent || "").trim() : ""
      };
    });
    console.warn(
      `[\u81EA\u52A8\u586B\u5145] el-${kind}-group \u672A\u5339\u914D\u5230\u4EFB\u4F55\u5019\u9009\uFF1A
  \u914D\u7F6E value: ${JSON.stringify(configured)}
  \u5019\u9009 (${candidates.length}):
` + candidates.map((c, i) => `    [${i}] value=${JSON.stringify(c.value)} label=${JSON.stringify(c.label)}`).join("\n")
    );
  }
  async function fillElCheckboxGroup(el, value) {
    const container = el.closest(SELECTOR.elCheckboxGroup);
    if (!container) return false;
    const values = Array.isArray(value) ? value.map(String) : [String(value)];
    const inputs = Array.from(
      container.querySelectorAll(SELECTOR.elCheckboxInput)
    );
    let any = false;
    for (const input of inputs) {
      const wrapper = input.closest(SELECTOR.elCheckbox);
      const labelEl = wrapper ? wrapper.querySelector(".el-checkbox__label") : null;
      const labelText = labelEl ? (labelEl.textContent || "").trim() : "";
      const nativeValue = input.value;
      const matched = values.includes(nativeValue) || values.includes(labelText);
      if (matched && !input.checked) {
        input.click();
        if (!input.checked) input.checked = true;
        input.dispatchEvent(new Event("change", { bubbles: true }));
        any = true;
      } else if (matched) {
        any = true;
      }
    }
    if (!any) {
      logGroupCandidates("checkbox", container, inputs, ".el-checkbox__label", values);
    }
    return any;
  }
  async function fillElRadio(el, value) {
    const input = el.tagName === "INPUT" && el.type === "radio" ? el : el.querySelector(SELECTOR.elRadioInput);
    if (!input) return false;
    const strValue = value == null ? "" : String(value);
    if (input.value !== strValue) return false;
    if (input.checked) return true;
    input.focus();
    input.click();
    if (!input.checked) input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await wait(0);
    return input.checked;
  }
  async function fillElRadioGroup(el, value) {
    const container = el.closest(SELECTOR.elRadioGroup);
    if (!container) return false;
    const strValue = value == null ? "" : String(value);
    const inputs = Array.from(
      container.querySelectorAll(SELECTOR.elRadioInput)
    );
    for (const input of inputs) {
      const wrapper = input.closest(SELECTOR.elRadio);
      const labelEl = wrapper ? wrapper.querySelector(".el-radio__label") : null;
      const labelText = labelEl ? (labelEl.textContent || "").trim() : "";
      if (input.value === strValue || labelText === strValue) {
        if (!input.checked) {
          input.focus();
          input.click();
          if (!input.checked) input.checked = true;
          input.dispatchEvent(new Event("change", { bubbles: true }));
          await wait(0);
        }
        return true;
      }
    }
    logGroupCandidates("radio", container, inputs, ".el-radio__label", strValue);
    return false;
  }
  async function fillElSwitch(el, value) {
    const container = el.closest(SELECTOR.elSwitch);
    if (!container) return false;
    const input = container.querySelector(SELECTOR.elSwitchInput);
    if (!input) return false;
    const desired = !!value;
    if (input.checked === desired) return true;
    input.click();
    if (input.checked !== desired) {
      input.checked = desired;
    }
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return input.checked === desired;
  }
  function fillElSlider(el, value) {
    const container = el.closest(SELECTOR.elSlider);
    if (!container) return false;
    const input = container.querySelector(SELECTOR.elSliderInput) || el;
    if (!input || input.type !== "range") return false;
    setNativeValue(input, value);
    triggerInputEvents(input);
    return true;
  }
  var elementPlusFiller = {
    name: "element-plus",
    match(el, item) {
      if (!el) return false;
      const type = item && item.type || "";
      const inElSelect = !!findElSelectContainer(el);
      const inElCascader = !!el.closest(SELECTOR.elCascader);
      const inElDatePicker = !!el.closest(SELECTOR.elDatePicker);
      const inElInputNumber = !!el.closest(SELECTOR.elInputNumber);
      const inElSwitch = !!el.closest(SELECTOR.elSwitch);
      const inElSlider = !!el.closest(SELECTOR.elSlider);
      const inElCheckboxGroup = !!el.closest(SELECTOR.elCheckboxGroup);
      const inElCheckbox = !!el.closest(SELECTOR.elCheckbox);
      const inElRadioGroup = !!el.closest(SELECTOR.elRadioGroup);
      const inElRadio = !!el.closest(SELECTOR.elRadio);
      if (type === "select") return inElSelect;
      if (type === "cascader") return inElCascader;
      if (type === "input-number" || type === "number-input")
        return inElInputNumber;
      if (type === "date" || type === "datetime" || type === "time")
        return inElDatePicker;
      if (type === "checkbox") {
        return inElCheckbox || inElCheckboxGroup || el.tagName === "INPUT" || el.tagName === "LABEL";
      }
      if (type === "radio") {
        return inElRadio || inElRadioGroup || el.tagName === "INPUT" || el.tagName === "LABEL";
      }
      if (type === "switch") return inElSwitch;
      if (type === "slider") return inElSlider;
      return inElSelect || inElCascader || inElInputNumber || inElDatePicker || inElSwitch || inElSlider || inElCheckboxGroup || inElCheckbox || inElRadioGroup || inElRadio;
    },
    fill(el, value, item) {
      const type = item && item.type || "";
      if (type === "select" && findElSelectContainer(el)) {
        return fillElSelect(el, value);
      }
      if (type === "cascader" && el.closest(SELECTOR.elCascader)) {
        return fillElCascader(el, value);
      }
      if ((type === "input-number" || type === "number-input") && el.closest(SELECTOR.elInputNumber)) {
        return fillElInputNumber(el, value);
      }
      if ((type === "date" || type === "datetime" || type === "time") && el.closest(SELECTOR.elDatePicker)) {
        return fillElDatePicker(el, value);
      }
      if (type === "checkbox") {
        const group = el.closest(SELECTOR.elCheckboxGroup);
        if (Array.isArray(value) || group) {
          return fillElCheckboxGroup(el, value);
        }
        if (el.closest(SELECTOR.elCheckbox) || el.tagName === "INPUT" || el.tagName === "LABEL") {
          return fillElCheckbox(el, value);
        }
        return false;
      }
      if (type === "radio") {
        if (el.closest(SELECTOR.elRadioGroup)) {
          return fillElRadioGroup(el, value);
        }
        if (el.closest(SELECTOR.elRadio) || el.tagName === "INPUT" || el.tagName === "LABEL") {
          return fillElRadio(el, value);
        }
        return false;
      }
      if (type === "switch" && el.closest(SELECTOR.elSwitch)) {
        return fillElSwitch(el, value);
      }
      if (type === "slider" && el.closest(SELECTOR.elSlider)) {
        return fillElSlider(el, value);
      }
      if (findElSelectContainer(el)) return fillElSelect(el, value);
      if (el.closest(SELECTOR.elCascader)) return fillElCascader(el, value);
      if (el.closest(SELECTOR.elInputNumber)) return fillElInputNumber(el, value);
      if (el.closest(SELECTOR.elDatePicker)) return fillElDatePicker(el, value);
      if (el.closest(SELECTOR.elSwitch)) return fillElSwitch(el, value);
      if (el.closest(SELECTOR.elSlider)) return fillElSlider(el, value);
      if (el.closest(SELECTOR.elCheckboxGroup))
        return fillElCheckboxGroup(el, value);
      if (el.closest(SELECTOR.elCheckbox))
        return fillElCheckbox(el, value);
      if (el.closest(SELECTOR.elRadio))
        return fillElRadio(el, value);
      if (el.closest(SELECTOR.elRadioGroup))
        return fillElRadioGroup(el, value);
      return false;
    }
  };

  // src/fillers/index.js
  var fillers = [elementPlusFiller, nativeFiller];

  // src/matchers.js
  function isUrlMatch(pattern, currentUrl) {
    if (pattern == null) return false;
    if (pattern instanceof RegExp) {
      pattern.lastIndex = 0;
      return pattern.test(currentUrl);
    }
    if (typeof pattern === "string") return currentUrl.includes(pattern);
    return false;
  }
  function findMatchingConfig(configs, currentUrl) {
    if (!Array.isArray(configs)) return null;
    for (const config of configs) {
      if (isUrlMatch(config == null ? void 0 : config.urlPattern, currentUrl)) return config;
    }
    return null;
  }

  // src/shortcuts.js
  function detectPlatform() {
    var _a3;
    if (typeof navigator === "undefined") return "other";
    const uaDataPlatform = (_a3 = navigator.userAgentData) == null ? void 0 : _a3.platform;
    if (uaDataPlatform) {
      const p = uaDataPlatform.toLowerCase();
      if (p.includes("mac")) return "mac";
      if (p.includes("win")) return "windows";
      return "other";
    }
    const ua = navigator.userAgent || "";
    if (/macintosh|mac os x/i.test(ua)) return "mac";
    if (/windows/i.test(ua)) return "windows";
    return "other";
  }
  function deriveCode(key) {
    const k = String(key || "").toUpperCase();
    if (/^[A-Z]$/.test(k)) return `Key${k}`;
    if (/^[0-9]$/.test(k)) return `Digit${k}`;
    if (/^F([1-9]|1[0-2])$/.test(k)) return k;
    return "";
  }
  function sameModifiers(a, b) {
    return !!a.ctrl === !!b.ctrl && !!a.alt === !!b.alt && !!a.shift === !!b.shift && !!a.meta === !!b.meta;
  }
  function isLegacyShortcut(raw, legacy) {
    if (!raw || !legacy) return false;
    if (raw.code) return false;
    if (String(raw.key || "").toUpperCase() !== String(legacy.key || "").toUpperCase()) {
      return false;
    }
    return sameModifiers(raw, legacy);
  }
  function normalizeShortcut(raw, fallback, legacyDefault) {
    const base = fallback || { key: "", ctrl: false, alt: false, shift: false, meta: false };
    if (!raw || typeof raw !== "object") {
      return { ...base, code: base.code || deriveCode(base.key) };
    }
    if (legacyDefault && isLegacyShortcut(raw, legacyDefault)) {
      return { ...fallback, code: fallback.code || deriveCode(fallback.key) };
    }
    const key = raw.key == null ? base.key : String(raw.key).toUpperCase();
    const merged = {
      key,
      code: raw.code != null ? String(raw.code) : deriveCode(key) || base.code || "",
      ctrl: raw.ctrl == null ? !!base.ctrl : !!raw.ctrl,
      alt: raw.alt == null ? !!base.alt : !!raw.alt,
      shift: raw.shift == null ? !!base.shift : !!raw.shift,
      meta: raw.meta == null ? !!base.meta : !!raw.meta
    };
    if (!merged.key) merged.code = "";
    return merged;
  }
  function keyFromEvent(e) {
    const code = e.code || "";
    if (/^Key([A-Z])$/.test(code)) {
      return { key: code.slice(3), code };
    }
    if (/^Digit([0-9])$/.test(code)) {
      return { key: code.slice(5), code };
    }
    if (/^F([1-9]|1[0-2])$/.test(code)) {
      return { key: code, code };
    }
    const rawKey = e.key || "";
    if (rawKey.length === 1) {
      const key = rawKey.toUpperCase();
      return { key, code: deriveCode(key) || code };
    }
    return null;
  }
  function shortcutFromEvent(e) {
    const parsed = keyFromEvent(e);
    if (!parsed) return null;
    return normalizeShortcut({
      key: parsed.key,
      code: parsed.code,
      ctrl: !!e.ctrlKey,
      alt: !!e.altKey,
      shift: !!e.shiftKey,
      meta: !!e.metaKey
    });
  }
  function getShortcutCode(shortcut) {
    if (!shortcut || !shortcut.key) return "";
    return shortcut.code || deriveCode(shortcut.key);
  }
  function matchShortcut(e, shortcut) {
    if (!shortcut || !shortcut.key) return false;
    if (!!e.ctrlKey !== !!shortcut.ctrl) return false;
    if (!!e.altKey !== !!shortcut.alt) return false;
    if (!!e.shiftKey !== !!shortcut.shift) return false;
    if (!!e.metaKey !== !!shortcut.meta) return false;
    const targetKey = String(shortcut.key).toUpperCase();
    const code = getShortcutCode(shortcut);
    if (code && e.code) return e.code === code;
    return String(e.key || "").toUpperCase() === targetKey;
  }
  function formatShortcutLabel(shortcut, platform = detectPlatform()) {
    if (!shortcut || !shortcut.key) return "\uFF08\u672A\u8BBE\u7F6E\uFF09";
    const parts = [];
    if (shortcut.ctrl) parts.push("Ctrl");
    if (shortcut.alt) parts.push("Alt");
    if (shortcut.shift) parts.push("Shift");
    if (shortcut.meta) {
      parts.push(platform === "mac" ? "Cmd" : platform === "windows" ? "Win" : "Meta");
    }
    parts.push(String(shortcut.key).toUpperCase());
    return parts.join("+");
  }
  function validateShortcut(shortcut, platform = detectPlatform()) {
    if (!shortcut || !shortcut.key) {
      return { ok: true, level: "info", message: "\u672A\u8BBE\u7F6E\uFF08\u5DF2\u7981\u7528\uFF09" };
    }
    const key = String(shortcut.key).toUpperCase();
    const hasNonShiftModifier = !!(shortcut.ctrl || shortcut.alt || shortcut.meta);
    if (!hasNonShiftModifier && !/^F([1-9]|1[0-2])$/.test(key)) {
      return {
        ok: false,
        level: "error",
        message: "\u81F3\u5C11\u9700\u8981 Ctrl / Alt / Meta \u4E4B\u4E00\uFF0C\u907F\u514D\u8F93\u5165\u65F6\u8BEF\u89E6"
      };
    }
    const warnings = [];
    if (shortcut.meta && platform !== "mac") {
      warnings.push("Win/Meta \u7EC4\u5408\u5BB9\u6613\u88AB\u7CFB\u7EDF\u6216\u6D4F\u89C8\u5668\u62E6\u622A\uFF0C\u5EFA\u8BAE\u6362\u6389");
    }
    const hasPrimary = !!(shortcut.ctrl || shortcut.meta);
    if (hasPrimary && shortcut.shift && key === "P") {
      warnings.push("\u5728 Firefox \u4E2D\u8BE5\u7EC4\u5408\u662F\u300C\u65B0\u5EFA\u9690\u79C1\u7A97\u53E3\u300D");
    }
    if (hasPrimary && shortcut.shift && ["N", "T", "W", "J", "O"].includes(key)) {
      warnings.push("\u53EF\u80FD\u4E0E\u5E38\u89C1\u6D4F\u89C8\u5668\u5FEB\u6377\u952E\u51B2\u7A81");
    }
    if (shortcut.ctrl && shortcut.alt && !shortcut.shift) {
      warnings.push("Windows \u4E0A Ctrl+Alt \u53EF\u80FD\u88AB\u8F93\u5165\u6CD5\u7528\u4F5C AltGr");
    }
    if (warnings.length > 0) {
      return { ok: true, level: "warn", message: warnings.join("\uFF1B") };
    }
    return { ok: true, level: "info", message: "" };
  }

  // src/config.js
  var LEGACY_DEFAULT_SHORTCUTS = {
    SHORTCUT: {
      key: "O",
      ctrl: false,
      alt: false,
      shift: true,
      meta: true
    },
    SHORTCUT_PROFILE_SWITCH: {
      key: "P",
      ctrl: false,
      alt: false,
      shift: true,
      meta: true
    }
  };
  var DEFAULT_CONFIG = {
    AUTO_FILL_ON_LOAD: false,
    SHORTCUT: {
      key: "O",
      code: "KeyO",
      ctrl: false,
      alt: true,
      shift: true,
      meta: false
    },
    SHORTCUT_PROFILE_SWITCH: {
      key: "P",
      code: "KeyP",
      ctrl: false,
      alt: true,
      shift: true,
      meta: false
    },
    SHORTCUT_OPEN_CONFIG: {
      key: "K",
      code: "KeyK",
      ctrl: false,
      alt: true,
      shift: true,
      meta: false
    },
    PAGE_CONFIGS: [
      {
        name: "\u7528\u6237\u4FE1\u606F\u9875\uFF08\u793A\u4F8B\uFF09",
        urlPattern: /\/user\/(profile|edit)/,
        profiles: {
          default: {
            fields: [
              { selector: "#userid", value: "123456", type: "input" },
              { selector: "input[name='username']", value: "\u5F20\u4E09", type: "input" },
              { selector: ".department-select .el-input__inner", value: "tech", type: "select" }
            ]
          }
        }
      },
      {
        name: "\u8BA2\u5355\u7533\u8BF7\u9875\uFF08\u793A\u4F8B\uFF09",
        urlPattern: "/order/apply",
        profiles: {
          default: {
            fields: [
              { selector: "#orderId", value: "ORD-2025001", type: "input" },
              { selector: "input[name='quantity']", value: "10", type: "input" },
              { selector: "#agreeTerms", value: true, type: "checkbox" }
            ]
          }
        }
      }
    ]
  };
  function resolveConfig() {
    var _a3;
    if (typeof window === "undefined") return DEFAULT_CONFIG;
    const winOverride = window.__AUTOFILL_CONFIG__;
    let stored = null;
    try {
      const raw = (_a3 = window.localStorage) == null ? void 0 : _a3.getItem("form_autofill_config_v3");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") stored = parsed;
      }
    } catch (e) {
    }
    const normalizedStored = stored ? {
      SHORTCUT: normalizeShortcut(
        stored.SHORTCUT,
        DEFAULT_CONFIG.SHORTCUT,
        LEGACY_DEFAULT_SHORTCUTS.SHORTCUT
      ),
      SHORTCUT_PROFILE_SWITCH: normalizeShortcut(
        stored.SHORTCUT_PROFILE_SWITCH,
        DEFAULT_CONFIG.SHORTCUT_PROFILE_SWITCH,
        LEGACY_DEFAULT_SHORTCUTS.SHORTCUT_PROFILE_SWITCH
      ),
      SHORTCUT_OPEN_CONFIG: normalizeShortcut(
        stored.SHORTCUT_OPEN_CONFIG,
        DEFAULT_CONFIG.SHORTCUT_OPEN_CONFIG
      )
    } : {};
    const merged = { ...DEFAULT_CONFIG, ...stored || {}, ...normalizedStored, ...winOverride || {} };
    return {
      AUTO_FILL_ON_LOAD: typeof merged.AUTO_FILL_ON_LOAD === "boolean" ? merged.AUTO_FILL_ON_LOAD : DEFAULT_CONFIG.AUTO_FILL_ON_LOAD,
      SHORTCUT: normalizeShortcut(merged.SHORTCUT, DEFAULT_CONFIG.SHORTCUT),
      SHORTCUT_PROFILE_SWITCH: normalizeShortcut(
        merged.SHORTCUT_PROFILE_SWITCH,
        DEFAULT_CONFIG.SHORTCUT_PROFILE_SWITCH
      ),
      SHORTCUT_OPEN_CONFIG: normalizeShortcut(
        merged.SHORTCUT_OPEN_CONFIG,
        DEFAULT_CONFIG.SHORTCUT_OPEN_CONFIG
      ),
      PAGE_CONFIGS: Array.isArray(merged.PAGE_CONFIGS) ? merged.PAGE_CONFIGS : DEFAULT_CONFIG.PAGE_CONFIGS
    };
  }

  // src/selector-generator.js
  var TEST_ATTRS = ["data-testid", "data-test", "data-test-id", "data-cy", "data-qa"];
  var SEMANTIC_ATTRS = ["formcontrolname", "aria-label"];
  var STATE_CLASS_RE = /(^|[-_])(active|hover|focused|focus|open|opened|closed|selected|checked|disabled|loading|visible|hidden|show|hide|enter|leave|dark|light|current|pressed)($|[-_])/i;
  var HASH_CLASS_RE = /(^|[-_])(?=[a-z0-9_-]*\d)(?=[a-z0-9_-]*[a-z])[a-z0-9]{7,}($|[-_])/i;
  var UTILITY_CLASS_RE = /^(text|bg|border|p[trblxy]?|m[trblxy]?|w|h|min-|max-|flex|grid|gap|space|items|justify|font|leading|tracking|rounded|shadow|opacity|z|top|left|right|bottom|inset|ring|divide|overflow|cursor|transition|transform|translate|scale|rotate)-/;
  function cssEscape(value) {
    if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
      return CSS.escape(String(value));
    }
    return String(value).replace(/([^a-zA-Z0-9_-])/g, "\\$1");
  }
  function quoteAttr(value) {
    return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  }
  function normalizeLabelText(text) {
    return String(text || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").replace(/^[\s*]+/, "").replace(/[:：]\s*$/, "").trim();
  }
  function isStableId(id) {
    if (!id || typeof id !== "string") return false;
    const value = id.trim();
    if (!value || value.length > 64) return false;
    if (/[:«»]/.test(value) || /^_r_/.test(value)) return false;
    if (/^el-id-/i.test(value)) return false;
    if (/^(mui|radix|headlessui|react-select|downshift|rc[-_]|ember\d+|yui_|ext-gen|gwt-uid|j_id)/i.test(value)) {
      return false;
    }
    if (/^\d/.test(value)) return false;
    if (/\d{3,}/.test(value)) return false;
    if (/[0-9a-f]{8,}/i.test(value)) return false;
    const uuidLike = /[0-9a-f]{8}-[0-9a-f]{4}-/i;
    if (uuidLike.test(value)) return false;
    return /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(value);
  }
  function isStableClass(cls) {
    if (!cls || cls.length < 2 || cls.length > 48) return false;
    if (STATE_CLASS_RE.test(cls)) return false;
    if (HASH_CLASS_RE.test(cls)) return false;
    if (UTILITY_CLASS_RE.test(cls)) return false;
    if (/^css-|^sc-|^jsx-|^emotion-|^styled-|^_[a-z0-9]/i.test(cls)) return false;
    if (/\d{3,}/.test(cls)) return false;
    if (/[0-9a-f]{8,}/i.test(cls)) return false;
    return /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(cls);
  }
  function getStableClasses(el) {
    if (!el || !el.classList) return [];
    return Array.from(el.classList).filter(isStableClass);
  }
  function uniqueCount(doc, selector) {
    try {
      return doc.querySelectorAll(selector).length;
    } catch (e) {
      return -1;
    }
  }
  function buildPath(el, stopEl) {
    const parts = [];
    let cur = el;
    while (cur && cur !== stopEl && cur.nodeType === 1) {
      let seg = cur.tagName.toLowerCase();
      const parent = cur.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter(
          (c) => c.tagName === cur.tagName
        );
        if (siblings.length > 1) {
          seg += `:nth-of-type(${siblings.indexOf(cur) + 1})`;
        }
      }
      parts.unshift(seg);
      cur = parent;
    }
    if (stopEl && cur !== stopEl) return "";
    return parts.join(" > ");
  }
  function collectAnchors(el, doc) {
    const anchors = [];
    let p = el.parentElement;
    let depth = 0;
    while (p && p !== doc.documentElement && depth < 8) {
      if (p !== doc.body) {
        if (p.id && isStableId(p.id)) {
          anchors.push({ el: p, selector: `#${cssEscape(p.id)}`, score: 700 });
        }
        for (const attr of TEST_ATTRS) {
          const val = p.getAttribute(attr);
          if (val) {
            anchors.push({
              el: p,
              selector: `[${attr}="${quoteAttr(val)}"]`,
              score: 690
            });
          }
        }
        for (const attr of SEMANTIC_ATTRS) {
          const val = p.getAttribute(attr);
          if (val) {
            anchors.push({
              el: p,
              selector: `${p.tagName.toLowerCase()}[${attr}="${quoteAttr(val)}"]`,
              score: 670
            });
          }
        }
        const tag = p.tagName.toLowerCase();
        for (const cls of getStableClasses(p).slice(0, 2)) {
          anchors.push({
            el: p,
            selector: `${tag}.${cssEscape(cls)}`,
            score: 620 - depth * 4
          });
        }
      }
      p = p.parentElement;
      depth += 1;
    }
    return anchors;
  }
  function generateSelectorCandidates(el, options = {}) {
    var _a3;
    if (!el || el.nodeType !== 1) return [];
    const doc = el.ownerDocument || document;
    const limit = options.limit || 5;
    const results = [];
    const seen = /* @__PURE__ */ new Set();
    const add = (selector, score, label) => {
      const value = String(selector || "").trim();
      if (!value || seen.has(value)) return;
      const count = uniqueCount(doc, value);
      if (count !== 1) return;
      seen.add(value);
      results.push({ selector: value, score, label, matchCount: count });
    };
    const tag = el.tagName.toLowerCase();
    TEST_ATTRS.forEach((attr, idx) => {
      const val = el.getAttribute(attr);
      if (val) add(`[${attr}="${quoteAttr(val)}"]`, 1e3 - idx * 2, "\u6D4B\u8BD5\u5C5E\u6027");
    });
    const name = el.getAttribute("name");
    if (name) {
      const nameSelector = `${tag}[name="${quoteAttr(name)}"]`;
      const nameUnique = uniqueCount(doc, nameSelector) === 1;
      add(nameSelector, 950, "name \u5C5E\u6027");
      const type = (el.getAttribute("type") || "").toLowerCase();
      if (!nameUnique && el.value && (type === "radio" || type === "checkbox")) {
        add(
          `${tag}[name="${quoteAttr(name)}"][value="${quoteAttr(el.value)}"]`,
          940,
          "name + value"
        );
      }
    }
    if (el.id && isStableId(el.id)) {
      add(`#${cssEscape(el.id)}`, 900, "\u7A33\u5B9A ID");
    }
    SEMANTIC_ATTRS.forEach((attr, idx) => {
      const val = el.getAttribute(attr);
      if (val) {
        add(
          `${tag}[${attr}="${quoteAttr(val)}"]`,
          860 - idx * 10,
          attr
        );
      }
    });
    const placeholder = el.getAttribute("placeholder");
    if (placeholder && placeholder.length <= 30) {
      add(`${tag}[placeholder="${quoteAttr(placeholder)}"]`, 420, "placeholder");
    }
    getStableClasses(el).slice(0, 3).forEach((cls, idx) => {
      add(`${tag}.${cssEscape(cls)}`, 800 - idx * 5, "\u7A33\u5B9A class");
      add(`.${cssEscape(cls)}`, 790 - idx * 5, "\u7A33\u5B9A class");
    });
    const seenAnchors = /* @__PURE__ */ new Set();
    for (const anchor of collectAnchors(el, doc)) {
      const anchorKey = `${anchor.selector}|${(_a3 = anchor.el) == null ? void 0 : _a3.tagName}`;
      if (seenAnchors.has(anchorKey)) continue;
      seenAnchors.add(anchorKey);
      const relative = buildPath(el, anchor.el);
      if (!relative) continue;
      const depthPenalty = (relative.match(/ > /g) || []).length * 8;
      add(
        `${anchor.selector} > ${relative}`,
        Math.max(350, anchor.score - depthPenalty),
        "\u951A\u70B9\u8DEF\u5F84"
      );
    }
    if (doc.body && (el === doc.body || doc.body.contains(el))) {
      if (el === doc.body) {
        add("body", 100, "\u7ED3\u6784\u8DEF\u5F84");
      } else {
        const path = buildPath(el, doc.body);
        if (path) add(`body > ${path}`, 200, "\u7ED3\u6784\u8DEF\u5F84");
      }
    } else {
      const path = buildPath(el, doc.documentElement);
      if (path) add(`html > ${path}`, 100, "\u7ED3\u6784\u8DEF\u5F84");
    }
    return results.sort((a, b) => b.score - a.score).slice(0, limit);
  }
  function getLabelTextForElement(el) {
    var _a3, _b, _c;
    if (!el || el.nodeType !== 1) return "";
    const doc = el.ownerDocument || document;
    const formItem = (_a3 = el.closest) == null ? void 0 : _a3.call(el, ".el-form-item");
    if (formItem) {
      const label = formItem.querySelector(".el-form-item__label, label");
      if (label) {
        const text = normalizeLabelText(label.textContent);
        if (text) return text;
      }
    }
    if (el.labels && el.labels.length > 0) {
      const text = normalizeLabelText(el.labels[0].textContent);
      if (text) return text;
    }
    if (el.id) {
      try {
        const label = doc.querySelector(
          `label[for="${quoteAttr(el.id)}"]`
        );
        if (label) {
          const text = normalizeLabelText(label.textContent);
          if (text) return text;
        }
      } catch (e) {
      }
    }
    const parentLabel = (_b = el.closest) == null ? void 0 : _b.call(el, "label");
    if (parentLabel) {
      const text = normalizeLabelText(parentLabel.textContent);
      if (text) return text;
    }
    const ariaLabel = (_c = el.getAttribute) == null ? void 0 : _c.call(el, "aria-label");
    if (ariaLabel) return normalizeLabelText(ariaLabel);
    return "";
  }
  function recommendFieldType(el) {
    if (!el || el.nodeType !== 1) return null;
    if (el.closest(".el-select, .el-select-v2, .el-tree-select")) return "select";
    if (el.closest(".el-cascader")) return "cascader";
    if (el.closest(".el-input-number")) return "input-number";
    if (el.closest(".el-date-editor")) {
      const cls = String(el.closest(".el-date-editor").className || "");
      if (/--time\b|time-picker|time-range/i.test(cls)) return "time";
      if (/datetime|datetimerange/i.test(cls)) return "datetime";
      return "date";
    }
    if (el.closest(".el-switch")) return "switch";
    if (el.closest(".el-slider")) return "slider";
    if (el.closest(".el-checkbox-group, .el-checkbox")) return "checkbox";
    if (el.closest(".el-radio-group, .el-radio")) return "radio";
    const tag = el.tagName;
    if (tag === "SELECT") return "select";
    if (tag === "TEXTAREA") return "input";
    if (tag === "INPUT") {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      if (type === "checkbox") return "checkbox";
      if (type === "radio") return "radio";
      if (type === "range") return "range";
      if (type === "number") return "input-number";
      if (type === "date") return "date";
      if (type === "datetime-local") return "datetime";
      if (type === "time") return "time";
      return "input";
    }
    return null;
  }

  // src/field-resolver.js
  function findControlInContainer(container, type) {
    var _a3;
    if (!container) return null;
    const typeSelectors = {
      select: [".el-select", ".el-select-v2", ".el-tree-select", "select"],
      cascader: [".el-cascader"],
      "input-number": [".el-input-number", 'input[type="number"]'],
      date: [".el-date-editor", 'input[type="date"]'],
      datetime: [".el-date-editor", 'input[type="datetime-local"]'],
      time: [".el-date-editor", 'input[type="time"]'],
      switch: [".el-switch", 'input[type="checkbox"]'],
      slider: [".el-slider", 'input[type="range"]'],
      checkbox: [".el-checkbox-group", ".el-checkbox", 'input[type="checkbox"]'],
      radio: [".el-radio-group", ".el-radio", 'input[type="radio"]']
    };
    const selectors = typeSelectors[type] || [];
    for (const selector of selectors) {
      const found = ((_a3 = container.matches) == null ? void 0 : _a3.call(container, selector)) ? container : container.querySelector(selector);
      if (found) return found;
    }
    const generic = container.querySelector(
      ".el-select, .el-select-v2, .el-tree-select, .el-cascader, .el-input-number, .el-date-editor, .el-switch, .el-slider, .el-checkbox-group, .el-checkbox, .el-radio-group, .el-radio"
    ) || container.querySelector(
      'input:not([type="hidden"]), textarea, select'
    );
    return generic || null;
  }
  function resolveLabelControl(label, type, root) {
    var _a3, _b, _c, _d, _e;
    const doc = label.ownerDocument || root;
    const forId = label.getAttribute && label.getAttribute("for");
    if (forId) {
      let target = (_a3 = doc.getElementById) == null ? void 0 : _a3.call(doc, forId);
      if (!target) {
        try {
          const escaped = forId.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
          target = (_b = doc.querySelector) == null ? void 0 : _b.call(doc, `[id="${escaped}"]`);
        } catch (e) {
        }
      }
      if (target) {
        if (type === "checkbox") {
          return ((_c = target.closest) == null ? void 0 : _c.call(target, ".el-checkbox-group")) || target;
        }
        if (type === "radio") {
          return ((_d = target.closest) == null ? void 0 : _d.call(target, ".el-radio-group")) || target;
        }
        return target;
      }
    }
    const formItem = (_e = label.closest) == null ? void 0 : _e.call(label, ".el-form-item");
    if (formItem) {
      const found = findControlInContainer(formItem, type);
      if (found) return found;
    }
    const inside = findControlInContainer(label, type);
    if (inside) return inside;
    let sibling = label.nextElementSibling;
    let steps = 0;
    while (sibling && steps < 4) {
      const found = findControlInContainer(sibling, type);
      if (found) return found;
      sibling = sibling.nextElementSibling;
      steps += 1;
    }
    return null;
  }
  function findElementByLabel(labelText, item = {}, root = document) {
    const target = normalizeLabelText(labelText);
    if (!target || !root) return null;
    const labels = Array.from(
      root.querySelectorAll("label, .el-form-item__label")
    );
    const matches = labels.filter(
      (label) => normalizeLabelText(label.textContent) === target
    );
    for (const label of matches) {
      const control = resolveLabelControl(label, item.type || "input", root);
      if (control) return control;
    }
    return null;
  }
  function resolveFieldElement(item, root = document) {
    if (!item) return null;
    const direct = querySelectorSafe(root, item.selector);
    if (direct) return direct;
    if (item.labelText) {
      return findElementByLabel(item.labelText, item, root);
    }
    return null;
  }

  // src/config-storage.js
  var STORAGE_KEY = "form_autofill_config_v3";
  var PROFILE_STORAGE_KEY = "form_autofill_active_profiles";
  function hasLocalStorage() {
    try {
      return typeof localStorage !== "undefined";
    } catch (e) {
      return false;
    }
  }
  function readProfileMap() {
    if (!hasLocalStorage()) return {};
    try {
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (e) {
      return {};
    }
  }
  function writeProfileMap(map) {
    if (!hasLocalStorage()) return;
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(map));
    } catch (e) {
    }
  }
  function loadStoredConfig() {
    if (!hasLocalStorage()) return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch (e) {
      console.warn("[\u81EA\u52A8\u586B\u5145] \u8BFB\u53D6\u914D\u7F6E\u5931\u8D25\uFF1A", e);
      return null;
    }
  }
  function saveStoredConfig(config) {
    if (!hasLocalStorage()) return false;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
      return true;
    } catch (e) {
      console.warn("[\u81EA\u52A8\u586B\u5145] \u4FDD\u5B58\u914D\u7F6E\u5931\u8D25\uFF1A", e);
      return false;
    }
  }
  function clearStoredConfig() {
    if (!hasLocalStorage()) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
    }
  }
  function normalizeConfig(raw) {
    const base = DEFAULT_CONFIG;
    if (!raw || typeof raw !== "object") return structuredClone(base);
    return {
      AUTO_FILL_ON_LOAD: typeof raw.AUTO_FILL_ON_LOAD === "boolean" ? raw.AUTO_FILL_ON_LOAD : base.AUTO_FILL_ON_LOAD,
      SHORTCUT: normalizeShortcut(
        raw.SHORTCUT,
        base.SHORTCUT,
        LEGACY_DEFAULT_SHORTCUTS.SHORTCUT
      ),
      SHORTCUT_PROFILE_SWITCH: normalizeShortcut(
        raw.SHORTCUT_PROFILE_SWITCH,
        base.SHORTCUT_PROFILE_SWITCH,
        LEGACY_DEFAULT_SHORTCUTS.SHORTCUT_PROFILE_SWITCH
      ),
      SHORTCUT_OPEN_CONFIG: normalizeShortcut(
        raw.SHORTCUT_OPEN_CONFIG,
        base.SHORTCUT_OPEN_CONFIG
      ),
      PAGE_CONFIGS: Array.isArray(raw.PAGE_CONFIGS) ? raw.PAGE_CONFIGS.map((p) => normalizePage(p)) : []
    };
  }
  function normalizeField(f) {
    var _a3;
    let t = typeof (f == null ? void 0 : f.type) === "string" ? f.type : "input";
    if (t === "checkbox-group") t = "checkbox";
    if (t === "radio-group") t = "radio";
    const result = {
      selector: typeof (f == null ? void 0 : f.selector) === "string" ? f.selector : "",
      value: (_a3 = f == null ? void 0 : f.value) != null ? _a3 : "",
      type: t
    };
    if (typeof (f == null ? void 0 : f.parallelGroup) === "string") {
      const trimmed = f.parallelGroup.trim();
      if (trimmed) result.parallelGroup = trimmed;
    }
    if (typeof (f == null ? void 0 : f.labelText) === "string") {
      const trimmed = f.labelText.trim();
      if (trimmed) result.labelText = trimmed;
    }
    return result;
  }
  function normalizeProfile(prof) {
    if (!prof || typeof prof !== "object") return { fields: [] };
    return {
      fields: Array.isArray(prof.fields) ? prof.fields.map(normalizeField) : []
    };
  }
  function normalizePage(p) {
    var _a3;
    const name = typeof (p == null ? void 0 : p.name) === "string" ? p.name : "\u672A\u547D\u540D";
    const urlPattern = (_a3 = p == null ? void 0 : p.urlPattern) != null ? _a3 : "";
    let profiles;
    if ((p == null ? void 0 : p.profiles) && typeof p.profiles === "object" && Object.keys(p.profiles).length > 0) {
      profiles = {};
      for (const [k, v] of Object.entries(p.profiles)) {
        profiles[k] = normalizeProfile(v);
      }
    } else {
      profiles = {
        default: {
          fields: Array.isArray(p == null ? void 0 : p.fields) ? p.fields.map(normalizeField) : []
        }
      };
    }
    if (Object.keys(profiles).length === 0) {
      profiles = { default: { fields: [] } };
    }
    return { name, urlPattern, profiles };
  }
  function getActiveProfile(pageConfig) {
    if (!pageConfig || !pageConfig.profiles) return null;
    const keys = Object.keys(pageConfig.profiles);
    if (keys.length === 0) return null;
    const map = readProfileMap();
    const stored = map[pageConfig.name];
    if (stored && pageConfig.profiles[stored]) return stored;
    if (pageConfig.profiles.default) return "default";
    return keys[0];
  }
  function setActiveProfile(pageConfig, profileName) {
    if (!pageConfig || !pageConfig.profiles) return false;
    if (!pageConfig.profiles[profileName]) return false;
    const map = readProfileMap();
    map[pageConfig.name] = profileName;
    writeProfileMap(map);
    return true;
  }
  function listProfiles(pageConfig) {
    if (!pageConfig || !pageConfig.profiles) return [];
    return Object.keys(pageConfig.profiles);
  }
  function exportConfigJson(config) {
    return JSON.stringify(config, null, 2);
  }
  function importConfigJson(json) {
    const parsed = JSON.parse(json);
    return normalizeConfig(parsed);
  }

  // src/core.js
  var filledSet = /* @__PURE__ */ new WeakSet();
  function isFilled(el) {
    return filledSet.has(el);
  }
  function markFilled(el) {
    filledSet.add(el);
  }
  function clearFilled(el) {
    filledSet.delete(el);
  }
  function ensureProfiles(page) {
    if (!page) return null;
    if (!page.profiles || Object.keys(page.profiles).length === 0) {
      const legacy = Array.isArray(page.fields) ? page.fields : [];
      page.profiles = { default: { fields: legacy } };
    }
    return page;
  }
  function getActiveFields(page) {
    var _a3;
    if (!page) return [];
    ensureProfiles(page);
    const name = getActiveProfile(page);
    if (!name) return [];
    return ((_a3 = page.profiles[name]) == null ? void 0 : _a3.fields) || [];
  }
  async function tryFill(item) {
    const el = resolveFieldElement(item);
    if (!el) return false;
    if (isFilled(el)) return false;
    for (const filler of fillers) {
      if (!filler.match(el, item)) continue;
      const ok = await filler.fill(el, item.value, item);
      if (ok === true) {
        markFilled(el);
        console.log(`[\u81EA\u52A8\u586B\u5145] ${item.selector} \u586B\u5145\u5B8C\u6210 (${filler.name})`);
        return true;
      }
    }
    console.warn(`[\u81EA\u52A8\u586B\u5145] ${item.selector} \u6CA1\u6709\u53EF\u7528\u7684\u586B\u5145\u5668`);
    return false;
  }
  function buildSchedule(fields) {
    const schedule2 = [];
    let i = 0;
    while (i < fields.length) {
      const cur = fields[i];
      const group = cur && typeof cur.parallelGroup === "string" ? cur.parallelGroup.trim() : "";
      if (!group) {
        schedule2.push({ kind: "single", item: cur });
        i += 1;
        continue;
      }
      const members = [];
      while (i < fields.length && fields[i] && typeof fields[i].parallelGroup === "string" && fields[i].parallelGroup.trim() === group) {
        members.push(fields[i]);
        i += 1;
      }
      schedule2.push({ kind: "group", group, items: members });
    }
    return schedule2;
  }
  async function runSchedule(schedule) {
    for (const step of schedule) {
      if (step.kind === "single") {
        await tryFill(step.item);
      } else {
        await Promise.all(step.items.map((it) => tryFill(it)));
      }
    }
  }
  var fillRunning = false;
  var fillQueued = null;
  function enqueueFill(task, opts = {}) {
    const req = { task, manual: !!opts.manual };
    if (fillRunning) {
      if (!fillQueued || req.manual || !fillQueued.manual) fillQueued = req;
      return;
    }
    return drainFill(req);
  }
  async function drainFill(req) {
    fillRunning = true;
    let current = req;
    while (current) {
      try {
        await current.task();
      } catch (e) {
        console.error("[\u81EA\u52A8\u586B\u5145] \u586B\u5145\u6267\u884C\u5F02\u5E38\uFF1A", e);
      }
      current = fillQueued;
      fillQueued = null;
    }
    fillRunning = false;
  }
  async function fillOnce(profileOverride, clearMarks) {
    var _a3;
    const cfg = resolveConfig();
    const config = findMatchingConfig(cfg.PAGE_CONFIGS, window.location.href);
    if (!config) return;
    ensureProfiles(config);
    const profileName = profileOverride && config.profiles[profileOverride] ? profileOverride : getActiveProfile(config);
    const fields = ((_a3 = config.profiles[profileName]) == null ? void 0 : _a3.fields) || [];
    if (fields.length === 0) return;
    if (clearMarks) {
      fields.forEach((item) => {
        const el = resolveFieldElement(item);
        if (el) clearFilled(el);
      });
    }
    await runSchedule(buildSchedule(fields));
  }
  function executeFill(profileOverride) {
    return enqueueFill(() => fillOnce(profileOverride, true), { manual: true });
  }
  function autoFillIfEnabled() {
    const cfg = resolveConfig();
    if (!cfg.AUTO_FILL_ON_LOAD) return;
    const getFields = () => {
      const config = findMatchingConfig(resolveConfig().PAGE_CONFIGS, window.location.href);
      if (!config) return null;
      ensureProfiles(config);
      return getActiveFields(config);
    };
    const isAllFilled = (fields) => fields.length > 0 && fields.every((item) => {
      const el = resolveFieldElement(item);
      return !!el && isFilled(el);
    });
    let done = false;
    const finish = (observer2) => {
      if (done) return;
      done = true;
      observer2.disconnect();
      console.log("[\u81EA\u52A8\u586B\u5145] \u6240\u6709\u8868\u5355\u9879\u5DF2\u586B\u5145\u5B8C\u6BD5");
    };
    const observer = new MutationObserver(() => {
      if (done) return;
      const fields = getFields();
      if (!fields || fields.length === 0) return;
      if (isAllFilled(fields)) {
        finish(observer);
        return;
      }
      enqueueFill(async () => {
        await fillOnce(void 0, false);
        const latest = getFields();
        if (latest && isAllFilled(latest)) finish(observer);
      });
    });
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    } else {
      document.addEventListener(
        "DOMContentLoaded",
        () => observer.observe(document.body, { childList: true, subtree: true }),
        { once: true }
      );
    }
  }
  var shortcutHandlers = /* @__PURE__ */ new Map();
  var shortcutLoggedKeys = /* @__PURE__ */ new Map();
  function isEditableTarget(target) {
    const tag = target && target.tagName || "";
    return tag === "INPUT" || tag === "TEXTAREA" || !!(target == null ? void 0 : target.isContentEditable);
  }
  function isInsideConfigUI(e) {
    var _a3;
    const target = e.target;
    if ((_a3 = target == null ? void 0 : target.closest) == null ? void 0 : _a3.call(target, "[data-autofill-config-ui]")) return true;
    const path = typeof e.composedPath === "function" ? e.composedPath() : [];
    return path.some(
      (node) => {
        var _a4;
        return (_a4 = node == null ? void 0 : node.hasAttribute) == null ? void 0 : _a4.call(node, "data-autofill-config-ui");
      }
    );
  }
  function setupShortcutListener(configKey, handler, { allowInInput = false, label = "" } = {}) {
    const existing = shortcutHandlers.get(configKey);
    if (existing) {
      window.removeEventListener("keydown", existing, true);
      shortcutHandlers.delete(configKey);
    }
    const shortcut = normalizeShortcut(resolveConfig()[configKey]);
    if (!shortcut.key) return;
    const listener = (e) => {
      if (e.repeat) return;
      if (!matchShortcut(e, shortcut)) return;
      if (isInsideConfigUI(e)) return;
      if (!allowInInput && isEditableTarget(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === "function") {
        e.stopImmediatePropagation();
      }
      handler(e);
    };
    window.addEventListener("keydown", listener, true);
    shortcutHandlers.set(configKey, listener);
    const comboKey = formatShortcutLabel(shortcut);
    if (comboKey !== shortcutLoggedKeys.get(configKey)) {
      console.log(`[\u81EA\u52A8\u586B\u5145] ${label}\u5FEB\u6377\u952E\u5DF2\u542F\u7528\uFF1A${comboKey}`);
      shortcutLoggedKeys.set(configKey, comboKey);
    }
  }
  function setupShortcut() {
    setupShortcutListener(
      "SHORTCUT",
      () => {
        console.log("[\u81EA\u52A8\u586B\u5145] \u5FEB\u6377\u952E\u89E6\u53D1\u586B\u5145");
        executeFill();
      },
      { label: "" }
    );
  }
  function setupProfileSwitchShortcut() {
    setupShortcutListener(
      "SHORTCUT_PROFILE_SWITCH",
      () => cycleProfile(),
      { allowInInput: true, label: "profile \u5207\u6362" }
    );
  }
  function setupConfigShortcut() {
    setupShortcutListener(
      "SHORTCUT_OPEN_CONFIG",
      () => {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("autofill:open-config"));
        }
      },
      { label: "\u6253\u5F00\u914D\u7F6E\u9875" }
    );
  }
  function cycleProfile() {
    var _a3;
    const config = findMatchingConfig(
      resolveConfig().PAGE_CONFIGS,
      window.location.href
    );
    if (!config) {
      console.log("[\u81EA\u52A8\u586B\u5145] \u5F53\u524D\u9875\u9762\u6CA1\u6709\u5339\u914D\u7684\u914D\u7F6E\uFF0C\u65E0\u6CD5\u5207\u6362 profile");
      return null;
    }
    ensureProfiles(config);
    const profiles = listProfiles(config);
    if (profiles.length <= 1) {
      console.log(`[\u81EA\u52A8\u586B\u5145] ${config.name} \u53EA\u6709 1 \u4E2A profile\uFF0C\u65E0\u9700\u5207\u6362`);
      return null;
    }
    const current = getActiveProfile(config);
    const idx = Math.max(0, profiles.indexOf(current));
    const next = profiles[(idx + 1) % profiles.length];
    setActiveProfile(config, next);
    const nextFields = ((_a3 = config.profiles[next]) == null ? void 0 : _a3.fields) || [];
    nextFields.forEach((item) => {
      const el = resolveFieldElement(item);
      if (el) clearFilled(el);
    });
    console.log(`[\u81EA\u52A8\u586B\u5145] \u5207\u6362 profile: ${config.name} \u2192 ${next}`);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("autofill:profile-changed", {
          detail: { configName: config.name, profile: next }
        })
      );
    }
    return { configName: config.name, profile: next };
  }

  // src/config-types.js
  var FIELD_TYPES = [
    { value: "input", label: "input (\u6587\u672C\u8F93\u5165\u6846)", defaultValue: "" },
    { value: "select", label: "select (\u4E0B\u62C9\u9009\u62E9)", defaultValue: "" },
    { value: "checkbox", label: "checkbox (\u590D\u9009\u6846)", defaultValue: false },
    { value: "radio", label: "radio (\u5355\u9009)", defaultValue: "" },
    { value: "range", label: "range (\u6ED1\u5757)", defaultValue: 0 },
    { value: "slider", label: "slider (\u6ED1\u5757)", defaultValue: 0 },
    { value: "switch", label: "switch (\u5F00\u5173)", defaultValue: false },
    { value: "input-number", label: "input-number (\u6570\u5B57\u8F93\u5165)", defaultValue: 0 },
    { value: "date", label: "date (\u65E5\u671F\u9009\u62E9\u5668)", defaultValue: "" },
    { value: "datetime", label: "datetime (\u65E5\u671F\u65F6\u95F4)", defaultValue: "" },
    { value: "time", label: "time (\u65F6\u95F4\u9009\u62E9\u5668)", defaultValue: "" },
    { value: "cascader", label: "cascader (\u7EA7\u8054\u9009\u62E9)", defaultValue: [] }
  ];
  var DEFAULT_BY_TYPE = Object.fromEntries(
    FIELD_TYPES.map((t) => [t.value, t.defaultValue])
  );
  function getDefaultValueByType(type) {
    return DEFAULT_BY_TYPE[type] !== void 0 ? structuredClone(DEFAULT_BY_TYPE[type]) : "";
  }
  function getFieldTypeLabel(type) {
    const t = FIELD_TYPES.find((x) => x.value === type);
    return t ? t.label : type;
  }

  // src/element-picker.js
  var PICKER_STYLE = `
*, *::before, *::after { box-sizing: border-box; }
:host { all: initial; }
.tip {
  position: fixed; top: 12px; left: 50%; transform: translateX(-50%);
  max-width: 92vw; padding: 8px 14px; border-radius: 6px;
  background: rgba(32, 36, 46, .92); color: #fff;
  font: 13px/1.4 -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  box-shadow: 0 4px 16px rgba(0,0,0,.25);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  pointer-events: none;
}
.tip code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  color: #9fd4ff;
}
.box {
  position: fixed; display: none; pointer-events: none;
  border: 2px solid #409eff; background: rgba(64, 158, 255, .16);
  border-radius: 2px; box-shadow: 0 0 0 1px rgba(255,255,255,.7) inset;
}
.label {
  position: fixed; display: none; pointer-events: none;
  background: #409eff; color: #fff; padding: 2px 6px; border-radius: 3px;
  font: 11px/1.3 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  white-space: nowrap;
}
`;
  function pickElementFromPage() {
    return new Promise((resolve) => {
      if (typeof document === "undefined" || !document.body) {
        resolve(null);
        return;
      }
      const host = document.createElement("div");
      host.setAttribute("data-autofill-picker", "");
      host.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
      const shadow = host.attachShadow({ mode: "open" });
      shadow.innerHTML = `
      <style>${PICKER_STYLE}</style>
      <div class="tip">\u79FB\u52A8\u5230\u8981\u586B\u5145\u7684\u5143\u7D20\u4E0A\u70B9\u51FB\u9009\u62E9 \xB7 Esc \u53D6\u6D88</div>
      <div class="box"></div>
      <div class="label"></div>
    `;
      document.body.appendChild(host);
      const tip = shadow.querySelector(".tip");
      const box = shadow.querySelector(".box");
      const labelEl = shadow.querySelector(".label");
      let current = null;
      let lastCandidate = "";
      let lastTagText = "";
      const isOurs = (el) => {
        var _a3;
        return !!((_a3 = el == null ? void 0 : el.closest) == null ? void 0 : _a3.call(
          el,
          "[data-autofill-picker], [data-autofill-config-ui], [data-autofill-fab]"
        ));
      };
      function getTarget(e) {
        const target = e.target;
        if (!target || target.nodeType !== 1) return null;
        if (isOurs(target)) return null;
        if (target === document.documentElement || target === document.body) return null;
        return target;
      }
      function updateHighlight() {
        if (!current) return;
        const r = current.getBoundingClientRect();
        box.style.display = "block";
        box.style.left = `${r.left}px`;
        box.style.top = `${r.top}px`;
        box.style.width = `${Math.max(0, r.width)}px`;
        box.style.height = `${Math.max(0, r.height)}px`;
        labelEl.style.display = "block";
        labelEl.style.left = `${Math.max(0, r.left)}px`;
        labelEl.style.top = `${Math.max(0, r.top - 22)}px`;
        labelEl.textContent = lastTagText;
      }
      function onMove(e) {
        var _a3;
        const el = getTarget(e);
        if (!el) {
          current = null;
          box.style.display = "none";
          labelEl.style.display = "none";
          return;
        }
        if (el !== current) {
          current = el;
          const candidates = generateSelectorCandidates(el, { limit: 1 });
          lastCandidate = ((_a3 = candidates[0]) == null ? void 0 : _a3.selector) || "";
          lastTagText = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}`;
          const preview = lastCandidate ? `<code>${escapeHtml(lastCandidate)}</code>` : "\u5C06\u4F7F\u7528 label \u6587\u672C\u5339\u914D";
          tip.innerHTML = `\u70B9\u51FB\u9009\u62E9\uFF1A${escapeHtml(lastTagText)} \xB7 ${preview} \xB7 Esc \u53D6\u6D88`;
        }
        updateHighlight();
      }
      function onClick(e) {
        const el = getTarget(e);
        if (!el) return;
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === "function") {
          e.stopImmediatePropagation();
        }
        cleanup();
        resolve(el);
      }
      function onKey(e) {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === "function") {
          e.stopImmediatePropagation();
        }
        cleanup();
        resolve(null);
      }
      function onScrollOrResize() {
        updateHighlight();
      }
      function cleanup() {
        document.removeEventListener("mousemove", onMove, true);
        document.removeEventListener("click", onClick, true);
        document.removeEventListener("keydown", onKey, true);
        document.removeEventListener("scroll", onScrollOrResize, true);
        window.removeEventListener("resize", onScrollOrResize, true);
        host.remove();
      }
      document.addEventListener("mousemove", onMove, true);
      document.addEventListener("click", onClick, true);
      document.addEventListener("keydown", onKey, true);
      document.addEventListener("scroll", onScrollOrResize, true);
      window.addEventListener("resize", onScrollOrResize, true);
    });
  }
  function escapeHtml(s) {
    return String(s != null ? s : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  // src/config-ui.js
  var STYLES = `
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
.fields-table .act-col { width: 60px; text-align: center; }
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
  var activeHost = null;
  function openConfigUI() {
    if (activeHost) {
      activeHost.remove();
      activeHost = null;
    }
    const initial = loadStoredConfig() ? normalizeConfig(loadStoredConfig()) : structuredClone(DEFAULT_CONFIG);
    const state = {
      config: initial,
      activePageIndex: 0,
      activeTab: "global",
      // UI 当前编辑的 profile 索引（按对象 key 顺序），按 pageIdx 缓存
      activeProfileIndexByPage: {},
      // 正在录制快捷键的配置路径（如 SHORTCUT / SHORTCUT_PROFILE_SWITCH）
      recordingShortcut: null
    };
    function getPageProfileKeys(page) {
      if (!page || !page.profiles) return [];
      return Object.keys(page.profiles);
    }
    function getEditingProfileKey(pageIdx) {
      const page = state.config.PAGE_CONFIGS[pageIdx];
      if (!page) return null;
      const keys = getPageProfileKeys(page);
      if (keys.length === 0) return null;
      let idx = state.activeProfileIndexByPage[pageIdx];
      if (!Number.isInteger(idx) || idx < 0 || idx >= keys.length) {
        idx = 0;
        state.activeProfileIndexByPage[pageIdx] = idx;
      }
      return keys[idx];
    }
    function setEditingProfileIndex(pageIdx, idx) {
      state.activeProfileIndexByPage[pageIdx] = idx;
    }
    const host = document.createElement("div");
    host.setAttribute("data-autofill-config-ui", "");
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = STYLES;
    shadow.appendChild(style);
    const root = document.createElement("div");
    root.className = "backdrop";
    shadow.appendChild(root);
    function render() {
      root.innerHTML = `
      <div class="modal" role="dialog" aria-label="\u81EA\u52A8\u586B\u5145\u914D\u7F6E">
        <div class="header">
          <h2>\u2699 \u81EA\u52A8\u586B\u5145\u914D\u7F6E</h2>
          <button type="button" data-act="close" aria-label="\u5173\u95ED">\xD7</button>
        </div>
        <div class="tabs">
          <button type="button" data-tab="global">\u5168\u5C40\u8BBE\u7F6E</button>
          <button type="button" data-tab="pages">\u9875\u9762\u914D\u7F6E</button>
        </div>
        <div class="body"></div>
        <div class="footer">
          <button type="button" class="btn" data-act="import">\u5BFC\u5165 JSON</button>
          <button type="button" class="btn" data-act="export">\u5BFC\u51FA JSON</button>
          <button type="button" class="btn danger" data-act="reset">\u6062\u590D\u9ED8\u8BA4</button>
          <span style="flex:1"></span>
          <button type="button" class="btn" data-act="test">\u6D4B\u8BD5\u586B\u5145</button>
          <button type="button" class="btn" data-act="cancel">\u53D6\u6D88</button>
          <button type="button" class="btn primary" data-act="save">\u4FDD\u5B58</button>
        </div>
      </div>
    `;
      root.querySelectorAll(".tabs button").forEach(
        (b) => b.classList.toggle("active", b.dataset.tab === state.activeTab)
      );
      const body = root.querySelector(".body");
      if (state.activeTab === "global") {
        body.innerHTML = renderGlobal(state.config);
      } else {
        body.innerHTML = renderPages(state.config, state.activePageIndex);
      }
    }
    function renderShortcutRow(cfg, label, path, description) {
      const shortcut = getPath(cfg, path);
      const v = validateShortcut(shortcut, detectPlatform());
      const hintText = v.message || description;
      return `
      <div class="form-row" style="align-items:flex-start">
        <label>${escapeHtml2(label)}</label>
        <div style="flex:1">
          <input type="text" readonly class="shortcut-recorder" data-shortcut-recorder="${path}" value="${escapeAttr(formatShortcutLabel(shortcut))}" title="\u70B9\u51FB\u540E\u6309\u4E0B\u65B0\u7684\u7EC4\u5408\u952E\uFF1BBackspace \u6E05\u7A7A\uFF08\u7981\u7528\uFF09"/>
          <div class="hint shortcut-warning ${v.level === "warn" ? "warn" : ""}" data-shortcut-warning="${path}">${escapeHtml2(hintText)}</div>
        </div>
      </div>
    `;
    }
    function renderGlobal(cfg) {
      return `
      <div class="form-row">
        <label>\u9875\u9762\u52A0\u8F7D\u81EA\u52A8\u586B\u5145</label>
        <label style="width:auto"><input type="checkbox" data-bind="AUTO_FILL_ON_LOAD" ${cfg.AUTO_FILL_ON_LOAD ? "checked" : ""}/> \u5F00\u542F\u540E\u7B49\u5F85\u5143\u7D20\u51FA\u73B0\u81EA\u52A8\u586B</label>
      </div>
      ${renderShortcutRow(cfg, "\u5FEB\u6377\u952E\u89E6\u53D1\u952E", "SHORTCUT", "\u8F93\u5165\u6846\u805A\u7126\u65F6\u4E0D\u89E6\u53D1\uFF1B\u70B9\u51FB\u540E\u6309\u4E0B\u65B0\u7684\u7EC4\u5408\u952E\uFF0CBackspace \u6E05\u7A7A\uFF08\u7981\u7528\uFF09")}
      ${renderShortcutRow(cfg, "\u5207\u6362 profile \u5FEB\u6377\u952E", "SHORTCUT_PROFILE_SWITCH", "\u540C\u4E00\u9875\u9762\u6709 \u22652 \u4E2A profile \u65F6\u5FAA\u73AF\u5207\u5230\u4E0B\u4E00\u4E2A\uFF1B\u8F93\u5165\u6846\u805A\u7126\u65F6\u4E5F\u53EF\u7528")}
      ${renderShortcutRow(cfg, "\u6253\u5F00\u914D\u7F6E\u9875\u5FEB\u6377\u952E", "SHORTCUT_OPEN_CONFIG", "\u70B9\u51FB\u540E\u6309\u4E0B\u65B0\u7684\u7EC4\u5408\u952E\uFF1BBackspace \u6E05\u7A7A\uFF08\u7981\u7528\uFF09")}
    `;
    }
    function renderPages(cfg, activeIdx) {
      const pages = cfg.PAGE_CONFIGS || [];
      const active = pages[activeIdx];
      return `
      <div class="split">
        <div class="list-pane">
          <div class="list">
            ${pages.length === 0 ? '<div class="empty">\u8FD8\u6CA1\u6709\u914D\u7F6E\uFF0C\u70B9\u51FB\u4E0B\u65B9\u65B0\u589E</div>' : pages.map(
        (p, i) => {
          var _a3;
          return `
                <div class="list-item ${i === activeIdx ? "active" : ""}" data-page="${i}">
                  <div class="name">${escapeHtml2(p.name || "(\u672A\u547D\u540D)")}</div>
                  <div class="url">${escapeHtml2(String((_a3 = p.urlPattern) != null ? _a3 : ""))}</div>
                </div>
              `;
        }
      ).join("")}
          </div>
          <button type="button" class="btn primary sm" data-act="add-page">+ \u65B0\u589E\u9875\u9762</button>
        </div>
        <div class="detail-pane">
          ${active ? renderPageDetail(active, activeIdx) : '<div class="empty">\u8BF7\u9009\u62E9\u5DE6\u4FA7\u4E00\u4E2A\u9875\u9762\u8FDB\u884C\u7F16\u8F91</div>'}
        </div>
      </div>
    `;
    }
    function renderPageDetail(page, idx) {
      var _a3;
      const profileKeys = getPageProfileKeys(page);
      const editingKey = getEditingProfileKey(idx);
      const editingIdx = state.activeProfileIndexByPage[idx] || 0;
      const profile = editingKey ? page.profiles[editingKey] : null;
      const fields = (profile == null ? void 0 : profile.fields) || [];
      const persistedActive = getActiveProfile(page);
      const shortcutLabel = formatShortcutLabel(
        state.config.SHORTCUT_PROFILE_SWITCH
      );
      const tabs = profileKeys.map((k, ki) => {
        const isEditing = ki === editingIdx;
        const isPersisted = k === persistedActive;
        const canDel = profileKeys.length > 1;
        return `
          <span class="profile-tab ${isEditing ? "active" : ""}" data-act="select-profile" data-idx="${idx}" data-pi="${ki}" title="${escapeAttr(k)}${isPersisted ? "\uFF08\u8FD0\u884C\u65F6\u6FC0\u6D3B\uFF09" : ""}">
            <span class="name">${escapeHtml2(k)}</span>
            ${isPersisted ? '<span class="badge">\u6FC0\u6D3B</span>' : ""}
            ${canDel ? `<span class="x" data-act="del-profile" data-idx="${idx}" data-pi="${ki}" title="\u5220\u9664\u6B64 profile">\xD7</span>` : ""}
          </span>
        `;
      }).join("");
      return `
      <div class="form-row">
        <label>\u9875\u9762\u540D\u79F0</label>
        <input type="text" data-page-field="name" data-idx="${idx}" value="${escapeAttr(page.name || "")}"/>
      </div>
      <div class="form-row">
        <label>URL \u5339\u914D</label>
        <input type="text" data-page-field="urlPattern" data-idx="${idx}" value="${escapeAttr(String((_a3 = page.urlPattern) != null ? _a3 : ""))}"/>
        <span class="hint">\u5B57\u7B26\u4E32\u5305\u542B\u5339\u914D\uFF0C\u6216 <code>/regex/</code></span>
      </div>
      <div class="form-row" style="align-items:flex-start">
        <label>Profiles</label>
        <div style="flex:1">
          <div class="profile-tabs">
            ${tabs}
            <span class="profile-tab add-btn" data-act="add-profile" data-idx="${idx}" title="\u65B0\u5EFA profile">+ \u65B0\u5EFA</span>
            ${profileKeys.length >= 2 ? `<span class="profile-tab add-btn" data-act="cycle-active-profile" data-idx="${idx}" title="\u628A\u8FD0\u884C\u65F6\u6FC0\u6D3B\u6001\u5207\u5230\u4E0B\u4E00\u4E2A profile\uFF08\u6A21\u62DF\u5FEB\u6377\u952E ${escapeAttr(shortcutLabel)}\uFF09">\u2935 \u5207\u5230\u4E0B\u4E00\u6FC0\u6D3B</span>` : ""}
          </div>
          <div class="profile-hint">
            \u7F16\u8F91\u4E2D\u7684 profile\uFF1A<b>${escapeHtml2(editingKey || "")}</b>\u3002<br>
            \u8FD0\u884C\u65F6\u6FC0\u6D3B\u6001\uFF08\u6301\u4E45\u5316\uFF09\u4EE5 <span style="color:#67c23a">\u6FC0\u6D3B</span> \u6807\u8BB0\uFF1B\u6309 <code>${escapeHtml2(shortcutLabel)}</code> \u6216\u70B9\u4E0A\u9762\u7684"\u5207\u5230\u4E0B\u4E00\u6FC0\u6D3B"\u5FAA\u73AF\u5207\u6362\u3002
          </div>
          <table class="fields-table">
            <colgroup>
              <col class="type-col"><col class="selector-col"><col class="group-col"><col class="value-col"><col class="act-col">
            </colgroup>
            <thead>
              <tr><th class="type-col">\u7C7B\u578B</th><th class="selector-col">\u9009\u62E9\u5668 (CSS)</th><th class="group-col">\u5E76\u884C\u7EC4</th><th class="value-col">\u503C</th><th class="act-col">\u64CD\u4F5C</th></tr>
            </thead>
            <tbody>
              ${fields.map((f, fi) => renderFieldRow(f, idx, fi)).join("")}
              ${fields.length === 0 ? '<tr><td colspan="5" class="empty" style="padding:16px">\u5F53\u524D profile \u8FD8\u6CA1\u6709\u5B57\u6BB5\uFF0C\u70B9\u51FB\u4E0B\u65B9\u65B0\u589E</td></tr>' : ""}
            </tbody>
          </table>
          <button type="button" class="btn sm" data-act="add-field" data-idx="${idx}" style="margin-top:8px">+ \u65B0\u589E\u5B57\u6BB5</button>
          <button type="button" class="btn danger sm" data-act="del-page" data-idx="${idx}" style="margin-top:8px;float:right">\u5220\u9664\u6B64\u9875\u9762</button>
        </div>
      </div>
    `;
    }
    function renderFieldRow(field, pageIdx, fieldIdx) {
      const type = field.type || "input";
      const opts = FIELD_TYPES.map(
        (t) => `<option value="${t.value}" ${t.value === type ? "selected" : ""}>${escapeHtml2(t.label)}</option>`
      ).join("");
      const baseTitle = valueHint(type) || "\u70B9\u51FB\u5C55\u5F00\u7F16\u8F91";
      const selectorTitle = field.labelText ? `${baseTitle}\uFF08label \u515C\u5E95\uFF1A${field.labelText}\uFF09` : baseTitle;
      return `
      <tr data-field-row="${fieldIdx}">
        <td class="type-col">
          <select data-field="type" data-pi="${pageIdx}" data-fi="${fieldIdx}">${opts}</select>
        </td>
        <td class="selector-col">
          <input type="text" data-field="selector" data-pi="${pageIdx}" data-fi="${fieldIdx}" value="${escapeAttr(field.selector || "")}" placeholder="#id / .class / [name=...]" class="selector-clickable" title="${escapeAttr(selectorTitle)}"/>
        </td>
        <td class="group-col">
          <input type="text" data-field="parallelGroup" data-pi="${pageIdx}" data-fi="${fieldIdx}" value="${escapeAttr(field.parallelGroup || "")}" placeholder="(\u987A\u5E8F)" title="\u540C\u540D\u5B57\u6BB5\u5E76\u884C\u586B\u5145\uFF1B\u7A7A = \u6309\u987A\u5E8F"/>
        </td>
        <td class="value-col">
          ${renderValueInput(field, pageIdx, fieldIdx)}
        </td>
        <td class="act-col">
          <button type="button" class="btn danger sm" data-act="del-field" data-pi="${pageIdx}" data-fi="${fieldIdx}">\u5220\u9664</button>
        </td>
      </tr>
    `;
    }
    function renderValueInput(field, pageIdx, fieldIdx) {
      const v = field.value;
      const t = field.type || "input";
      const baseAttrs = `data-field="value" data-pi="${pageIdx}" data-fi="${fieldIdx}"`;
      if (t === "switch") {
        const checked = !!v ? "checked" : "";
        return `<label style="display:flex;align-items:center;gap:6px;padding-top:6px"><input type="checkbox" ${baseAttrs} ${checked}/> ${escapeHtml2(getFieldTypeLabel(t))}</label>`;
      }
      if (t === "checkbox") {
        let displayValue;
        if (typeof v === "boolean") displayValue = v ? "true" : "false";
        else if (Array.isArray(v)) displayValue = JSON.stringify(v);
        else displayValue = String(v != null ? v : "");
        return `<input type="text" ${baseAttrs} value="${escapeAttr(displayValue)}" placeholder="true / false  \u6216  [&quot;a&quot;,&quot;b&quot;]"/>`;
      }
      if (t === "radio") {
        let displayValue;
        if (typeof v === "boolean") displayValue = v ? "true" : "false";
        else displayValue = String(v != null ? v : "");
        return `<input type="text" ${baseAttrs} value="${escapeAttr(displayValue)}" placeholder="true \u6216 radio \u7684 value"/>`;
      }
      if (t === "range" || t === "slider" || t === "input-number") {
        return `<input type="number" ${baseAttrs} value="${escapeAttr(String(v != null ? v : 0))}"/>`;
      }
      if (t === "cascader") {
        const arrStr = JSON.stringify(v || []);
        return `<input type="text" ${baseAttrs} value='${escapeAttr(arrStr)}' placeholder='["level1","level2"]' title="\u5B57\u7B26\u4E32\uFF08\u5355\u503C\u8DEF\u5F84\uFF09\u6216 JSON \u6570\u7EC4"/>`;
      }
      return `<input type="text" ${baseAttrs} value="${escapeAttr(String(v != null ? v : ""))}"/>`;
    }
    function valueHint(type) {
      switch (type) {
        case "select":
          return "value \u5339\u914D data-value \u6216\u9009\u9879\u6587\u672C";
        case "radio":
          return "true \u9009\u4E2D\u8BE5 radio\uFF1B\u5176\u4ED6\u503C\u5339\u914D input.value\uFF1B\u7EC4\u5185\u6309 value/label";
        case "checkbox":
          return "true / false \u5207\u6362\uFF1BJSON \u6570\u7EC4\u52FE\u9009\u590D\u9009\u6846\u7EC4";
        case "switch":
          return "true / false";
        case "range":
        case "slider":
        case "input-number":
          return "\u6570\u5B57";
        case "cascader":
          return '\u5B57\u7B26\u4E32\uFF08\u53D6\u5339\u914D\u8DEF\u5F84\uFF09\u6216 ["level1","level2"]';
        case "date":
        case "datetime":
        case "time":
          return "\u5B57\u7B26\u4E32\uFF0C\u5982 2026-09-21 / 12:30:00";
        default:
          return "";
      }
    }
    const registeredListeners = [];
    function on(target, type, handler, opts) {
      target.addEventListener(type, handler, opts);
      registeredListeners.push({ target, type, handler, opts });
    }
    function off(target, type, handler, opts) {
      target.removeEventListener(type, handler, opts);
      const idx = registeredListeners.findIndex(
        (l) => l.target === target && l.type === type && l.handler === handler
      );
      if (idx >= 0) registeredListeners.splice(idx, 1);
    }
    function showToast(text, type = "") {
      const t = document.createElement("div");
      t.className = `toast ${type}`;
      t.textContent = text;
      shadow.appendChild(t);
      setTimeout(() => t.remove(), 2200);
    }
    function looksLikeHtml(s) {
      if (!s) return false;
      const trimmed = s.trim();
      return /^<[a-zA-Z!]/.test(trimmed) || /^<\/[a-zA-Z]/.test(trimmed);
    }
    function updateShortcutHint(path) {
      const hint = shadow.querySelector(`[data-shortcut-warning="${path}"]`);
      if (!hint) return;
      const v = validateShortcut(getPath(state.config, path), detectPlatform());
      hint.textContent = v.message || "\u70B9\u51FB\u540E\u6309\u4E0B\u65B0\u7684\u7EC4\u5408\u952E\uFF1BBackspace \u6E05\u7A7A\uFF08\u7981\u7528\uFF09";
      hint.classList.toggle("warn", v.level === "warn");
      hint.classList.toggle("error", v.level === "error");
    }
    function stopShortcutRecording() {
      const path = state.recordingShortcut;
      if (!path) return;
      const input = shadow.querySelector(`[data-shortcut-recorder="${path}"]`);
      if (input) {
        input.classList.remove("recording");
        input.value = formatShortcutLabel(getPath(state.config, path));
      }
      state.recordingShortcut = null;
      updateShortcutHint(path);
    }
    function bindShortcutRecorder() {
      on(shadow, "click", (e) => {
        var _a3, _b;
        const input = (_b = (_a3 = e.target).closest) == null ? void 0 : _b.call(_a3, "[data-shortcut-recorder]");
        if (!input) return;
        const path = input.dataset.shortcutRecorder;
        if (state.recordingShortcut && state.recordingShortcut !== path) {
          stopShortcutRecording();
        }
        state.recordingShortcut = path;
        input.classList.add("recording");
        input.value = "\u6309\u4E0B\u7EC4\u5408\u952E\u2026";
        input.focus();
      });
      on(
        shadow,
        "keydown",
        (e) => {
          const path = state.recordingShortcut;
          if (!path) return;
          e.preventDefault();
          e.stopPropagation();
          if (e.key === "Escape") {
            stopShortcutRecording();
            return;
          }
          if (e.key === "Backspace" || e.key === "Delete") {
            const empty = { key: "", code: "", ctrl: false, alt: false, shift: false, meta: false };
            setPath(state.config, path, empty);
            state.recordingShortcut = null;
            const input2 = shadow.querySelector(`[data-shortcut-recorder="${path}"]`);
            if (input2) {
              input2.classList.remove("recording");
              input2.value = formatShortcutLabel(empty);
            }
            updateShortcutHint(path);
            return;
          }
          if (["Control", "Shift", "Alt", "Meta", "AltGraph", "CapsLock"].includes(e.key)) {
            return;
          }
          const sc = shortcutFromEvent(e);
          if (!sc) return;
          const v = validateShortcut(sc, detectPlatform());
          if (!v.ok) {
            showToast(v.message, "error");
            const hint = shadow.querySelector(`[data-shortcut-warning="${path}"]`);
            if (hint) {
              hint.textContent = v.message;
              hint.classList.add("error");
            }
            return;
          }
          setPath(state.config, path, sc);
          state.recordingShortcut = null;
          const input = shadow.querySelector(`[data-shortcut-recorder="${path}"]`);
          if (input) {
            input.classList.remove("recording");
            input.value = formatShortcutLabel(sc);
          }
          updateShortcutHint(path);
          if (v.level === "warn") showToast(v.message, "warn");
        },
        true
      );
      on(shadow, "focusout", (e) => {
        var _a3, _b;
        if (state.recordingShortcut && ((_b = (_a3 = e.target) == null ? void 0 : _a3.dataset) == null ? void 0 : _b.shortcutRecorder) === state.recordingShortcut) {
          stopShortcutRecording();
        }
      });
    }
    function bindGlobal() {
      on(shadow, "input", (e) => {
        const t = e.target;
        const bind = t.dataset.bind;
        if (!bind) return;
        if (t.type === "checkbox") {
          setPath(state.config, bind, t.checked);
        } else if (t.type === "number") {
          setPath(state.config, bind, Number(t.value));
        } else {
          setPath(state.config, bind, t.value);
        }
      });
    }
    function bindSelectorEditor() {
      on(shadow, "click", (e) => {
        const t = e.target;
        if (t && t.dataset && t.dataset.field === "selector" && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) {
          openSelectorEditor(t);
        }
      });
    }
    function bindTabs() {
      on(root, "click", (e) => {
        const btn = e.target.closest(".tabs button");
        if (!btn) return;
        state.activeTab = btn.dataset.tab;
        render();
      });
    }
    function bindActions() {
      on(shadow, "click", (e) => {
        const btn = e.target.closest("[data-act]");
        if (!btn) return;
        const act = btn.dataset.act;
        switch (act) {
          case "close":
          case "cancel":
            closeUI();
            return;
          case "save":
            onSave();
            return;
          case "test":
            onTest();
            return;
          case "reset":
            if (confirm("\u6062\u590D\u9ED8\u8BA4\u914D\u7F6E\uFF1F\u5F53\u524D\u4FDD\u5B58\u7684\u914D\u7F6E\u4F1A\u88AB\u8986\u76D6\u3002")) {
              state.config = structuredClone(DEFAULT_CONFIG);
              state.activePageIndex = 0;
              render();
              showToast("\u5DF2\u6062\u590D\u9ED8\u8BA4\uFF08\u672A\u4FDD\u5B58\uFF09", "success");
            }
            return;
          case "export":
            onExport();
            return;
          case "import":
            onImport();
            return;
          case "add-page":
            state.config.PAGE_CONFIGS.push({
              name: `\u65B0\u9875\u9762 ${state.config.PAGE_CONFIGS.length + 1}`,
              urlPattern: "",
              fields: []
            });
            state.activePageIndex = state.config.PAGE_CONFIGS.length - 1;
            render();
            return;
          case "del-page": {
            const idx = Number(btn.dataset.idx);
            if (confirm("\u5220\u9664\u6B64\u9875\u9762\uFF1F")) {
              state.config.PAGE_CONFIGS.splice(idx, 1);
              state.activePageIndex = Math.max(0, idx - 1);
              render();
            }
            return;
          }
          case "add-field": {
            const idx = Number(btn.dataset.idx);
            const page = state.config.PAGE_CONFIGS[idx];
            if (!page) return;
            const k = getEditingProfileKey(idx);
            if (!k) return;
            page.profiles[k].fields = page.profiles[k].fields || [];
            page.profiles[k].fields.push({
              selector: "",
              value: getDefaultValueByType("input"),
              type: "input"
            });
            render();
            return;
          }
          case "del-field": {
            const pi = Number(btn.dataset.pi);
            const fi = Number(btn.dataset.fi);
            const page = state.config.PAGE_CONFIGS[pi];
            if (!page) return;
            const k = getEditingProfileKey(pi);
            if (!k || !page.profiles[k].fields) return;
            page.profiles[k].fields.splice(fi, 1);
            render();
            return;
          }
          case "add-profile": {
            const idx = Number(btn.dataset.idx);
            const page = state.config.PAGE_CONFIGS[idx];
            if (!page) return;
            const baseName = "profile";
            let name = baseName;
            let i = 1;
            while (page.profiles[name]) {
              i += 1;
              name = `${baseName}${i}`;
            }
            page.profiles[name] = { fields: [] };
            const keys = getPageProfileKeys(page);
            setEditingProfileIndex(idx, keys.length - 1);
            render();
            return;
          }
          case "del-profile": {
            e.stopPropagation();
            const idx = Number(btn.dataset.idx);
            const pi = Number(btn.dataset.pi);
            const page = state.config.PAGE_CONFIGS[idx];
            if (!page) return;
            const keys = getPageProfileKeys(page);
            if (keys.length <= 1) return;
            const removeKey = keys[pi];
            if (!confirm(`\u5220\u9664 profile \u201C${removeKey}\u201D\uFF1F\u5176\u6240\u6709\u5B57\u6BB5\u4F1A\u4E22\u5931\u3002`)) return;
            delete page.profiles[removeKey];
            const cur = state.activeProfileIndexByPage[idx] || 0;
            if (cur >= pi) {
              setEditingProfileIndex(idx, Math.max(0, cur - 1));
            }
            render();
            return;
          }
          case "cycle-active-profile": {
            const idx = Number(btn.dataset.idx);
            const page = state.config.PAGE_CONFIGS[idx];
            if (!page) return;
            const keys = getPageProfileKeys(page);
            if (keys.length <= 1) return;
            const cur = getActiveProfile(page);
            const curIdx = Math.max(0, keys.indexOf(cur));
            const next = keys[(curIdx + 1) % keys.length];
            setActiveProfile(page, next);
            showToast(`\u5DF2\u5207\u5230\u4E0B\u4E00 profile\uFF1A${next}`, "success");
            render();
            return;
          }
        }
      });
      on(shadow, "click", (e) => {
        const item = e.target.closest("[data-page]");
        if (item && !e.target.closest('[data-act="select-profile"]') && !e.target.closest('[data-act="del-profile"]')) {
          const idx = Number(item.dataset.page);
          if (Number.isFinite(idx) && idx !== state.activePageIndex) {
            state.activePageIndex = idx;
            render();
          }
        }
        const selectTab = e.target.closest('[data-act="select-profile"]');
        if (selectTab) {
          const idx = Number(selectTab.dataset.idx);
          const pi = Number(selectTab.dataset.pi);
          if (Number.isFinite(idx) && Number.isFinite(pi)) {
            setEditingProfileIndex(idx, pi);
            render();
          }
        }
      });
      on(shadow, "input", (e) => {
        const t = e.target;
        if (t.dataset.pageField) {
          const idx = Number(t.dataset.idx);
          const page = state.config.PAGE_CONFIGS[idx];
          if (!page) return;
          page[t.dataset.pageField] = t.value;
          if (t.dataset.pageField === "urlPattern" || t.dataset.pageField === "name") {
            const listItem = root.querySelector(`[data-page="${idx}"] .${t.dataset.pageField === "name" ? "name" : "url"}`);
            if (listItem) listItem.textContent = t.value;
          }
          return;
        }
        if (t.dataset.field) {
          const pi = Number(t.dataset.pi);
          const fi = Number(t.dataset.fi);
          const page = state.config.PAGE_CONFIGS[pi];
          if (!page) return;
          const k = getEditingProfileKey(pi);
          if (!k || !page.profiles[k] || !page.profiles[k].fields[fi]) return;
          const f = page.profiles[k].fields[fi];
          const key = t.dataset.field;
          if (key === "type") {
            f.type = t.value;
            f.value = getDefaultValueByType(t.value);
            render();
            return;
          }
          if (key === "value") {
            if (t.type === "checkbox") {
              f.value = t.checked;
            } else if (t.type === "number") {
              f.value = t.value === "" ? 0 : Number(t.value);
            } else if (f.type === "cascader") {
              try {
                f.value = JSON.parse(t.value);
              } catch (e2) {
                return;
              }
            } else if (f.type === "checkbox") {
              const raw = (t.value || "").trim();
              if (raw === "true") f.value = true;
              else if (raw === "false") f.value = false;
              else if (raw === "") f.value = false;
              else if (raw.startsWith("[")) {
                try {
                  const parsed = JSON.parse(raw);
                  if (Array.isArray(parsed)) {
                    f.value = parsed;
                  } else {
                    f.value = raw;
                  }
                } catch (e2) {
                  f.value = raw;
                }
              } else {
                f.value = raw;
              }
            } else {
              f.value = t.value;
            }
            return;
          }
          if (key === "parallelGroup") {
            const raw = (t.value || "").trim();
            if (raw) f.parallelGroup = raw;
            else delete f.parallelGroup;
            return;
          }
          if (key === "selector") {
            const raw = t.value || "";
            if (looksLikeHtml(raw)) {
              showToast("\u770B\u8D77\u6765\u662F HTML \u7247\u6BB5\uFF1Bselector \u5E94\u8BE5\u662F CSS \u9009\u62E9\u5668\uFF08#id / .class / [name=...]\uFF09", "warn");
              t.classList.add("field-invalid");
            } else {
              t.classList.remove("field-invalid");
            }
            f.selector = raw;
            return;
          }
          f[key] = t.value;
        }
      });
    }
    function onSave() {
      if (saveStoredConfig(state.config)) {
        window.dispatchEvent(new CustomEvent("autofill:config-updated"));
        showToast("\u5DF2\u4FDD\u5B58", "success");
      } else {
        showToast("\u4FDD\u5B58\u5931\u8D25", "error");
      }
    }
    function openSelectorEditor(triggerInput) {
      var _a3, _b, _c;
      if (!triggerInput) return;
      const pi = Number(triggerInput.dataset.pi);
      const fi = Number(triggerInput.dataset.fi);
      const page = state.config.PAGE_CONFIGS[pi];
      const profileKey = getEditingProfileKey(pi);
      const field = (_c = (_b = (_a3 = page == null ? void 0 : page.profiles) == null ? void 0 : _a3[profileKey]) == null ? void 0 : _b.fields) == null ? void 0 : _c[fi];
      const initial2 = triggerInput.value || "";
      const initialLabel = (field == null ? void 0 : field.labelText) || "";
      const overlay = document.createElement("div");
      overlay.className = "selector-overlay";
      overlay.innerHTML = `
      <div class="selector-modal" role="dialog" aria-label="\u7F16\u8F91 CSS \u9009\u62E9\u5668">
        <h3>\u7F16\u8F91 CSS \u9009\u62E9\u5668</h3>
        <div class="selector-toolbar">
          <button type="button" class="btn sm" data-role="pick">\u{1F3AF} \u62FE\u53D6\u9875\u9762\u5143\u7D20</button>
          <span class="hint">\u70B9\u51FB\u9875\u9762\u5143\u7D20\u81EA\u52A8\u751F\u6210\u5019\u9009\u9009\u62E9\u5668\u5E76\u63A8\u8350 type</span>
        </div>
        <div class="selector-candidates" data-role="candidates" style="display:none"></div>
        <textarea data-role="selector-textarea" spellcheck="false" autocomplete="off"></textarea>
        <div class="hint">\u652F\u6301\u6362\u884C\uFF1B\u4FDD\u5B58\u540E\u5199\u56DE\u8868\u683C\u884C\u3002Cmd/Ctrl+Enter \u4FDD\u5B58\uFF0CEsc \u53D6\u6D88\u3002</div>
        <div class="form-row">
          <label style="width:120px">Label \u6587\u672C\u515C\u5E95</label>
          <input type="text" data-role="label-text" value="${escapeAttr(initialLabel)}" placeholder="\u53EF\u9009\uFF1Aselector \u627E\u4E0D\u5230\u5143\u7D20\u65F6\u6309\u8868\u5355 label \u6587\u672C\u5B9A\u4F4D"/>
        </div>
        <div class="hint" data-role="type-hint"></div>
        <div class="actions">
          <button type="button" class="btn" data-role="cancel">\u53D6\u6D88</button>
          <button type="button" class="btn primary" data-role="save">\u4FDD\u5B58</button>
        </div>
      </div>
    `;
      const ta = overlay.querySelector('[data-role="selector-textarea"]');
      const labelInput = overlay.querySelector('[data-role="label-text"]');
      const candidatesBox = overlay.querySelector('[data-role="candidates"]');
      const typeHint = overlay.querySelector('[data-role="type-hint"]');
      const pickBtn = overlay.querySelector('[data-role="pick"]');
      ta.value = initial2;
      shadow.appendChild(overlay);
      requestAnimationFrame(() => {
        ta.focus();
        ta.setSelectionRange(initial2.length, initial2.length);
      });
      let pendingType = null;
      let picking = false;
      let closed = false;
      function close() {
        if (closed) return;
        closed = true;
        overlay.remove();
        off(shadow, "keydown", onKey, true);
        off(document, "keydown", onDocKey, true);
      }
      function renderCandidates(el) {
        const candidates = generateSelectorCandidates(el);
        if (candidates.length === 0) {
          candidatesBox.style.display = "block";
          candidatesBox.innerHTML = '<div class="hint">\u65E0\u6CD5\u751F\u6210\u552F\u4E00 CSS \u9009\u62E9\u5668\uFF1B\u53EF\u586B\u5199\u4E0B\u65B9 Label \u6587\u672C\u515C\u5E95\u540E\u4FDD\u5B58\u3002</div>';
          ta.value = "";
          return candidates;
        }
        candidatesBox.style.display = "flex";
        const groupName = `cand-${Date.now()}`;
        candidatesBox.innerHTML = candidates.map(
          (c, i) => `
          <label class="candidate-item">
            <input type="radio" name="${groupName}" value="${escapeAttr(c.selector)}" ${i === 0 ? "checked" : ""}/>
            <code>${escapeHtml2(c.selector)}</code>
            <span class="candidate-meta">${escapeHtml2(c.label)} \xB7 \u5339\u914D ${c.matchCount} \u4E2A</span>
          </label>
        `
        ).join("");
        ta.value = candidates[0].selector;
        return candidates;
      }
      async function onPick() {
        if (picking) return;
        picking = true;
        pickBtn.disabled = true;
        const prevDisplay = host.style.display;
        host.style.display = "none";
        const fab = document.querySelector("[data-autofill-fab]");
        const prevFabDisplay = fab ? fab.style.display : "";
        if (fab) fab.style.display = "none";
        let el = null;
        try {
          el = await pickElementFromPage();
        } finally {
          host.style.display = prevDisplay;
          if (fab) fab.style.display = prevFabDisplay;
          pickBtn.disabled = false;
          picking = false;
        }
        if (!el || closed) return;
        renderCandidates(el);
        const recommended = recommendFieldType(el);
        pendingType = recommended || null;
        typeHint.textContent = recommended ? `\u5DF2\u81EA\u52A8\u8BC6\u522B type\uFF1A${getFieldTypeLabel(recommended)}\uFF08\u4FDD\u5B58\u540E\u5E94\u7528\u5230\u8868\u683C\uFF0C\u53EF\u518D\u624B\u52A8\u4FEE\u6539\uFF09` : "\u672A\u8BC6\u522B\u5230\u7279\u6B8A\u7EC4\u4EF6\u7C7B\u578B\uFF0C\u4FDD\u6301\u5F53\u524D type";
        labelInput.value = getLabelTextForElement(el);
      }
      function onSave2() {
        const newVal = ta.value;
        const labelVal = labelInput.value.trim();
        if (field) {
          field.selector = newVal;
          if (labelVal) field.labelText = labelVal;
          else delete field.labelText;
        }
        triggerInput.value = newVal;
        triggerInput.dispatchEvent(new Event("input", { bubbles: true }));
        const baseTitle = valueHint((field == null ? void 0 : field.type) || "input") || "\u70B9\u51FB\u5C55\u5F00\u7F16\u8F91";
        triggerInput.title = labelVal ? `${baseTitle}\uFF08label \u515C\u5E95\uFF1A${labelVal}\uFF09` : baseTitle;
        let typeChanged = false;
        if (field && pendingType && field.type !== pendingType) {
          field.type = pendingType;
          field.value = getDefaultValueByType(pendingType);
          typeChanged = true;
        }
        close();
        if (typeChanged) {
          render();
          showToast(`\u5DF2\u81EA\u52A8\u8BC6\u522B type\uFF1A${getFieldTypeLabel(pendingType)}`, "success");
        }
      }
      const onCancel = () => close();
      const focusables = () => Array.from(
        overlay.querySelectorAll(
          'textarea, button, [href], input, select, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => !el.hasAttribute("disabled"));
      function onKey(e) {
        if (e.key !== "Tab") return;
        const items = focusables();
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && e.target === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && e.target === last) {
          e.preventDefault();
          first.focus();
        }
      }
      function onDocKey(e) {
        if (picking) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onCancel();
        } else if ((e.metaKey || e.ctrlKey) && (e.key || "").toLowerCase() === "enter") {
          e.preventDefault();
          e.stopPropagation();
          onSave2();
        }
      }
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) onCancel();
        const btn = e.target.closest("[data-role]");
        if (!btn) return;
        const role = btn.dataset.role;
        if (role === "save") onSave2();
        else if (role === "cancel") onCancel();
        else if (role === "pick") onPick();
      });
      overlay.addEventListener("change", (e) => {
        const radio = e.target;
        if (radio && radio.type === "radio" && radio.name.startsWith("cand-")) {
          ta.value = radio.value;
        }
      });
      on(shadow, "keydown", onKey, true);
      on(document, "keydown", onDocKey, true);
    }
    function onTest() {
      window.__AUTOFILL_CONFIG__ = state.config;
      const editingKey = getEditingProfileKey(state.activePageIndex);
      window.dispatchEvent(
        new CustomEvent("autofill:execute-fill", { detail: { profile: editingKey } })
      );
    }
    function onExport() {
      const json = exportConfigJson(state.config);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `autofill-config-${Date.now()}.json`;
      shadow.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("\u5DF2\u5BFC\u51FA", "success");
    }
    function onImport() {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "application/json,.json";
      input.addEventListener("change", () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const imported = importConfigJson(reader.result);
            state.config = imported;
            state.activePageIndex = 0;
            render();
            showToast("\u5DF2\u5BFC\u5165\uFF08\u672A\u4FDD\u5B58\uFF09", "success");
          } catch (e) {
            showToast(`\u5BFC\u5165\u5931\u8D25\uFF1A${e.message}`, "error");
          }
        };
        reader.readAsText(file);
      });
      shadow.appendChild(input);
      input.click();
    }
    function closeUI() {
      while (registeredListeners.length > 0) {
        const { target, type, handler, opts } = registeredListeners.pop();
        target.removeEventListener(type, handler, opts);
      }
      host.remove();
      if (activeHost === host) activeHost = null;
    }
    function getPath(obj, path) {
      const keys = path.split(".");
      let cur = obj;
      for (const k of keys) {
        if (cur == null || typeof cur !== "object") return void 0;
        cur = cur[k];
      }
      return cur;
    }
    function setPath(obj, path, value) {
      const keys = path.split(".");
      let cur = obj;
      for (let i = 0; i < keys.length - 1; i++) {
        if (cur[keys[i]] == null || typeof cur[keys[i]] !== "object") cur[keys[i]] = {};
        cur = cur[keys[i]];
      }
      cur[keys[keys.length - 1]] = value;
    }
    function escapeHtml2(s) {
      return String(s != null ? s : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }
    const escapeAttr = escapeHtml2;
    render();
    bindTabs();
    bindGlobal();
    bindShortcutRecorder();
    bindActions();
    bindSelectorEditor();
    document.body.appendChild(host);
    activeHost = host;
  }
  var FAB_POSITION_KEY = "form_autofill_fab_position";
  var FAB_SIZE = 40;
  function readFabPosition() {
    try {
      const raw = localStorage.getItem(FAB_POSITION_KEY);
      if (!raw) return null;
      const p = JSON.parse(raw);
      if (p && typeof p.left === "number" && typeof p.top === "number" && Number.isFinite(p.left) && Number.isFinite(p.top)) {
        return p;
      }
    } catch (e) {
    }
    return null;
  }
  function writeFabPosition(p) {
    try {
      localStorage.setItem(FAB_POSITION_KEY, JSON.stringify(p));
    } catch (e) {
    }
  }
  function defaultFabPosition() {
    return {
      left: Math.max(8, window.innerWidth - FAB_SIZE - 24),
      top: Math.max(8, window.innerHeight - FAB_SIZE - 24)
    };
  }
  function mountFloatingButton() {
    if (!document.body) return;
    if (document.querySelector("[data-autofill-fab]")) return;
    const btn = document.createElement("button");
    btn.setAttribute("data-autofill-fab", "");
    btn.setAttribute("aria-label", "\u81EA\u52A8\u586B\u5145\u914D\u7F6E");
    btn.textContent = "\u2699";
    btn.title = "\u81EA\u52A8\u586B\u5145\u914D\u7F6E \xB7 Cmd+Ctrl+Shift+K\uFF08\u53EF\u62D6\u52A8\uFF09";
    const saved = readFabPosition();
    const pos = saved || defaultFabPosition();
    btn.style.cssText = [
      "position:fixed",
      `left:${pos.left}px`,
      `top:${pos.top}px`,
      `width:${FAB_SIZE}px`,
      `height:${FAB_SIZE}px`,
      "padding:0",
      "margin:0",
      "display:flex",
      "align-items:center",
      "justify-content:center",
      "border:0",
      "border-radius:50%",
      "background:#409eff",
      "color:#fff",
      "cursor:grab",
      "box-shadow:0 2px 8px rgba(64,158,255,.45)",
      "font:18px/1 -apple-system,BlinkMacSystemFont,sans-serif",
      "z-index:2147483647",
      "user-select:none",
      "-webkit-user-select:none",
      "touch-action:none",
      "transition:transform .15s, box-shadow .15s"
    ].join(";");
    let isDragging = false;
    let didDrag = false;
    let startX = 0;
    let startY = 0;
    let startLeft = 0;
    let startTop = 0;
    btn.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      isDragging = true;
      didDrag = false;
      startX = e.clientX;
      startY = e.clientY;
      startLeft = btn.offsetLeft;
      startTop = btn.offsetTop;
      try {
        btn.setPointerCapture(e.pointerId);
      } catch (e2) {
      }
      btn.style.cursor = "grabbing";
      btn.style.transition = "none";
    });
    btn.addEventListener("pointermove", (e) => {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) didDrag = true;
      const maxLeft = Math.max(0, window.innerWidth - FAB_SIZE);
      const maxTop = Math.max(0, window.innerHeight - FAB_SIZE);
      const newLeft = Math.max(0, Math.min(maxLeft, startLeft + dx));
      const newTop = Math.max(0, Math.min(maxTop, startTop + dy));
      btn.style.left = `${newLeft}px`;
      btn.style.top = `${newTop}px`;
    });
    const endDrag = (e) => {
      if (!isDragging) return;
      isDragging = false;
      try {
        btn.releasePointerCapture(e.pointerId);
      } catch (e2) {
      }
      btn.style.cursor = "grab";
      btn.style.transition = "transform .15s, box-shadow .15s";
      if (didDrag) {
        const left = parseInt(btn.style.left, 10);
        const top = parseInt(btn.style.top, 10);
        if (Number.isFinite(left) && Number.isFinite(top)) {
          writeFabPosition({ left, top });
        }
        e.preventDefault();
        e.stopPropagation();
      }
    };
    btn.addEventListener("pointerup", endDrag);
    btn.addEventListener("pointercancel", endDrag);
    btn.addEventListener("click", (e) => {
      if (didDrag) {
        e.stopPropagation();
        e.preventDefault();
        didDrag = false;
        return;
      }
      openConfigUI();
    });
    btn.addEventListener("mouseenter", () => {
      if (!isDragging) btn.style.transform = "scale(1.08)";
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.transform = "scale(1)";
    });
    document.body.appendChild(btn);
  }

  // src/index.js
  if (typeof window !== "undefined") {
    const start = () => {
      setupShortcut();
      setupProfileSwitchShortcut();
      setupConfigShortcut();
      autoFillIfEnabled();
      mountFloatingButton();
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", start, { once: true });
    } else {
      start();
    }
    window.addEventListener("autofill:open-config", () => openConfigUI());
    window.addEventListener("autofill:execute-fill", (e) => {
      var _a3;
      return executeFill((_a3 = e == null ? void 0 : e.detail) == null ? void 0 : _a3.profile);
    });
    window.addEventListener("autofill:config-updated", () => {
      setupShortcut();
      setupProfileSwitchShortcut();
      setupConfigShortcut();
    });
    window.addEventListener("autofill:profile-changed", (e) => {
      var _a3;
      showProfileToast((_a3 = e == null ? void 0 : e.detail) == null ? void 0 : _a3.profile);
    });
    window.__AUTOFILL__ = {
      executeFill,
      cycleProfile,
      openConfig: openConfigUI,
      getConfig: resolveConfig
    };
  }
  var profileToastTimer = null;
  function showProfileToast(profile) {
    if (typeof document === "undefined" || !document.body || !profile) return;
    let el = document.querySelector("[data-autofill-toast]");
    if (!el) {
      el = document.createElement("div");
      el.setAttribute("data-autofill-toast", "");
      el.style.cssText = [
        "position:fixed",
        "left:50%",
        "bottom:24px",
        "transform:translateX(-50%)",
        "background:rgba(0,0,0,.82)",
        "color:#fff",
        "padding:8px 16px",
        "border-radius:4px",
        "font-size:13px",
        "z-index:2147483647",
        "pointer-events:none",
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'
      ].join(";");
      document.body.appendChild(el);
    }
    el.textContent = `\u5F53\u524D profile\uFF1A${profile}`;
    clearTimeout(profileToastTimer);
    profileToastTimer = setTimeout(() => el.remove(), 1600);
  }
})();
