import { execFile, spawn, type ChildProcess } from "node:child_process";
import { unwatchFile, watchFile } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
const root = path.resolve(import.meta.dirname, "../../..");
const release = path.join(root, "release");

async function stop(child: ChildProcess) {
  if (child.exitCode !== null) {
    return;
  }

  child.kill("SIGTERM");

  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      child.kill("SIGKILL");

      resolve();
    }, 5_000);

    child.once("exit", () => {
      clearTimeout(timer);

      resolve();
    });
  });
}

function waitForReady(
  file: string,
  child: ChildProcess,
  logs: { text: string },
) {
  return new Promise<string>((resolve, reject) => {
    const fail = (error: Error) => {
      clearTimeout(timer);

      unwatchFile(file);

      reject(error);
    };

    const timer = setTimeout(() => {
      fail(
        new Error(
          `The packaged app did not become ready in 90s.\n${logs.text}`,
        ),
      );
    }, 90_000);

    const check = () => {
      void (async () => {
        try {
          const content = await readFile(file, "utf8");

          const line = content
            .split("\n")
            .find((entry) => entry.startsWith("veya:ready "));

          if (!line) {
            return;
          }

          const ready = Object.fromEntries(
            Object.entries(JSON.parse(line.slice("veya:ready ".length))),
          );

          if (typeof ready.hub !== "string") {
            throw new Error("The ready line did not include a hub URL");
          }

          clearTimeout(timer);

          unwatchFile(file);

          resolve(ready.hub);
        } catch (error: unknown) {
          const code =
            typeof error === "object" && error !== null
              ? Object.fromEntries(Object.entries(error)).code
              : undefined;

          if (code !== "ENOENT") {
            fail(error instanceof Error ? error : new Error(String(error)));
          }
        }
      })();
    };

    watchFile(file, { interval: 100 }, () => {
      if (child.exitCode !== null) {
        fail(
          new Error(
            `The packaged app exited before it was ready.\n${logs.text}`,
          ),
        );

        return;
      }

      check();
    });

    check();
  });
}

async function main() {
  const pkg = JSON.parse(
    await readFile(path.join(root, "apps/desktop/package.json"), "utf8"),
  );

  if (typeof pkg.version !== "string") {
    throw new Error("apps/desktop/package.json has no version");
  }

  const version: string = pkg.version;

  const entries = await readdir(release).catch(() => {
    throw new Error("release/ is missing. Run package-macos.ts first.");
  });

  const zips = entries.filter((entry) => entry.endsWith(".zip"));

  if (zips.length !== 1) {
    throw new Error(
      `Expected one zip in release/, found ${zips.length}. Run package-macos.ts first.`,
    );
  }

  const [zipName] = zips;

  if (!zipName) {
    throw new Error("release/ has no zip");
  }

  const work = await mkdtemp(path.join(tmpdir(), "veya-verify-"));

  let child: ChildProcess | undefined;

  try {
    const home = path.join(work, "home");
    const data = path.join(work, "data");
    const runtimeFile = path.join(work, "runtime.json");
    const readyFile = path.join(work, "ready.txt");
    const extracted = path.join(work, "extracted");

    await mkdir(home, { recursive: true });

    await mkdir(extracted, { recursive: true });

    await exec("ditto", ["-x", "-k", path.join(release, zipName), extracted]);

    const app = path.join(extracted, "Veya.app");
    const binary = path.join(app, "Contents/MacOS/Veya");
    const cli = path.join(app, "Contents/Resources/cli/bin.mjs");

    await exec("codesign", ["--verify", "--deep", "--strict", app]);

    const env = { ...process.env };
    const logs = { text: "" };

    delete env.ELECTRON_RUN_AS_NODE;

    child = spawn(binary, [], {
      env: {
        ...env,
        HOME: home,
        VEYA_HEADLESS: "1",
        VEYA_SKIP_CLI_INSTALL: "1",
        VEYA_HUB_PORT: "0",
        VEYA_DATA_DIR: data,
        VEYA_USER_DATA: path.join(work, "user-data"),
        VEYA_RUNTIME_FILE: runtimeFile,
        VEYA_READY_FILE: readyFile,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    child.on("error", (error: Error) => {
      logs.text += `${error.message}\n`;
    });

    child.stdout?.on("data", (chunk: Buffer) => {
      logs.text += chunk.toString();
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      logs.text += chunk.toString();
    });

    const hub = await waitForReady(readyFile, child, logs);

    const response = await fetch(`${hub}/v1/health`);

    if (!response.ok) {
      throw new Error(`/v1/health answered ${response.status}`);
    }

    const health = Object.fromEntries(Object.entries(await response.json()));

    if (health.ok !== true) {
      throw new Error(
        `/v1/health did not report ok: ${JSON.stringify(health)}`,
      );
    }

    const status = await exec(binary, [cli, "status"], {
      env: {
        ...env,
        HOME: home,
        ELECTRON_RUN_AS_NODE: "1",
        VEYA_RUNTIME_FILE: runtimeFile,
      },
      timeout: 30_000,
    });

    if (!status.stdout.includes(`Veya ${version}`)) {
      throw new Error(
        `The packaged CLI did not report Veya ${version}:\n${status.stdout}`,
      );
    }

    process.stdout.write(
      `verify: ${zipName} boots, answers /v1/health and runs its CLI\n`,
    );
  } finally {
    if (child) {
      await stop(child);
    }

    await rm(work, { recursive: true, force: true });
  }
}

await main().catch((error: unknown) => {
  process.stderr.write(
    `verify: ${error instanceof Error ? error.message : String(error)}\n`,
  );

  process.exitCode = 1;
});
