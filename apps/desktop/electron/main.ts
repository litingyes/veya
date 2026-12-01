import { app, BrowserWindow } from "electron";
import path from "node:path";
import { createCdpClient } from "@veya/cdp";
import { createHub, serveHub } from "@veya/hub";
import { createHubOperations, createMcpHandler } from "@veya/mcp";
import { createCdpTarget } from "./cdp-target.ts";
import { createHost } from "./host.ts";

const port = Number(process.env.VEYA_HUB_PORT ?? 7317);
const headless = process.env.VEYA_HEADLESS === "1";
const target = process.env.VEYA_TARGET ?? "http://127.0.0.1:5173";

async function bootstrap() {
  const product = new BrowserWindow({
    width: 1440,
    height: 900,
    show: !headless,
    title: "Veya — product",
    webPreferences: { backgroundThrottling: false },
  });

  const consoleWindow = new BrowserWindow({
    width: 1280,
    height: 900,
    show: !headless,
    title: "Veya — console",
  });

  const cdp = createCdpClient(createCdpTarget(product.webContents));

  await cdp.enable();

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

  await product.loadURL(target);

  const deadline = Date.now() + 8_000;

  const waitForRuntime = async (): Promise<void> => {
    const live = hub.services
      .sessions()
      .some((session) => session.runtime && session.replacedBy === null);

    if (live || Date.now() > deadline) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 50));

    return waitForRuntime();
  };

  await waitForRuntime();

  const renderer = process.env.VEYA_RENDERER_URL;

  if (renderer) {
    await consoleWindow.loadURL(renderer);
  } else {
    await consoleWindow.loadFile(
      path.join(import.meta.dirname, "../dist/index.html"),
    );
  }

  process.stdout.write(
    `veya:ready ${JSON.stringify({ hub: served.url, mcp: `${served.url}/mcp` })}\n`,
  );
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
