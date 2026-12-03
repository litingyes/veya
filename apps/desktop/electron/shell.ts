import { ipcMain, type BrowserWindow } from "electron";
import { installCli, type CliInstall } from "./cli-install.ts";

export async function createShell(options: {
  packaged: boolean;
  execPath: string;
  resourcesPath: string;
  human: BrowserWindow;
  agent: BrowserWindow;
  log(message: string): void;
}) {
  let cli: CliInstall | null = null;

  if (options.packaged && process.env.VEYA_SKIP_CLI_INSTALL !== "1") {
    try {
      cli = await installCli({
        execPath: options.execPath,
        resourcesPath: options.resourcesPath,
        ...(process.env.SHELL ? { shell: process.env.SHELL } : {}),
        ...(process.env.VEYA_CLI_DIR
          ? { directories: [process.env.VEYA_CLI_DIR] }
          : {}),
        ...(process.env.VEYA_CLI_PROFILE
          ? { profile: process.env.VEYA_CLI_PROFILE }
          : {}),
      });

      options.log(`cli installed: ${cli.path}`);
    } catch (error: unknown) {
      options.log(
        `cli install failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  ipcMain.handle("veya:cli", () => cli);

  ipcMain.handle("veya:open-target", async (_event, value: unknown) => {
    if (typeof value !== "string" || !value) {
      return { ok: false, error: "A URL is required" };
    }

    let url: URL;

    try {
      url = new URL(value);
    } catch {
      return { ok: false, error: "The URL is not valid" };
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return { ok: false, error: "Only http and https URLs are supported" };
    }

    try {
      await Promise.all([
        options.human.loadURL(url.href),
        options.agent.loadURL(url.href),
      ]);

      return { ok: true };
    } catch (error: unknown) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });

  return cli;
}
