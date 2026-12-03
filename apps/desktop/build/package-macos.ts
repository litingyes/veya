import { execFile, execFileSync } from "node:child_process";
import {
  access,
  cp,
  mkdir,
  readFile,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
const require = createRequire(import.meta.url);

const root = path.resolve(import.meta.dirname, "../../..");
const desktop = path.join(root, "apps/desktop");
const release = path.join(root, "release");
const app = path.join(release, "Veya.app");
const electron: unknown = require("electron");

if (typeof electron !== "string") {
  throw new Error("The electron package did not resolve to a binary");
}

const source = path.resolve(path.dirname(electron), "../..");
const arch = process.arch === "arm64" ? "arm64" : "x64";

const pkg = JSON.parse(
  await readFile(path.join(desktop, "package.json"), "utf8"),
);

const version: string = typeof pkg.version === "string" ? pkg.version : "0.0.0";
const zip = path.join(release, `Veya-${version}-${arch}.zip`);
const dmg = path.join(release, `Veya-${version}-${arch}.dmg`);

await rm(release, { recursive: true, force: true });

await mkdir(release, { recursive: true });

await exec("ditto", [source, app]);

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

const plist = path.join(app, "Contents/Info.plist");

const plistEdits: Array<[string, string]> = [
  ["CFBundleDisplayName", "Veya"],
  ["CFBundleExecutable", "Veya"],
  ["CFBundleIdentifier", "dev.veya.app"],
  ["CFBundleName", "Veya"],
  ["CFBundleShortVersionString", version],
  ["CFBundleVersion", version],
  ["LSApplicationCategoryType", "public.app-category.developer-tools"],
];

for (const [key, value] of plistEdits) {
  execFileSync("plutil", ["-replace", key, "-string", value, plist]);
}

await exec("codesign", ["--force", "--deep", "--sign", "-", app]).catch(
  (error: unknown) => {
    process.stdout.write(
      `package: ad-hoc signing failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
  },
);

await exec("ditto", ["-c", "-k", "--sequesterRsrc", "--keepParent", app, zip]);

const stage = path.join(release, "dmg");

await mkdir(stage, { recursive: true });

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
]).catch((error: unknown) => {
  process.stdout.write(
    `package: dmg unavailable: ${error instanceof Error ? error.message : String(error)}\n`,
  );
});

await rm(stage, { recursive: true, force: true });

process.stdout.write(`package: ${app}\npackage: ${zip}\n`);

if (
  await access(dmg)
    .then(() => true)
    .catch(() => false)
) {
  process.stdout.write(`package: ${dmg}\n`);
}
