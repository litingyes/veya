import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";

export interface Ready {
  hub: string;
  mcp: string;
}

function workspaceRoot() {
  return path.resolve(process.cwd());
}

export function startDemo() {
  const child = spawn(
    path.join(workspaceRoot(), "node_modules/.bin/vp"),
    ["-C", "apps/demo", "dev"],
    {
      cwd: workspaceRoot(),
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  return {
    process: child,
    ready: new Promise<void>((resolve, reject) => {
      child.stdout?.on("data", (chunk: Buffer) => {
        if (chunk.toString("utf8").includes("Local:")) {
          resolve();
        }
      });

      child.on("exit", (code) => {
        reject(new Error(`demo exited with ${code ?? "a signal"}`));
      });
    }),
  };
}

export function startApp(target: string) {
  const child = spawn(
    path.join(workspaceRoot(), "apps/desktop/node_modules/.bin/electron"),
    ["apps/desktop"],
    {
      cwd: workspaceRoot(),
      env: {
        ...process.env,
        VEYA_HEADLESS: "1",
        VEYA_TARGET: target,
        VEYA_HUB_PORT: "7317",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  return {
    process: child,
    ready: new Promise<Ready>((resolve, reject) => {
      child.stdout?.on("data", (chunk: Buffer) => {
        const text = chunk.toString("utf8");

        const line = text
          .split("\n")
          .find((entry) => entry.startsWith("veya:ready"));

        if (line) {
          resolve(JSON.parse(line.slice("veya:ready ".length)));
        }
      });

      child.stderr?.on("data", (chunk: Buffer) => {
        reject(new Error(chunk.toString("utf8")));
      });

      child.on("exit", (code) => {
        reject(new Error(`veya exited with ${code ?? "a signal"}`));
      });
    }),
  };
}

export function stop(child: ChildProcess | undefined) {
  if (!child || child.killed) {
    return;
  }

  child.kill("SIGTERM");
}

export async function hubJson(base: string, route: string, init?: RequestInit) {
  const response = await fetch(`${base}${route}`, init);

  const text = await response.text();

  return JSON.parse(text);
}

export function eventOf(events: { type: string }[], type: string) {
  return events.find((event) => event.type === type);
}
