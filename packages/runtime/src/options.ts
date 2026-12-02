import { type Session } from "@veya/protocol";

export interface RuntimeOptions {
  sessionId?: string;
  appName?: string;
  framework?: string;
  hubUrl?: string;
  mode?: Session["mode"];
  bufferSize?: number;
  traceIdleMs?: number;
  slowRequestMs?: number;
  now?: () => number;
  window?: Window;
}
