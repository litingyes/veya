import { type IncomingMessage, type ServerResponse } from "node:http";
import {
  type Session,
  type VisualPage,
  type VisualRequest,
} from "@veya/protocol";
import { type LayoutProbe } from "@veya/signals";

export type FallbackHandler = (
  req: IncomingMessage,
  res: ServerResponse,
) => Promise<boolean>;

export type VisualProbeResult =
  | {
      ok: true;
      live: VisualPage;
      reference: VisualPage;
      liveScreenshot: Uint8Array;
      referenceScreenshot: Uint8Array;
    }
  | { ok: false; error: { code: string; message: string } };

export interface HubHost {
  navigate(url: string): Promise<void>;
  resize(width: number, height: number): Promise<void>;
  click(selector: string): Promise<string | null>;
  screenshot(options?: { fullPage?: boolean }): Promise<Uint8Array>;
  probe(viewport: { width: number; height: number }): Promise<LayoutProbe>;
  visual?(request: VisualRequest): Promise<VisualProbeResult>;
}

export interface HubOptions {
  port?: number;
  dataDir?: string;
  contextHistory?: number;
  host?: HubHost;
  hostFor?: (session: Session) => HubHost | undefined;
  fallback?: FallbackHandler;
  allowedOrigins?: string[];
  version?: string;
  logger?: (message: string) => void;
  now?: () => number;
}
