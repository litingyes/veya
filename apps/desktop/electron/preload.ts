import { contextBridge } from "electron";

contextBridge.exposeInMainWorld("veya", {
  hubUrl: process.env.VEYA_HUB_URL ?? "http://127.0.0.1:7317",
});
