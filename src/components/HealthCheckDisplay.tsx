export type Health = {
  ok: boolean;
  version?: string;
  models?: Array<ModelDetails>;
  error?: string;
  code?: string;
  detail?: string;
};

export type ModelDetails = {
  model: string;
  modified_at?: string;
  details?: {
    context_length?: number;
    [key: string]: unknown;
  };
};

export type HealthCheckDisplayProps = {
  title: string;
  health: Health | null;
  busy: boolean;
  onCheck: () => void;
  buttonLabel: string;
  buttonColor?: 'blue' | 'emerald';
  defaultModel?: string;
};

/**
 * Display health check status for services (scraper, LLM).
 *
 * @param props - Health check configuration and state
 * @returns Rendered health check section
 */
export function HealthCheckDisplay({
  title,
  health,
  busy,
  onCheck,
  buttonLabel,
  buttonColor = 'blue',
  defaultModel,
}: HealthCheckDisplayProps) {
  const buttonClass = `rounded bg-${buttonColor}-600 px-4 py-2 text-white disabled:opacity-50`;

  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      <button type="button" onClick={onCheck} disabled={busy} className={buttonClass}>
        {busy ? 'Checking…' : buttonLabel}
      </button>
      {health && (
        <div className="mt-2 space-y-2">
          {health.ok ? (
            <div className="rounded border border-emerald-200 bg-emerald-50 p-3">
              <div className="font-semibold text-emerald-800">✓ {title} Connected</div>
              {health.version && (
                <div className="mt-1 text-sm text-emerald-700">Version: {health.version}</div>
              )}
              {health.models && health.models.length > 0 && (
                <div className="mt-2 space-y-2 text-sm">
                  <div className="font-medium text-emerald-800">Models</div>
                  <ul className="divide-y divide-emerald-200 rounded border border-emerald-200 bg-white/40">
                    {health.models.map((m, idx) => {
                      const isDefault = defaultModel && m.model === defaultModel;
                      const ctx = m.details?.context_length;
                      return (
                        <li key={m.model + (m.modified_at ?? String(idx))} className="p-2">
                          <div className="font-medium text-emerald-900">
                            {isDefault && (
                              <span title="Default model" className="mr-1">
                                *
                              </span>
                            )}
                            {m.model}
                            {typeof ctx === 'number' && (
                              <span className="ml-2 font-normal text-emerald-700">
                                ({ctx.toLocaleString()} tokens)
                              </span>
                            )}
                          </div>
                          {m.modified_at && (
                            <div className="text-xs text-emerald-600">
                              Modified: {new Date(m.modified_at).toLocaleString()}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded border border-red-200 bg-red-50 p-3">
              <div className="font-semibold text-red-800">✗ {title} Error</div>
              {health.error && <div className="mt-1 text-sm text-red-700">{health.error}</div>}
              {health.code && <div className="mt-1 text-xs text-red-600">Code: {health.code}</div>}
              {health.detail && <div className="mt-1 text-xs text-red-600">{health.detail}</div>}
            </div>
          )}
          <details className="mt-2">
            <summary className="cursor-pointer text-sm text-gray-600 hover:text-gray-800">
              Show raw JSON
            </summary>
            <pre className="mt-2 overflow-auto rounded border bg-gray-50 p-3 text-xs">
              {JSON.stringify(health, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </section>
  );
}
