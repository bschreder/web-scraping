import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { TextInput } from '~/components/forms/TextInput';

describe('TextInput (browser)', () => {
  it('associates label and input and calls onChange', async () => {
    const onChange = vi.fn();
    await render(
      <TextInput
        label="Email"
        value=""
        onChange={onChange}
        type="email"
        placeholder="user@example.com"
      />,
    );

    const input = page.getByRole('textbox', { name: 'Email' });
    await expect.element(input).toBeInTheDocument();

    await userEvent.fill(input, 'user@example.com');

    expect(onChange).toHaveBeenCalledWith('user@example.com');
  });
});
