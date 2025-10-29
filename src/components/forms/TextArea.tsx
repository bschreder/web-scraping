import type { ChangeEvent } from 'react';

export type TextAreaProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  rows?: number;
  description?: string;
  id?: string;
};

/**
 * Reusable textarea component with label and optional description.
 * Automatically generates unique IDs for proper label-textarea association.
 *
 * @param props - Textarea configuration
 * @returns Rendered textarea field
 */
export function TextArea({
  label,
  value,
  onChange,
  placeholder,
  required = false,
  rows = 3,
  description,
  id,
}: TextAreaProps) {
  // Generate unique ID from label if not provided
  const textareaId =
    id || `textarea-${label.toLowerCase().replace(/\s+/g, '-').replace(/[()]/g, '')}`;
  const descriptionId = description ? `${textareaId}-description` : undefined;

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
  };

  return (
    <div id={`${textareaId}-container`}>
      <label htmlFor={textareaId} className="block text-sm font-medium">
        {label}
      </label>
      <textarea
        id={textareaId}
        className="mt-1 w-full rounded border p-2"
        rows={rows}
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
        required={required}
        aria-describedby={descriptionId}
        aria-required={required}
      />
      {description && (
        <p id={descriptionId} className="mt-1 text-xs text-gray-500">
          {description}
        </p>
      )}
    </div>
  );
}
