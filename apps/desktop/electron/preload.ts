import { contextBridge } from "electron";

const agent = process.argv.includes("--veya-window=agent");

contextBridge.exposeInMainWorld("veya", {
  hubUrl: process.env.VEYA_HUB_URL ?? "http://127.0.0.1:7317",
});

contextBridge.exposeInMainWorld("veyaWindow", {
  kind: agent ? "agent" : "human",
});
