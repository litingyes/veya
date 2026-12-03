import { mkdtemp, mkdir, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { installCli, shimFor } from "./cli-install.ts";

async function workspace() {
  const home = await mkdtemp(path.join(tmpdir(), "veya-cli-install-"));

  const bin = path.join(home, "bin");
  const profile = path.join(home, ".zshrc");

  await mkdir(bin, { recursive: true });

  return { home, bin, profile };
}

const execPath = "/Applications/Veya.app/Contents/MacOS/Veya";
const resourcesPath = "/Applications/Veya.app/Contents/Resources";

describe("cli installer", () => {
  it("writes a shim that runs the bundled CLI with the app binary", () => {
    const shim = shimFor(execPath, `${resourcesPath}/cli/bin.mjs`);

    expect(shim).toContain("ELECTRON_RUN_AS_NODE=1");
    expect(shim).toContain(execPath);
    expect(shim).toContain("cli/bin.mjs");
    expect(shim.endsWith("\n")).toBe(true);
  });

  it("installs into a writable directory and adds it to the profile", async () => {
    const { home, bin, profile } = await workspace();

    const installed = await installCli({
      execPath,
      resourcesPath,
      home,
      directories: [bin],
      loginPath: "/usr/bin:/bin",
      profile,
    });

    expect(installed).toMatchObject({
      path: path.join(bin, "veya"),
      onPath: false,
      profile,
    });

    const shim = await readFile(installed.path, "utf8");

    expect(shim).toContain(execPath);

    expect((await stat(installed.path)).mode & 0o777).toBe(0o755);

    const block = await readFile(profile, "utf8");

    expect(block).toContain("# >>> veya cli >>>");
    expect(block).toContain(`${bin}:$PATH`);
  });

  it("does not add a profile block when the directory is already on PATH", async () => {
    const { home, bin, profile } = await workspace();

    const installed = await installCli({
      execPath,
      resourcesPath,
      home,
      directories: [bin],
      loginPath: `${bin}:/usr/bin`,
      profile,
    });

    expect(installed.onPath).toBe(true);

    await expect(readFile(profile, "utf8")).rejects.toMatchObject({
      code: "ENOENT",
    });

    await installCli({
      execPath,
      resourcesPath,
      home,
      directories: [bin],
      loginPath: `/usr/bin`,
      profile,
    });

    const block = await readFile(profile, "utf8");

    expect(block.split("# >>> veya cli >>>")).toHaveLength(2);
  });
});
