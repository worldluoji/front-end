import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { waitFor } from '../src/dom-utils.js';

beforeAll(async () => {
  localStorage.setItem(
    'form_autofill_config_v3',
    JSON.stringify({
      AUTO_FILL_ON_LOAD: false,
      SHOW_FLOATING_BUTTON: false,
      PAGE_CONFIGS: [
        {
          name: '入口测试',
          urlPattern: '/idx',
          profiles: { default: { fields: [] } },
        },
      ],
    })
  );
  window.history.replaceState({}, '', '/idx');
  await import('../src/index.js');
  if (document.readyState === 'loading') {
    document.dispatchEvent(new Event('DOMContentLoaded'));
  }
});

beforeEach(() => {
  document.body.innerHTML = '';
  delete window.__AUTOFILL_CONFIG__;
});

describe('入口装配（index.js）', () => {
  it('config-updated 事件会重建 autoFill，开关切换后可自动填充', async () => {
    localStorage.setItem(
      'form_autofill_config_v3',
      JSON.stringify({
        AUTO_FILL_ON_LOAD: true,
        SHOW_FLOATING_BUTTON: false,
        PAGE_CONFIGS: [
          {
            name: '入口测试',
            urlPattern: '/idx',
            profiles: {
              default: {
                fields: [{ selector: '#idx-input', value: 'ok', type: 'input' }],
              },
            },
          },
        ],
      })
    );
    window.dispatchEvent(new CustomEvent('autofill:config-updated'));

    const input = document.createElement('input');
    input.id = 'idx-input';
    document.body.appendChild(input);
    await waitFor(() => input.value === 'ok', 1000, 20);
    expect(input.value).toBe('ok');
  });

  it('execute-fill 带 detail.config 时临时覆盖，完成后恢复 window.__AUTOFILL_CONFIG__', async () => {
    const prev = { PAGE_CONFIGS: [], marker: 'prev' };
    window.__AUTOFILL_CONFIG__ = prev;

    const input = document.createElement('input');
    input.id = 'temp-input';
    document.body.appendChild(input);

    window.dispatchEvent(
      new CustomEvent('autofill:execute-fill', {
        detail: {
          profile: 'default',
          config: {
            PAGE_CONFIGS: [
              {
                name: '临时',
                urlPattern: '/idx',
                profiles: {
                  default: {
                    fields: [{ selector: '#temp-input', value: 'temp', type: 'input' }],
                  },
                },
              },
            ],
          },
        },
      })
    );

    await waitFor(
      () => input.value === 'temp' && window.__AUTOFILL_CONFIG__ === prev,
      1000,
      20
    );
    expect(input.value).toBe('temp');
    expect(window.__AUTOFILL_CONFIG__).toBe(prev);
  });

  it('连续两次测试填充串行执行，且最终恢复全局配置', async () => {
    const prev = { PAGE_CONFIGS: [], marker: 'sentinel' };
    window.__AUTOFILL_CONFIG__ = prev;
    const a = document.createElement('input');
    a.id = 'temp-a';
    const b = document.createElement('input');
    b.id = 'temp-b';
    document.body.append(a, b);

    const makeConfig = (selector, value) => ({
      PAGE_CONFIGS: [
        {
          name: '临时',
          urlPattern: '/idx',
          profiles: {
            default: {
              fields: [{ selector, value, type: 'input' }],
            },
          },
        },
      ],
    });

    window.dispatchEvent(
      new CustomEvent('autofill:execute-fill', {
        detail: { profile: 'default', config: makeConfig('#temp-a', 'A') },
      })
    );
    window.dispatchEvent(
      new CustomEvent('autofill:execute-fill', {
        detail: { profile: 'default', config: makeConfig('#temp-b', 'B') },
      })
    );

    await waitFor(
      () =>
        a.value === 'A'
        && b.value === 'B'
        && window.__AUTOFILL_CONFIG__ === prev,
      1000,
      20
    );
    expect(a.value).toBe('A');
    expect(b.value).toBe('B');
    expect(window.__AUTOFILL_CONFIG__).toBe(prev);
  });

  it('SHOW_FLOATING_BUTTON=false 时未挂载浮动按钮', () => {
    expect(document.querySelector('[data-autofill-fab]')).toBeNull();
  });
});
