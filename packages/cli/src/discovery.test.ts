import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  readRuntimeFile,
  resolveDiscovery,
  runtimeFilePath,
} from "./discovery.ts";

async function runtimeFile(content: string) {
  const dir = await mkdtemp(path.join(tmpdir(), "veya-cli-"));

  const file = path.join(dir, "runtime.json");

  await writeFile(file, content, "utf8");

  return file;
}

describe("cli discovery", () => {
  it("reads a valid runtime file", async () => {
    const file = await runtimeFile(
      JSON.stringify({
        hubUrl: "http://127.0.0.1:7417",
        mcpUrl: "http://127.0.0.1:7417/mcp",
        pid: 42,
      }),
    );

    const runtime = await readRuntimeFile(file);

    expect(runtime?.hubUrl).toBe("http://127.0.0.1:7417");
    expect(runtime?.pid).toBe(42);

    const discovery = await resolveDiscovery({ runtimeFile: file });

    expect(discovery).toMatchObject({
      hubUrl: "http://127.0.0.1:7417",
      mcpUrl: "http://127.0.0.1:7417/mcp",
      source: "file",
    });
  });

  it("ignores a malformed or incomplete runtime file", async () => {
    expect(await readRuntimeFile(await runtimeFile("{"))).toBeNull();

    expect(await readRuntimeFile(await runtimeFile('{"pid": 1}'))).toBeNull();

    const missing = await resolveDiscovery({
      runtimeFile: path.join(tmpdir(), "veya-cli-missing.json"),
    });

    expect(missing.source).toBe("default");
  });

  it("prefers an explicit hub over the file", async () => {
    const file = await runtimeFile('{"hubUrl":"http://127.0.0.1:7000"}');

    const discovery = await resolveDiscovery({
      hub: "http://127.0.0.1:7500/",
      runtimeFile: file,
    });

    expect(discovery.hubUrl).toBe("http://127.0.0.1:7500");
    expect(discovery.mcpUrl).toBe("http://127.0.0.1:7500/mcp");
    expect(discovery.source).toBe("flag");
  });

  it("resolves the runtime file path from the environment", () => {
    const previous = process.env.VEYA_RUNTIME_FILE;

    process.env.VEYA_RUNTIME_FILE = "/tmp/veya-runtime-test.json";

    expect(runtimeFilePath()).toBe("/tmp/veya-runtime-test.json");
    expect(runtimeFilePath("/tmp/other.json")).toBe("/tmp/other.json");

    if (previous === undefined) {
      delete process.env.VEYA_RUNTIME_FILE;
    } else {
      process.env.VEYA_RUNTIME_FILE = previous;
    }
  });
});
