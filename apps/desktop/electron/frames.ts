import { type BrowserWindow } from "electron";

export async function nextFrame(window: BrowserWindow) {
  await window.webContents.executeJavaScript(
    "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
  );
}
