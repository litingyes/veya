import { app, BrowserWindow } from "electron";
import { appendFile } from "node:fs/promises";
import path from "node:path";
import { createCdpClient } from "@veya/cdp";
import { createHub, serveHub } from "@veya/hub";
import { createHubOperations, createMcpHandler } from "@veya/mcp";
import { createCdpTarget } from "./cdp-target.ts";
import { createHost } from "./host.ts";
import { createVisualGate, createVisualProbe } from "./visual.ts";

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
const agentTarget = process.env.VEYA_AGENT_TARGET || target;

function wireWindow(window: BrowserWindow, label: string) {
  window.webContents.on("did-fail-load", (_event, code, description, url) => {
    process.stdout.write(
      `veya:load-failed ${label} ${code} ${description} ${url}\n`,
    );
  });

  window.webContents.on("did-finish-load", () => {
    process.stdout.write(`veya:load-finished ${label}\n`);
  });
}

function attachCdp(cdp: ReturnType<typeof createCdpClient>, label: string) {
  void cdp
    .enable()
    .then(() => {
      process.stdout.write(`veya:cdp-ready ${label}\n`);

      return undefined;
    })
    .catch((error: unknown) => {
      process.stdout.write(
        `veya:cdp-unavailable ${label} ${error instanceof Error ? error.message : String(error)}\n`,
      );

      return undefined;
    });
}

function log(message: string) {
  process.stdout.write(`veya:hub ${message}\n`);
}

function originOf(url: string | undefined) {
  if (!url) {
    return undefined;
  }

  const parsed = new URL(url);

  return parsed.protocol === "http:" || parsed.protocol === "https:"
    ? parsed.origin
    : undefined;
}

async function bootstrap() {
  const preloadPath = path.join(app.getAppPath(), "dist-electron/preload.mjs");

  const renderer =
    process.env.VITE_DEV_SERVER_URL ?? process.env.VEYA_RENDERER_URL;

  const rendererOrigin = originOf(renderer);

  const createProductWindow = (title: string, agent: boolean) =>
    new BrowserWindow({
      width: 1440,
      height: 900,
      show: !headless,
      title,
      webPreferences: {
        preload: preloadPath,
        backgroundThrottling: false,
        ...(agent
          ? {
              partition: "persist:veya-agent",
              additionalArguments: ["--veya-window=agent"],
            }
          : {}),
      },
    });

  const human = createProductWindow("Veya — product", false);
  const agent = createProductWindow("Veya — agent", true);

  const consoleWindow = new BrowserWindow({
    width: 1280,
    height: 900,
    show: !headless,
    title: "Veya — console",
    webPreferences: {
      preload: preloadPath,
    },
  });

  const reference = new BrowserWindow({
    width: 1440,
    height: 900,
    show: false,
    title: "Veya — reference",
    webPreferences: {
      preload: preloadPath,
      backgroundThrottling: false,
      partition: "veya-reference",
      additionalArguments: ["--veya-window=reference"],
    },
  });

  const humanCdp = createCdpClient(createCdpTarget(human.webContents));
  const agentCdp = createCdpClient(createCdpTarget(agent.webContents));
  const referenceCdp = createCdpClient(createCdpTarget(reference.webContents));
  const gate = createVisualGate();

  const humanVisual = createVisualProbe({
    product: human,
    cdp: humanCdp,
    reference,
    referenceCdp,
    gate,
  });

  const agentVisual = createVisualProbe({
    product: agent,
    cdp: agentCdp,
    reference,
    referenceCdp,
    gate,
  });

  const humanHost = createHost({
    product: human,
    cdp: humanCdp,
    visual: humanVisual,
  });

  const agentHost = createHost({
    product: agent,
    cdp: agentCdp,
    visual: agentVisual,
  });

  const visible = [human, agent, consoleWindow];

  const closeReference = () => {
    if (visible.every((window) => window.isDestroyed())) {
      reference.destroy();
    }
  };

  for (const window of visible) {
    window.on("closed", closeReference);
  }

  const hub = createHub({
    logger: log,
    hostFor: (session) => (session.mode === "human" ? humanHost : agentHost),
  });

  const operations = createHubOperations({
    services: hub.services,
    baseUrl: `http://127.0.0.1:${port}`,
  });

  const served = await serveHub(hub, {
    port,
    logger: log,
    fallback: createMcpHandler(operations),
    ...(rendererOrigin ? { allowedOrigins: [rendererOrigin] } : {}),
  });

  wireWindow(human, "human");

  wireWindow(agent, "agent");

  wireWindow(reference, "reference");

  const loadProduct = async (
    window: BrowserWindow,
    label: string,
    url: string,
  ) => {
    let settled = false;

    const load = async (attempt: number): Promise<void> => {
      try {
        await window.loadURL(url);

        if (settled) {
          return;
        }

        settled = true;

        process.stdout.write(`veya:loaded ${label} ${url}\n`);

        if (label === "human") {
          attachCdp(humanCdp, "human");
        } else {
          attachCdp(agentCdp, "agent");
        }

        const probe: unknown = await window.webContents
          .executeJavaScript(
            "JSON.stringify({ title: document.title, url: location.href, veya: typeof globalThis.__veya, window: globalThis.veyaWindow?.kind ?? null, readyState: document.readyState })",
          )
          .catch(() => "null");

        process.stdout.write(`veya:page ${label} ${String(probe)}\n`);

        return;
      } catch {
        if (attempt === 1 || attempt % 10 === 0) {
          process.stdout.write(
            `veya:load-waiting ${label} ${url} — start the app under development, for example \`pnpm dev:demo\`\n`,
          );
        }

        await new Promise((resolve) => setTimeout(resolve, 1_000));

        return load(attempt + 1);
      }
    };

    void load(1);
  };

  attachCdp(humanCdp, "human");

  attachCdp(agentCdp, "agent");

  attachCdp(referenceCdp, "reference");

  void loadProduct(human, "human", target);

  void loadProduct(agent, "agent", agentTarget);

  const waitForSessions = async (
    deadline = Date.now() + 20_000,
  ): Promise<void> => {
    const live = hub.services
      .sessions()
      .filter((session) => session.runtime && session.replacedBy === null);

    const humanReady = live.some((session) => session.mode === "human");
    const agentReady = live.some((session) => session.mode === "agent");

    if (humanReady && agentReady) {
      return;
    }

    if (Date.now() > deadline) {
      process.stdout.write(
        `veya:sessions-timeout human=${humanReady} agent=${agentReady}\n`,
      );

      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 100));

    return waitForSessions(deadline);
  };

  if (process.env.VEYA_WAIT_FOR_SESSION === "1") {
    await waitForSessions();
  }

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
