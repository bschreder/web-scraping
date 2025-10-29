import type { ChangeEvent } from 'react';

export type TextInputProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  type?: 'text' | 'url' | 'email';
  description?: string;
  id?: string;
};

/**
 * Reusable text input component with label and optional description.
 * Automatically generates unique IDs for proper label-input association.
 *
 * @param props - Text input configuration
 * @returns Rendered text input field
 */
export function TextInput({
  label,
  value,
  onChange,
  placeholder,
  required = false,
  type = 'text',
  description,
  id,
}: TextInputProps) {
  // Generate unique ID from label if not provided
  const inputId = id || `input-${label.toLowerCase().replace(/\s+/g, '-').replace(/[()]/g, '')}`;
  const descriptionId = description ? `${inputId}-description` : undefined;

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
  };

  return (
    <div id={`${inputId}-container`}>
      <label htmlFor={inputId} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={inputId}
        className="mt-1 w-full rounded border p-2"
        required={required}
        type={type}
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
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
