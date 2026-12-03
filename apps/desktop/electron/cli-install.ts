import { execFile } from "node:child_process";
import {
  access,
  appendFile,
  chmod,
  mkdir,
  readFile,
  writeFile,
} from "node:fs/promises";
import { constants } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);

export interface CliInstall {
  path: string;
  onPath: boolean;
  profile?: string;
}

function quote(value: string) {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

export function shimFor(execPath: string, cliPath: string) {
  return `#!/bin/sh
exec env ELECTRON_RUN_AS_NODE=1 ${quote(execPath)} ${quote(cliPath)} "$@"
`;
}

async function writable(dir: string) {
  return access(dir, constants.W_OK)
    .then(() => true)
    .catch(() => false);
}

async function loginPath(shell: string) {
  try {
    const { stdout } = await exec(shell, ["-lic", 'printf %s "$PATH"'], {
      timeout: 3_000,
    });

    return stdout;
  } catch {
    return process.env.PATH ?? "";
  }
}

async function ensurePath(dir: string, profile: string) {
  const marker = "# >>> veya cli >>>";
  const block = `${marker}\nexport PATH="${dir}:$PATH"\n# <<< veya cli <<<\n`;

  const current = await readFile(profile, "utf8").catch(() => "");

  if (current.includes(marker)) {
    return false;
  }

  await appendFile(
    profile,
    `${current.endsWith("\n") ? "" : "\n"}${block}\n`,
    "utf8",
  );

  return true;
}

export async function installCli(options: {
  execPath: string;
  resourcesPath: string;
  home?: string;
  shell?: string;
  loginPath?: string;
  directories?: string[];
  profile?: string;
}) {
  const home = options.home ?? homedir();
  const shell = options.shell ?? process.env.SHELL ?? "/bin/zsh";

  const paths = (options.loginPath ?? (await loginPath(shell))).split(":");

  const candidates = options.directories ?? [
    "/opt/homebrew/bin",
    "/usr/local/bin",
    path.join(home, ".local/bin"),
    path.join(home, ".veya/bin"),
  ];

  const checked = await Promise.all(
    candidates.map(async (dir) => ({ dir, ok: await writable(dir) })),
  );

  const target =
    checked.find((entry) => entry.ok && paths.includes(entry.dir))?.dir ??
    checked.find((entry) => entry.ok)?.dir ??
    path.join(home, ".veya/bin");

  await mkdir(target, { recursive: true });

  const cli = path.join(target, "veya");
  const cliPath = path.join(options.resourcesPath, "cli/bin.mjs");

  await writeFile(cli, shimFor(options.execPath, cliPath), "utf8");

  await chmod(cli, 0o755);

  const onPath = paths.includes(target);
  const profile = options.profile ?? path.join(home, ".zshrc");

  if (!onPath) {
    await ensurePath(target, profile);
  }

  return {
    path: cli,
    onPath,
    ...(!onPath ? { profile } : {}),
  } satisfies CliInstall;
}
