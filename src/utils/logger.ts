import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import pino from 'pino';

/**
 * Format the current date/time as YYYYMMDD_HHMMSS
 *
 * @returns Formatted timestamp string
 */
function getLogFileTimestamp(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}_${hh}${min}${ss}`;
}

/**
 * Ensure the log directory exists
 *
 * @param logDir - Path to the log directory
 */
async function ensureLogDir(logDir: string): Promise<void> {
  try {
    await mkdir(logDir, { recursive: true });
  } catch (err) {
    // Ignore if directory already exists
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') {
      console.error('Failed to create log directory:', err);
    }
  }
}

// Determine log file path
const logDir = process.env.LOG_DIR ?? join(process.cwd(), 'log');
const logFileName = `log_${getLogFileTimestamp()}.json`;
const logFilePath = join(logDir, logFileName);

// Ensure log directory exists (async, but we don't await here to avoid blocking)
ensureLogDir(logDir).catch((err) => console.error('Failed to ensure log directory:', err));

/**
 * Shared logger instance that writes to both console and file.
 * - LOG_LEVEL controls level (default: info)
 * - LOG_PRETTY=true enables pino-pretty transport for console output
 * - LOG_DIR overrides the log directory (default: ./log)
 * - File format: log_YYYYMMDD_HHMMSS.json
 */
export const logger = pino(
  {
    level: process.env.LOG_LEVEL ?? 'info',
  },
  pino.multistream([
    // Console stream with optional pretty formatting
    {
      level: process.env.LOG_LEVEL ?? 'info',
      stream:
        process.env.LOG_PRETTY === 'true'
          ? pino.transport({
              target: 'pino-pretty',
              options: {
                colorize: true,
                translateTime: 'SYS:standard',
                ignore: 'pid,hostname',
              },
            })
          : process.stdout,
    },
    // File stream (always JSON format)
    {
      level: process.env.LOG_LEVEL ?? 'info',
      stream: pino.destination({
        dest: logFilePath,
        sync: false, // Async writes for better performance
        mkdir: true,
      }),
    },
  ]),
);

// Log the file path on startup
logger.info({ logFile: logFilePath }, 'Logger initialized');
