import { describe, it, expect, beforeEach } from 'vitest';
import { pickElementFromPage } from '../src/element-picker.js';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('pickElementFromPage', () => {
  it('点击返回目标元素，并拦截 mousedown/click 避免页面先产生副作用', async () => {
    const input = document.createElement('input');
    document.body.appendChild(input);

    let pageMouseDown = 0;
    let pageClick = 0;
    input.addEventListener('mousedown', () => {
      pageMouseDown += 1;
    });
    input.addEventListener('click', () => {
      pageClick += 1;
    });

    const promise = pickElementFromPage();
    expect(document.querySelector('[data-autofill-picker]')).not.toBeNull();

    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    input.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    expect(pageMouseDown).toBe(0);

    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    input.dispatchEvent(click);
    const picked = await promise;
    expect(picked).toBe(input);
    expect(pageClick).toBe(0);
    expect(click.defaultPrevented).toBe(true);
    expect(document.querySelector('[data-autofill-picker]')).toBeNull();
  });

  it('按 Esc 取消并返回 null', async () => {
    const promise = pickElementFromPage();
    const ev = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(ev);
    await expect(promise).resolves.toBeNull();
    expect(document.querySelector('[data-autofill-picker]')).toBeNull();
  });
});
