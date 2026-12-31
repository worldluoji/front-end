import { describe, it, expect, beforeEach } from 'vitest';
import {
  generateSelectorCandidates,
  getLabelTextForElement,
  isStableId,
  normalizeLabelText,
  recommendFieldType,
} from '../src/selector-generator.js';
import {
  findElementByLabel,
  resolveFieldElement,
} from '../src/field-resolver.js';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('selector-generator', () => {
  it('过滤自动生成的 id', () => {
    expect(isStableId('orderId')).toBe(true);
    expect(isStableId('agree_terms')).toBe(true);
    expect(isStableId('el-id-3646-57')).toBe(false);
    expect(isStableId(':r1:')).toBe(false);
    expect(isStableId('mui-123')).toBe(false);
    expect(isStableId('field_1234')).toBe(false);
    expect(isStableId('550e8400-e29b-41d4-a716-446655440000')).toBe(false);
  });

  it('优先 name 属性，且不生成 Element Plus 动态 id 候选', () => {
    document.body.innerHTML = `
      <form>
        <div class="el-form-item">
          <label class="el-form-item__label">用户</label>
          <div class="el-input">
            <input id="el-id-3646-57" name="username" class="el-input__inner" />
          </div>
        </div>
      </form>
    `;
    const input = document.querySelector('input');
    const candidates = generateSelectorCandidates(input);
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates[0].selector).toBe('input[name="username"]');
    expect(candidates.every((c) => !c.selector.includes('el-id-'))).toBe(true);
    expect(candidates.every((c) => c.matchCount === 1)).toBe(true);
  });

  it('语义 id 仍作为候选保留', () => {
    document.body.innerHTML = '<input id="orderId" />';
    const input = document.querySelector('input');
    const candidates = generateSelectorCandidates(input);
    expect(candidates.map((c) => c.selector)).toContain('#orderId');
  });

  it('同名 radio 用 name + value 生成唯一候选', () => {
    document.body.innerHTML = `
      <input type="radio" name="gender" value="male" />
      <input type="radio" name="gender" value="female" />
    `;
    const female = document.querySelectorAll('input')[1];
    const candidates = generateSelectorCandidates(female);
    expect(candidates[0].selector).toBe(
      'input[name="gender"][value="female"]'
    );
    expect(candidates[0].matchCount).toBe(1);
  });

  it('生成稳定祖先锚点路径与绝对路径兜底', () => {
    document.body.innerHTML = `
      <div id="app">
        <section class="profile-form">
          <div><div><input data-x="1" /></div></div>
        </section>
      </div>
    `;
    const input = document.querySelector('input');
    const candidates = generateSelectorCandidates(input);
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.every((c) => c.matchCount === 1)).toBe(true);
    expect(candidates.some((c) => c.selector.startsWith('#app'))).toBe(true);
    expect(candidates.some((c) => c.selector.startsWith('body >'))).toBe(true);
  });

  it('识别 Element Plus 组件推荐的 type', () => {
    document.body.innerHTML = `
      <div class="el-form-item"><div class="el-select"><input class="el-input__inner" /></div></div>
      <div class="el-form-item"><div class="el-cascader"><input class="el-input__inner" /></div></div>
      <div class="el-form-item"><div class="el-date-editor el-input"><input class="el-input__inner" /></div></div>
      <div class="el-form-item"><div class="el-date-editor el-input el-date-editor--time"><input class="el-input__inner" /></div></div>
      <div class="el-form-item"><div class="el-date-editor el-input el-date-editor--datetimerange"><input class="el-input__inner" /></div></div>
      <div class="el-form-item"><div class="el-input-number"><input class="el-input-number__inner" /></div></div>
      <div class="el-form-item"><div class="el-checkbox-group"><input type="checkbox" /></div></div>
      <div class="el-form-item"><div class="el-radio-group"><input type="radio" /></div></div>
      <div class="el-form-item"><div class="el-switch"><input type="checkbox" /></div></div>
      <div class="el-form-item"><div class="el-slider"><input type="range" /></div></div>
      <div class="el-form-item"><input type="checkbox" id="native-cb" /></div>
      <div class="el-form-item"><input type="text" id="native-text" /></div>
    `;
    const types = Array.from(document.querySelectorAll('input')).map((el) =>
      recommendFieldType(el)
    );
    expect(types).toEqual([
      'select',
      'cascader',
      'date',
      'time',
      'datetime',
      'input-number',
      'checkbox',
      'radio',
      'switch',
      'slider',
      'checkbox',
      'input',
    ]);
  });

  it('提取表单 label 文本并规范化', () => {
    document.body.innerHTML = `
      <div class="el-form-item">
        <label class="el-form-item__label">部门：</label>
        <div class="el-select"><input class="el-input__inner" /></div>
      </div>
    `;
    const input = document.querySelector('input');
    expect(normalizeLabelText(' 部门： ')).toBe('部门');
    expect(getLabelTextForElement(input)).toBe('部门');
  });
});

describe('field-resolver 多匹配时优先可见可编辑元素', () => {
  it('selector 命中隐藏副本时优先返回可见的那个', () => {
    document.body.innerHTML = `
      <div class="pc"><input class="dup" id="hidden-one" /></div>
      <div class="mobile"><input class="dup" id="visible-one" /></div>
    `;
    document.querySelector('.pc').style.display = 'none';
    const el = resolveFieldElement({ selector: '.dup', type: 'input' });
    expect(el.id).toBe('visible-one');
  });

  it('优先返回未禁用项', () => {
    document.body.innerHTML = `
      <input class="dup2" id="disabled-one" disabled />
      <input class="dup2" id="enabled-one" />
    `;
    const el = resolveFieldElement({ selector: '.dup2', type: 'input' });
    expect(el.id).toBe('enabled-one');
  });

  it('label 兜底时跳过隐藏表单块', () => {
    document.body.innerHTML = `
      <div class="el-form-item old" style="display:none">
        <label class="el-form-item__label">用户名</label>
        <div class="el-input"><input id="old-input" /></div>
      </div>
      <div class="el-form-item current">
        <label class="el-form-item__label">用户名</label>
        <div class="el-input"><input id="new-input" /></div>
      </div>
    `;
    const el = resolveFieldElement({
      selector: '#does-not-exist',
      labelText: '用户名',
      type: 'input',
    });
    expect(el.id).toBe('new-input');
  });
});

describe('field-resolver label 兜底', () => {
  it('selector 失效时按原生 label 文本定位 input', () => {
    document.body.innerHTML = `
      <label for="dynamic-1234">用户名</label>
      <input id="dynamic-1234" />
    `;
    const el = resolveFieldElement({
      selector: '#old-selector',
      labelText: '用户名',
      type: 'input',
    });
    expect(el).toBe(document.querySelector('input'));
  });

  it('按 Element Plus form-item label 定位 el-select 容器', () => {
    document.body.innerHTML = `
      <div class="el-form-item">
        <label class="el-form-item__label">部门</label>
        <div class="el-select"><input class="el-input__inner" /></div>
      </div>
    `;
    const el = findElementByLabel('部门', { type: 'select' });
    expect(el).toBe(document.querySelector('.el-select'));
  });

  it('selector 正常时不走 label 兜底', () => {
    document.body.innerHTML = `
      <label for="a">用户名</label>
      <input id="a" />
      <label for="b">邮箱</label>
      <input id="b" />
    `;
    const el = resolveFieldElement({
      selector: '#a',
      labelText: '邮箱',
      type: 'input',
    });
    expect(el.id).toBe('a');
  });
});
