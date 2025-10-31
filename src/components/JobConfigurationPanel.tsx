import { NumberInput } from '~/components/forms/NumberInput';

export type JobConfigurationPanelProps = {
  maxDepth: number;
  setMaxDepth: (value: number) => void;
  maxRequests: number;
  setMaxRequests: (value: number) => void;
  maxRetries: number;
  setMaxRetries: (value: number) => void;
  timeoutMs: number;
  setTimeoutMs: (value: number) => void;
};

/**
 * Job configuration panel for multi-step job settings.
 * @param props - Job configuration state and setters
 * @returns JSX.Element
 */
export function JobConfigurationPanel({
  maxDepth,
  setMaxDepth,
  maxRequests,
  setMaxRequests,
  maxRetries,
  setMaxRetries,
  timeoutMs,
  setTimeoutMs,
}: JobConfigurationPanelProps) {
  return (
    <section className="rounded border border-gray-200 bg-gray-50 p-4 shadow-sm">
      <h3 className="mb-4 text-lg font-semibold">Job Configuration</h3>
      <div className="space-y-4">
        <NumberInput label="Max Depth" value={maxDepth} onChange={setMaxDepth} min={1} max={10} />
        <NumberInput
          label="Max Requests"
          value={maxRequests}
          onChange={setMaxRequests}
          min={1}
          max={100}
        />
        <NumberInput
          label="Max Retries"
          value={maxRetries}
          onChange={setMaxRetries}
          min={0}
          max={10}
        />
        <NumberInput
          label="Timeout (ms)"
          value={timeoutMs}
          onChange={setTimeoutMs}
          min={1000}
          max={300000}
        />
      </div>
    </section>
  );
}
