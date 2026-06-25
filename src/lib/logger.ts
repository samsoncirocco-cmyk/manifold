// Structured request logger
// Adapted from TatT pattern

type LogLevel = 'info' | 'warn' | 'error';

interface LogEntry {
  level: LogLevel;
  event: string;
  data?: Record<string, unknown>;
  error?: string;
  timestamp: string;
}

function log(entry: LogEntry) {
  const prefix = `[BuildForge] ${entry.event}`;
  const dataStr = entry.data ? ` ${JSON.stringify(entry.data)}` : '';
  const errorStr = entry.error ? ` ERROR: ${entry.error}` : '';

  if (entry.level === 'error') {
    console.error(`${prefix}${dataStr}${errorStr}`);
  } else if (entry.level === 'warn') {
    console.warn(`${prefix}${dataStr}${errorStr}`);
  } else {
    console.log(`${prefix}${dataStr}`);
  }
}

export function createRequestLogger(service: string) {
  return {
    start(event: string, data?: Record<string, unknown>) {
      log({ level: 'info', event: `${service}.${event}`, data, timestamp: new Date().toISOString() });
    },
    complete(event: string, data?: Record<string, unknown>) {
      log({ level: 'info', event: `${service}.${event}`, data, timestamp: new Date().toISOString() });
    },
    error(event: string, error: unknown, data?: Record<string, unknown>) {
      const message = error instanceof Error ? error.message : String(error);
      log({ level: 'error', event: `${service}.${event}`, data, error: message, timestamp: new Date().toISOString() });
    },
  };
}
