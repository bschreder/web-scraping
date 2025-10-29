export type ChunkConfigDisplayProps = {
  chunkPercentage: number;
  setChunkPercentage: (value: number) => void;
  maxChunkSize: number;
  configuredContextLength?: number;
  actualContextLength?: number;
};

/**
 * Calculate the effective chunk size based on context window and configuration.
 *
 * @param contextLength - The LLM's context window size in tokens
 * @param percentage - Chunk percentage (0-1)
 * @param maxChunk - Maximum chunk size cap in tokens
 * @returns The calculated chunk size in tokens
 */
function calculateEffectiveChunkSize(
  contextLength: number,
  percentage: number,
  maxChunk: number,
): number {
  const calculated = Math.floor(contextLength * percentage);
  return Math.min(calculated, maxChunk);
}

/**
 * Display and configure content chunking parameters.
 *
 * @param props - Chunk configuration state
 * @returns Rendered chunk config section
 */
export function ChunkConfigDisplay({
  chunkPercentage,
  setChunkPercentage,
  maxChunkSize,
  configuredContextLength,
  actualContextLength,
}: ChunkConfigDisplayProps) {
  return (
    <section className="space-y-3 rounded-lg border border-gray-200 bg-white p-4">
      <h2 className="text-lg font-semibold">Content Chunking Configuration</h2>
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <span className="font-medium">Chunk Size Percentage:</span>
          <span className="ml-2 font-mono">{(chunkPercentage * 100).toFixed(0)}%</span>
        </div>
        <div>
          <span className="font-medium">Max Chunk Size:</span>
          <span className="ml-2 font-mono">{maxChunkSize.toLocaleString()} tokens</span>
        </div>
        {configuredContextLength && (
          <div>
            <span className="font-medium">Configured Context Length:</span>
            <span className="ml-2 font-mono">
              {configuredContextLength.toLocaleString()} tokens
            </span>
          </div>
        )}
        {actualContextLength && (
          <>
            <div>
              <span className="font-medium">Actual Model Context:</span>
              <span className="ml-2 font-mono">{actualContextLength.toLocaleString()} tokens</span>
            </div>
            <div className="col-span-2">
              <span className="font-medium">Effective Chunk Size:</span>
              <span className="ml-2 font-mono text-emerald-600">
                {calculateEffectiveChunkSize(
                  actualContextLength,
                  chunkPercentage,
                  maxChunkSize,
                ).toLocaleString()}{' '}
                tokens
              </span>
              <span className="ml-2 text-xs text-gray-500">
                (min of {Math.floor(actualContextLength * chunkPercentage).toLocaleString()} and{' '}
                {maxChunkSize.toLocaleString()})
              </span>
            </div>
          </>
        )}
      </div>
      <div className="pt-2">
        <label htmlFor="chunk-percentage" className="block text-sm font-medium">
          Adjust Chunk Percentage (Config Only - Not Applied)
        </label>
        <input
          id="chunk-percentage"
          type="range"
          min="10"
          max="100"
          step="5"
          value={chunkPercentage * 100}
          onChange={(e) => setChunkPercentage(Number(e.target.value) / 100)}
          className="mt-1 w-full"
        />
        <p className="mt-1 text-xs text-gray-500">
          This slider shows how changing CHUNK_SIZE_PERCENTAGE affects chunk size.
        </p>
      </div>
    </section>
  );
}
