import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { TextArea } from '~/components/forms/TextArea';

describe('TextArea (browser)', () => {
  it('associates label with textarea and calls onChange', async () => {
    const onChange = vi.fn();
    await render(
      <TextArea
        label="Bio"
        value=""
        onChange={onChange}
        placeholder="Tell us about yourself"
        rows={4}
      />,
    );

    const label = page.getByText('Bio');
    await expect.element(label).toBeInTheDocument();

    const textarea = page.getByLabelText('Bio');
    await userEvent.fill(textarea, 'This is my bio');

    expect(onChange).toHaveBeenCalledWith('This is my bio');
  });

  it('renders with description and required attributes', async () => {
    const onChange = vi.fn();
    await render(
      <TextArea
        label="Comments"
        value=""
        onChange={onChange}
        description="Please provide detailed feedback"
        required={true}
      />,
    );

    const description = page.getByText('Please provide detailed feedback');
    await expect.element(description).toBeInTheDocument();

    const textarea = page.getByLabelText('Comments');
    const element = await textarea.element();
    expect(element.getAttribute('required')).not.toBeNull();
    expect(element.getAttribute('aria-required')).toBe('true');
  });
});
