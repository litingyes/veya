import { app, BrowserWindow } from "electron";
import { randomUUID } from "node:crypto";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { readFileSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { createCdpClient } from "@veya/cdp";
import { PROTOCOL_VERSION } from "@veya/protocol";
import { createHub, serveHub, type HubServices } from "@veya/hub";
import { createHubOperations, createMcpHandler } from "@veya/mcp";
import { createCdpTarget } from "./cdp-target.ts";
import { createShell } from "./shell.ts";
import { createHost } from "./host.ts";
import { createPageRecorder, type PageSink } from "./recorder.ts";
import { createVisualGate, createVisualProbe } from "./visual.ts";

app.setName("Veya");

process.stdout.write(
  `veya:boot node=${process.version} electron=${process.versions.electron ?? "none"}\n`,
);

app.disableHardwareAcceleration();

if (process.env.VEYA_USER_DATA) {
  app.setPath("userData", process.env.VEYA_USER_DATA);
} else if (app.isPackaged) {
  app.setPath("userData", path.join(app.getPath("appData"), "Veya"));
} else {
  app.setPath(
    "userData",
    path.resolve(app.getAppPath(), "../..", ".cache/electron-user-data"),
  );
}

function argument(name: string) {
  const prefix = `--${name}=`;

  return process.argv
    .find((value) => value.startsWith(prefix))
    ?.slice(prefix.length);
}

if (process.env.VEYA_HEADLESS === "1") {
  app.commandLine.appendSwitch("no-sandbox");

  app.commandLine.appendSwitch("disable-gpu");
}

const port = Number(process.env.VEYA_HUB_PORT ?? 7317);
const headless = process.env.VEYA_HEADLESS === "1";

const target =
  argument("target") ??
  process.env.VEYA_TARGET ??
  (app.isPackaged ? "about:blank" : "http://127.0.0.1:5173");

const agentTarget = process.env.VEYA_AGENT_TARGET || target;
const humanId = `ses_${randomUUID()}`;
const agentId = `ses_${randomUUID()}`;

const runtimeFile =
  process.env.VEYA_RUNTIME_FILE ??
  path.join(homedir(), ".veya", "runtime.json");

process.on("exit", () => {
  try {
    const current: unknown = JSON.parse(readFileSync(runtimeFile, "utf8"));

    const pid =
      typeof current === "object" && current !== null
        ? Object.fromEntries(Object.entries(current)).pid
        : null;

    if (pid === process.pid) {
      unlinkSync(runtimeFile);
    }
  } catch {
    return;
  }
});

function wireWindow(
  window: BrowserWindow,
  label: string,
  sessionId: string | null,
  services: HubServices,
) {
  window.webContents.on("did-fail-load", (_event, code, description, url) => {
    process.stdout.write(
      `veya:load-failed ${label} ${code} ${description} ${url}\n`,
    );

    if (!sessionId) {
      return;
    }

    services.pageEvent(sessionId, {
      type: "navigation.failed",
      payload: { url, code, description },
    });

    services.updatePage(sessionId, {
      reason: `The page failed to load (${code}).`,
    });
  });

  window.webContents.on("did-finish-load", () => {
    process.stdout.write(`veya:load-finished ${label}\n`);
  });
}

async function enableCdp(
  cdp: ReturnType<typeof createCdpClient>,
  label: string,
) {
  try {
    await cdp.enableBase();

    process.stdout.write(`veya:cdp-ready ${label}\n`);
  } catch (error: unknown) {
    process.stdout.write(
      `veya:cdp-unavailable ${label} ${error instanceof Error ? error.message : String(error)}\n`,
    );
  }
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
        additionalArguments: [
          `--veya-window=${agent ? "agent" : "human"}`,
          `--veya-session=${agent ? agentId : humanId}`,
        ],
        ...(agent ? { partition: "persist:veya-agent" } : {}),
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

  const humanRecorder = createPageRecorder({ cdp: humanCdp });

  const agentRecorder = createPageRecorder({ cdp: agentCdp });

  const humanHost = createHost({
    product: human,
    cdp: humanCdp,
    visual: humanVisual,
    trace: () => humanRecorder.beginTrace(),
  });

  const agentHost = createHost({
    product: agent,
    cdp: agentCdp,
    visual: agentVisual,
    trace: () => agentRecorder.beginTrace(),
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

  const dataDir =
    process.env.VEYA_DATA_DIR ??
    (app.isPackaged
      ? path.join(app.getPath("userData"), "data")
      : path.resolve(".veya"));

  process.stdout.write(`veya:data ${dataDir}\n`);

  const hub = createHub({
    dataDir,
    version: app.getVersion(),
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

  try {
    await mkdir(path.dirname(runtimeFile), { recursive: true });

    await writeFile(
      runtimeFile,
      `${JSON.stringify({
        version: app.getVersion(),
        protocol: PROTOCOL_VERSION,
        hubUrl: served.url,
        mcpUrl: `${served.url}/mcp`,
        pid: process.pid,
        startedAt: Date.now(),
      })}
`,
      { mode: 0o600 },
    );
  } catch (error: unknown) {
    process.stdout.write(
      `veya:runtime-file-unavailable ${error instanceof Error ? error.message : String(error)}\n`,
    );
  }

  await createShell({
    packaged: app.isPackaged,
    execPath: process.execPath,
    resourcesPath: process.resourcesPath,
    human,
    agent,
    log,
  });

  wireWindow(human, "human", humanId, hub.services);

  wireWindow(agent, "agent", agentId, hub.services);

  wireWindow(reference, "reference", null, hub.services);

  const startViewport = { width: 1_440, height: 900, dpr: 1 };

  hub.services.attachPage({
    id: humanId,
    mode: "human",
    url: target,
    viewport: startViewport,
  });

  hub.services.attachPage({
    id: agentId,
    mode: "agent",
    url: agentTarget,
    viewport: startViewport,
  });

  const loadProduct = async (
    window: BrowserWindow,
    label: string,
    url: string,
    cdp: ReturnType<typeof createCdpClient>,
    recorder: ReturnType<typeof createPageRecorder>,
    sessionId: string,
  ) => {
    let prepared = false;
    let settled = false;

    const sink: PageSink = {
      event: (type, payload, traceId) =>
        hub.services.pageEvent(sessionId, {
          type,
          payload,
          ...(traceId ? { traceId } : {}),
        }),
      page: (patch) => hub.services.updatePage(sessionId, patch),
    };

    const load = async (attempt: number): Promise<void> => {
      try {
        await window.loadURL(url);

        if (!prepared) {
          prepared = true;

          await enableCdp(cdp, label);

          recorder.start(sink);

          await window.loadURL(url);
        }

        if (settled) {
          return;
        }

        settled = true;

        process.stdout.write(`veya:loaded ${label} ${url}\n`);

        const probe: unknown = await window.webContents
          .executeJavaScript(
            "JSON.stringify({ title: document.title, url: location.href, veya: typeof globalThis.__veya, window: globalThis.veyaWindow?.kind ?? null, readyState: document.readyState })",
          )
          .catch(() => "null");

        process.stdout.write(`veya:page ${label} ${String(probe)}\n`);

        await recorder.capture().catch(() => undefined);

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

  void loadProduct(human, "human", target, humanCdp, humanRecorder, humanId);

  void loadProduct(
    agent,
    "agent",
    agentTarget,
    agentCdp,
    agentRecorder,
    agentId,
  );

  const waitForSessions = async (
    deadline = Date.now() + 20_000,
  ): Promise<void> => {
    const pageOnly = process.env.VEYA_WAIT_FOR_PAGE === "1";

    const readyFor = (mode: "human" | "agent") => {
      const rows = hub.services
        .sessions()
        .filter(
          (session) => session.mode === mode && session.replacedBy === null,
        );

      if (!pageOnly) {
        return rows.some((session) => session.runtime);
      }

      return rows.some((session) => {
        if (!session.cdp) {
          return false;
        }

        const record = hub.services.record(session.id);

        return (record?.snapshot?.outline?.length ?? 0) > 0;
      });
    };

    const humanReady = readyFor("human");
    const agentReady = readyFor("agent");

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
