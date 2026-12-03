import { contextBridge } from "electron";

const kind = process.argv
  .find((argument) => argument.startsWith("--veya-window="))
  ?.slice("--veya-window=".length);

const windowKind = kind === "agent" || kind === "reference" ? kind : "human";

contextBridge.exposeInMainWorld("veya", {
  hubUrl: process.env.VEYA_HUB_URL ?? "http://127.0.0.1:7317",
});

contextBridge.exposeInMainWorld("veyaWindow", {
  kind: windowKind,
});
