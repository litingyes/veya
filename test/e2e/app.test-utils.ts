import { spawn, type ChildProcess } from "node:child_process";
import { closeSync, openSync, unwatchFile, watchFile } from "node:fs";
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

const ansi =
  // oxlint-disable-next-line eslint/no-control-regex
  /[\u001B\u009B]\[[0-?]*[ -/]*[@-~]|\u001B\][^\u0007\u001B]*(?:\u0007|\u001B\\)/g;

function plain(text: string) {
  return text.replace(ansi, "");
}

async function tail(file: string, lines = 40) {
  try {
    const content = await readFile(file, "utf8");

    return plain(content).trim().split("\n").slice(-lines).join("\n");
  } catch {
    return "(no output)";
  }
}

function waitForLine(file: string, marker: string, child?: ChildProcess) {
  return new Promise<string>((resolve, reject) => {
    const onExit = (code: number | null, signal: NodeJS.Signals | null) => {
      unwatchFile(file);

      void (async () => {
        const output = await tail(file);

        reject(
          new Error(
            `exited (code ${code}, signal ${signal}) before writing "${marker}". Output:\n${output}`,
          ),
        );
      })();
    };

    if (child) {
      child.once("exit", onExit);
    }

    watchFile(file, { interval: 50 }, () => {
      void (async () => {
        try {
          const content = plain(await readFile(file, "utf8"));

          const line = content
            .split("\n")
            .find((entry) => entry.includes(marker));

          if (line) {
            child?.off("exit", onExit);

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

  const ready = waitForLine(file, "Local:", child);

  child.once("exit", () => closeSync(fd));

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

  const appFile = await resetLog(`app-${hubPort}`);

  const fd = openSync(appFile, "a");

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
      stdio: ["ignore", fd, fd],
    },
  );

  child.once("exit", () => closeSync(fd));

  return {
    process: child,
    file: appFile,
    ready: waitForLine(readyFile, "veya:ready", child).then((line) => {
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
