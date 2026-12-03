import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  access,
  cp,
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { promisify } from "node:util";
import { artifactNames, releaseVersion } from "./release.ts";

const exec = promisify(execFile);
const require = createRequire(import.meta.url);

const root = path.resolve(import.meta.dirname, "../../..");
const desktop = path.join(root, "apps/desktop");
const release = path.join(root, "release");
const app = path.join(release, "Veya.app");
const electron: unknown = require("electron");

if (process.platform !== "darwin") {
  throw new Error("package-macos runs on macOS only");
}

if (typeof electron !== "string") {
  throw new Error("The electron package did not resolve to a binary");
}

const electronApp = path.resolve(path.dirname(electron), "../..");
const electronDist = path.resolve(electronApp, "..");

const pkg = JSON.parse(
  await readFile(path.join(desktop, "package.json"), "utf8"),
);

if (typeof pkg.version !== "string") {
  throw new Error("apps/desktop/package.json has no version");
}

const version = releaseVersion(pkg.version, process.env.VEYA_RELEASE_TAG);
const arch = process.arch === "arm64" ? "arm64" : "x64";
const names = artifactNames(version, arch);
const zip = path.join(release, names.zip);
const dmg = path.join(release, names.dmg);
const checksums = path.join(release, "SHA256SUMS.txt");
const buildHint = "Run pnpm --filter @veya/desktop build first.";

async function requireFile(file: string, hint: string) {
  const exists = await access(file)
    .then(() => true)
    .catch(() => false);

  if (!exists) {
    throw new Error(`Missing ${path.relative(root, file)}. ${hint}`);
  }
}

await Promise.all([
  requireFile(path.join(desktop, "dist/index.html"), buildHint),
  requireFile(path.join(desktop, "dist-electron/main.js"), buildHint),
  requireFile(path.join(desktop, "dist-electron/preload.mjs"), buildHint),
  requireFile(path.join(desktop, "resources/cli/bin.mjs"), buildHint),
  requireFile(path.join(root, "LICENSE"), "The repository LICENSE is missing."),
  requireFile(path.join(electronDist, "LICENSE"), "Reinstall electron."),
  requireFile(
    path.join(electronDist, "LICENSES.chromium.html"),
    "Reinstall electron.",
  ),
]);

const cli = await readFile(path.join(desktop, "resources/cli/bin.mjs"), "utf8");

if (/(?:^|\n)import\s+(?:[^"\n]*from\s+)?"@veya\//.test(cli)) {
  throw new Error(
    "The bundled CLI still imports @veya packages. Set pack.deps.alwaysBundle in apps/desktop/vite.config.ts and rebuild.",
  );
}

await rm(release, { recursive: true, force: true });

await mkdir(release, { recursive: true });

await exec("ditto", [electronApp, app]);

await rename(
  path.join(app, "Contents/MacOS/Electron"),
  path.join(app, "Contents/MacOS/Veya"),
);

const resources = path.join(app, "Contents/Resources");
const appRoot = path.join(resources, "app");

await mkdir(appRoot, { recursive: true });

await writeFile(
  path.join(appRoot, "package.json"),
  `${JSON.stringify(
    {
      name: "veya",
      productName: "Veya",
      version,
      description: "A local agent development environment.",
      author: "Veya contributors",
      license: "Apache-2.0",
      type: "module",
      main: "dist-electron/main.js",
      private: true,
    },
    null,
    2,
  )}\n`,
  "utf8",
);

await cp(path.join(desktop, "dist"), path.join(appRoot, "dist"), {
  recursive: true,
});

await cp(
  path.join(desktop, "dist-electron"),
  path.join(appRoot, "dist-electron"),
  { recursive: true },
);

await cp(path.join(desktop, "resources/cli"), path.join(resources, "cli"), {
  recursive: true,
});

await cp(path.join(root, "LICENSE"), path.join(resources, "LICENSE"));

await cp(
  path.join(electronDist, "LICENSE"),
  path.join(resources, "LICENSE.electron"),
);

await cp(
  path.join(electronDist, "LICENSES.chromium.html"),
  path.join(resources, "LICENSES.chromium.html"),
);

const plist = path.join(app, "Contents/Info.plist");
const year = new Date().getFullYear();

const plistEdits: Array<[string, string]> = [
  ["CFBundleDisplayName", "Veya"],
  ["CFBundleExecutable", "Veya"],
  ["CFBundleIdentifier", "dev.veya.app"],
  ["CFBundleName", "Veya"],
  ["CFBundleShortVersionString", version],
  ["CFBundleVersion", version],
  ["LSApplicationCategoryType", "public.app-category.developer-tools"],
  ["NSHumanReadableCopyright", `Copyright © ${year} Veya contributors`],
];

for (const [key, value] of plistEdits) {
  execFileSync("plutil", ["-replace", key, "-string", value, plist]);
}

await exec("codesign", ["--force", "--deep", "--sign", "-", app]);

await exec("codesign", ["--verify", "--deep", "--strict", app]);

await exec("ditto", ["-c", "-k", "--sequesterRsrc", "--keepParent", app, zip]);

const stage = path.join(release, "dmg");
let dmgCreated = false;

await mkdir(stage, { recursive: true });

try {
  await exec("ditto", [app, path.join(stage, "Veya.app")]);

  await symlink("/Applications", path.join(stage, "Applications"));

  await exec("hdiutil", [
    "create",
    "-volname",
    "Veya",
    "-srcfolder",
    stage,
    "-ov",
    "-format",
    "UDZO",
    dmg,
  ]);

  dmgCreated = true;
} catch (error: unknown) {
  await rm(dmg, { force: true });

  if (process.env.CI) {
    throw error;
  }

  process.stdout.write(
    `package: dmg skipped: ${error instanceof Error ? error.message : String(error)}\n`,
  );
} finally {
  await rm(stage, { recursive: true, force: true });
}

const artifacts = dmgCreated ? [zip, dmg] : [zip];

const lines = await Promise.all(
  artifacts.map(async (artifact) => {
    const hash = createHash("sha256")
      .update(await readFile(artifact))
      .digest("hex");

    return `${hash}  ${path.basename(artifact)}`;
  }),
);

await writeFile(checksums, `${lines.join("\n")}\n`, "utf8");

const sizes = await Promise.all(
  artifacts.map(async (artifact) => {
    const bytes = (await stat(artifact)).size;

    return `${path.basename(artifact)} ${Math.round(bytes / 1e6)} MB`;
  }),
);

process.stdout.write(`package: ${app}\n`);

process.stdout.write(`package: ${zip}\n`);

if (dmgCreated) {
  process.stdout.write(`package: ${dmg}\n`);
}

process.stdout.write(`package: ${checksums}\n`);

process.stdout.write(`package: ${sizes.join(", ")}\n`);
