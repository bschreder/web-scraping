import { NumberInput } from '~/components/forms/NumberInput';

export type ConfigurationPanelProps = {
  timeoutMs: number;
  setTimeoutMs: (value: number) => void;
  retries: number;
  setRetries: (value: number) => void;
  backoffMs: number;
  setBackoffMs: (value: number) => void;
};

/**
 * Floating configuration panel for scraping parameters.
 * Positioned on the right side of the page.
 *
 * @param props - Configuration values and setters
 * @returns Rendered configuration panel
 */
export function ConfigurationPanel({
  timeoutMs,
  setTimeoutMs,
  retries,
  setRetries,
  backoffMs,
  setBackoffMs,
}: ConfigurationPanelProps) {
  return (
    <aside className="space-y-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
      <h3 className="text-lg font-semibold">Configuration</h3>
      <NumberInput
        label="Timeout (ms)"
        value={timeoutMs}
        onChange={setTimeoutMs}
        min={1000}
        max={120000}
      />
      <NumberInput label="Retries" value={retries} onChange={setRetries} min={0} max={5} />
      <NumberInput
        label="Backoff (ms)"
        value={backoffMs}
        onChange={setBackoffMs}
        min={100}
        max={10000}
      />
    </aside>
  );
}
