export interface RuntimeOptions {
  sessionId?: string;
  appName?: string;
  framework?: string;
  hubUrl?: string;
  bufferSize?: number;
  traceIdleMs?: number;
  slowRequestMs?: number;
  now?: () => number;
  window?: Window;
}
