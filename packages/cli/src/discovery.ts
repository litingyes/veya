import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

export interface RuntimeFile {
  version?: string;
  protocol?: string;
  hubUrl: string;
  mcpUrl?: string;
  pid?: number;
  startedAt?: number;
}

export interface Discovery {
  hubUrl: string;
  mcpUrl: string;
  source: "flag" | "env" | "file" | "default";
  runtimeFile: string;
}

export function runtimeFilePath(file?: string) {
  return (
    file ??
    process.env.VEYA_RUNTIME_FILE ??
    path.join(homedir(), ".veya", "runtime.json")
  );
}

export async function readRuntimeFile(file: string) {
  try {
    const parsed: unknown = JSON.parse(await readFile(file, "utf8"));

    const value =
      typeof parsed === "object" && parsed !== null
        ? Object.fromEntries(Object.entries(parsed))
        : null;

    if (!value || typeof value.hubUrl !== "string" || !value.hubUrl) {
      return null;
    }

    const runtime: RuntimeFile = { hubUrl: value.hubUrl };

    if (typeof value.version === "string") {
      runtime.version = value.version;
    }

    if (typeof value.protocol === "string") {
      runtime.protocol = value.protocol;
    }

    if (typeof value.mcpUrl === "string") {
      runtime.mcpUrl = value.mcpUrl;
    }

    if (typeof value.pid === "number") {
      runtime.pid = value.pid;
    }

    if (typeof value.startedAt === "number") {
      runtime.startedAt = value.startedAt;
    }

    return runtime;
  } catch {
    return null;
  }
}

export async function resolveDiscovery(options: {
  hub?: string;
  runtimeFile?: string;
}) {
  const file = runtimeFilePath(options.runtimeFile);

  if (options.hub) {
    return {
      hubUrl: options.hub.replace(/\/$/u, ""),
      mcpUrl: `${options.hub.replace(/\/$/u, "")}/mcp`,
      source: "flag",
      runtimeFile: file,
    } satisfies Discovery;
  }

  if (process.env.VEYA_HUB_URL) {
    const hubUrl = process.env.VEYA_HUB_URL.replace(/\/$/u, "");

    return {
      hubUrl,
      mcpUrl: `${hubUrl}/mcp`,
      source: "env",
      runtimeFile: file,
    } satisfies Discovery;
  }

  const runtime = await readRuntimeFile(file);

  if (runtime?.hubUrl) {
    const hubUrl = runtime.hubUrl.replace(/\/$/u, "");

    return {
      hubUrl,
      mcpUrl: runtime.mcpUrl ?? `${hubUrl}/mcp`,
      source: "file",
      runtimeFile: file,
    } satisfies Discovery;
  }

  return {
    hubUrl: "http://127.0.0.1:7317",
    mcpUrl: "http://127.0.0.1:7317/mcp",
    source: "default",
    runtimeFile: file,
  } satisfies Discovery;
}
