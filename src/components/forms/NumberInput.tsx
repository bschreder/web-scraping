import type { ChangeEvent } from 'react';

export type NumberInputProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  description?: string;
};

/**
 * Reusable number input component with label and optional description.
 *
 * @param props - Number input configuration
 * @returns Rendered number input field
 */
export function NumberInput({
  label,
  value,
  onChange,
  min,
  max,
  step,
  description,
}: NumberInputProps) {
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    onChange(Number(e.target.value));
  };

  const id = `number-input-${label.toLowerCase().replace(/\s+/g, '-')}`;

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        className="mt-1 w-full rounded border p-2"
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={handleChange}
      />
      {description && <p className="mt-1 text-xs text-gray-500">{description}</p>}
    </div>
  );
}
