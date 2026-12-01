import { type LayoutProbe } from "@veya/signals";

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
  host?: HubHost;
  logger?: (message: string) => void;
  now?: () => number;
}
