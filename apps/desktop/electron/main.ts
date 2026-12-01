import { app, BrowserWindow } from "electron";
import { appendFile } from "node:fs/promises";
import path from "node:path";
import { createCdpClient } from "@veya/cdp";
import { createHub, serveHub } from "@veya/hub";
import { createHubOperations, createMcpHandler } from "@veya/mcp";
import { createCdpTarget } from "./cdp-target.ts";
import { createHost } from "./host.ts";

process.stdout.write(
  `veya:boot node=${process.version} electron=${process.versions.electron ?? "none"}\n`,
);

app.disableHardwareAcceleration();

app.setPath(
  "userData",
  path.resolve(app.getAppPath(), "../..", ".cache/electron-user-data"),
);

if (process.env.VEYA_HEADLESS === "1") {
  app.commandLine.appendSwitch("no-sandbox");

  app.commandLine.appendSwitch("disable-gpu");
}

const port = Number(process.env.VEYA_HUB_PORT ?? 7317);
const headless = process.env.VEYA_HEADLESS === "1";
const target = process.env.VEYA_TARGET ?? "http://127.0.0.1:5173";

async function bootstrap() {
  const product = new BrowserWindow({
    width: 1440,
    height: 900,
    show: !headless,
    title: "Veya — product",
    webPreferences: {
      preload: path.join(app.getAppPath(), "dist-electron/preload.mjs"),
      backgroundThrottling: false,
    },
  });

  const consoleWindow = new BrowserWindow({
    width: 1280,
    height: 900,
    show: !headless,
    title: "Veya — console",
    webPreferences: {
      preload: path.join(app.getAppPath(), "dist-electron/preload.mjs"),
    },
  });

  const cdp = createCdpClient(createCdpTarget(product.webContents));
  const host = createHost({ product, cdp });
  const hub = createHub({ host });

  const operations = createHubOperations({
    services: hub.services,
    baseUrl: `http://127.0.0.1:${port}`,
  });

  const served = await serveHub(hub, {
    port,
    host,
    fallback: createMcpHandler(operations),
  });

  const attachCdp = () => {
    void cdp
      .enable()
      .then(() => {
        process.stdout.write("veya:cdp-ready\n");

        return undefined;
      })
      .catch((error: unknown) => {
        process.stdout.write(
          `veya:cdp-unavailable ${error instanceof Error ? error.message : String(error)}\n`,
        );

        return undefined;
      });
  };

  attachCdp();

  product.webContents.on("did-fail-load", (_event, code, description, url) => {
    process.stdout.write(`veya:load-failed ${code} ${description} ${url}\n`);
  });

  product.webContents.on("did-finish-load", () => {
    process.stdout.write("veya:load-finished\n");
  });

  let settled = false;

  const loadProduct = async (attempt: number): Promise<void> => {
    try {
      await product.loadURL(target);

      if (settled) {
        return;
      }

      settled = true;

      process.stdout.write(`veya:loaded ${target}\n`);

      attachCdp();

      const probe: unknown = await product.webContents
        .executeJavaScript(
          "JSON.stringify({ title: document.title, url: location.href, veya: typeof globalThis.__veya, readyState: document.readyState })",
        )
        .catch(() => "null");

      process.stdout.write(`veya:page ${String(probe)}\n`);

      return;
    } catch {
      if (attempt === 1 || attempt % 10 === 0) {
        process.stdout.write(
          `veya:load-waiting ${target} — start the app under development, for example \`pnpm dev:demo\`\n`,
        );
      }

      await new Promise((resolve) => setTimeout(resolve, 1_000));

      return loadProduct(attempt + 1);
    }
  };

  void loadProduct(1);

  const waitForRuntime = async (): Promise<void> => {
    const deadline = Date.now() + 20_000;

    const live = hub.services
      .sessions()
      .some((session) => session.runtime && session.replacedBy === null);

    if (live || Date.now() > deadline) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 100));

    return waitForRuntime();
  };

  if (process.env.VEYA_WAIT_FOR_SESSION === "1") {
    await waitForRuntime();
  }

  const renderer =
    process.env.VITE_DEV_SERVER_URL ?? process.env.VEYA_RENDERER_URL;

  if (renderer) {
    await consoleWindow.loadURL(renderer);
  } else {
    await consoleWindow.loadFile(
      path.join(import.meta.dirname, "../dist/index.html"),
    );
  }

  const ready = `veya:ready ${JSON.stringify({ hub: served.url, mcp: `${served.url}/mcp` })}\n`;

  process.stdout.write(ready);

  if (process.env.VEYA_READY_FILE) {
    await appendFile(process.env.VEYA_READY_FILE, ready, "utf8");
  }
}

app
  .whenReady()
  .then(bootstrap)
  .catch((error: unknown) => {
    process.stderr.write(
      `veya:error ${error instanceof Error ? error.message : String(error)}\n`,
    );

    app.quit();
  });
