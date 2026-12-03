import { spawn, type ChildProcess } from "node:child_process";
import { openSync, unwatchFile, watchFile } from "node:fs";
import { appendFile, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";

export interface Ready {
  hub: string;
  mcp: string;
}

export function workspaceRoot() {
  return path.resolve(process.cwd());
}

function logPath(name: string) {
  return path.join(workspaceRoot(), ".veya", "e2e", `${name}.log`);
}

async function resetLog(name: string) {
  const file = logPath(name);

  await mkdir(path.dirname(file), { recursive: true });

  await rm(file, { force: true });

  return file;
}

function waitForLine(file: string, marker: string) {
  return new Promise<string>((resolve) => {
    watchFile(file, { interval: 50 }, () => {
      void (async () => {
        try {
          const content = await readFile(file, "utf8");

          const line = content
            .split("\n")
            .find((entry) => entry.includes(marker));

          if (line) {
            unwatchFile(file);

            resolve(line);
          }
        } catch {
          return;
        }
      })();
    });
  });
}

export async function startDemo(port = 5173) {
  const file = await resetLog("demo");

  const fd = openSync(file, "a");

  const child = spawn(
    path.join(workspaceRoot(), "node_modules/.bin/vp"),
    ["-C", "apps/demo", "dev", "--port", String(port), "--strictPort", "false"],
    { cwd: workspaceRoot(), stdio: ["ignore", fd, fd] },
  );

  const ready = waitForLine(file, "Local:");

  return { process: child, ready, file };
}

export async function startApp(
  target: string,
  hubPort = 7317,
  options: { waitForPage?: boolean } = {},
) {
  const readyFile = logPath(`ready-${hubPort}`);

  const runtimeFile = path.join(
    workspaceRoot(),
    ".veya",
    "e2e",
    `runtime-${hubPort}.json`,
  );

  const env = { ...process.env };

  delete env.ELECTRON_RUN_AS_NODE;

  await mkdir(path.dirname(readyFile), { recursive: true });

  await rm(readyFile, { force: true });

  await rm(runtimeFile, { force: true });

  const child = spawn(
    path.join(workspaceRoot(), "apps/desktop/node_modules/.bin/electron"),
    ["apps/desktop", "--no-sandbox", "--disable-gpu"],
    {
      cwd: workspaceRoot(),
      env: {
        ...env,
        VEYA_HEADLESS: "1",
        VEYA_WAIT_FOR_SESSION: "1",
        ...(options.waitForPage ? { VEYA_WAIT_FOR_PAGE: "1" } : {}),
        VEYA_TARGET: target,
        VEYA_HUB_PORT: String(hubPort),
        VEYA_READY_FILE: readyFile,
        VEYA_RUNTIME_FILE: runtimeFile,
      },
      stdio: ["ignore", "ignore", "pipe"],
    },
  );

  return {
    process: child,
    ready: waitForLine(readyFile, "veya:ready").then((line) => {
      const payload: Ready = JSON.parse(line.slice("veya:ready ".length));

      return payload;
    }),
  };
}

export function stop(child: ChildProcess | undefined) {
  if (!child || child.killed) {
    return;
  }

  child.kill("SIGTERM");
}

export async function note(message: string) {
  await appendFile(
    path.join(workspaceRoot(), ".veya", "e2e", "run.log"),
    `${message}\n`,
    "utf8",
  );
}

export async function hubJson(base: string, route: string, init?: RequestInit) {
  const response = await fetch(`${base}${route}`, init);

  const text = await response.text();

  return JSON.parse(text);
}
