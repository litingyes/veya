import { contextBridge, ipcRenderer } from "electron";

const kind = process.argv
  .find((argument) => argument.startsWith("--veya-window="))
  ?.slice("--veya-window=".length);

const windowKind = kind === "agent" || kind === "reference" ? kind : "human";

const sessionId = process.argv
  .find((argument) => argument.startsWith("--veya-session="))
  ?.slice("--veya-session=".length);

contextBridge.exposeInMainWorld("veya", {
  hubUrl: process.env.VEYA_HUB_URL ?? "http://127.0.0.1:7317",
});

contextBridge.exposeInMainWorld("veyaWindow", {
  kind: windowKind,
  ...(sessionId ? { sessionId } : {}),
});

contextBridge.exposeInMainWorld("veyaShell", {
  openTarget: (url: string) => ipcRenderer.invoke("veya:open-target", url),
  cli: () => ipcRenderer.invoke("veya:cli"),
});
