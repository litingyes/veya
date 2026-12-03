import { type IncomingMessage, type ServerResponse } from "node:http";
import { type Session } from "@veya/protocol";
import { type LayoutProbe } from "@veya/signals";

export type FallbackHandler = (
  req: IncomingMessage,
  res: ServerResponse,
) => Promise<boolean>;

export interface HubHost {
  navigate(url: string): Promise<void>;
  resize(width: number, height: number): Promise<void>;
  click(selector: string): Promise<boolean>;
  screenshot(options?: { fullPage?: boolean }): Promise<Uint8Array>;
  probe(viewport: { width: number; height: number }): Promise<LayoutProbe>;
}

export interface HubOptions {
  port?: number;
  dataDir?: string;
  contextHistory?: number;
  host?: HubHost;
  hostFor?: (session: Session) => HubHost | undefined;
  fallback?: FallbackHandler;
  allowedOrigins?: string[];
  logger?: (message: string) => void;
  now?: () => number;
}
