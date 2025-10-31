import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { HealthCheckDisplay } from '~/components/HealthCheckDisplay';

describe('HealthCheckDisplay (browser)', () => {
  it('renders title and button, calls onCheck', async () => {
    const onCheck = vi.fn();
    await render(
      <HealthCheckDisplay
        title="LLM Health"
        health={null}
        busy={false}
        onCheck={onCheck}
        buttonLabel="Check"
      />,
    );

    const button = document.querySelector('button');
    expect(button?.textContent).toContain('Check');
    button?.click();
    expect(onCheck).toHaveBeenCalled();
  });

  it('renders ok health with models', async () => {
    await render(
      <HealthCheckDisplay
        title="LLM Health"
        busy={false}
        onCheck={() => {}}
        buttonLabel="Check"
        health={{
          ok: true,
          version: '1.0.0',
          models: [{ model: 'llama', details: { context_length: 1000 } }],
        }}
        defaultModel="llama"
      />,
    );
    expect(document.body.textContent).toContain('Connected');
    expect(document.body.textContent).toContain('llama');
  });
});
