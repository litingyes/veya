import { type BrowserWindow } from "electron";
import { type CdpClient } from "@veya/cdp";
import { type HubHost } from "@veya/hub";

async function nextFrame(window: BrowserWindow) {
  await window.webContents.executeJavaScript(
    "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
  );
}

export function createHost(options: {
  product: BrowserWindow;
  cdp: CdpClient;
}) {
  const { product, cdp } = options;

  const host: HubHost = {
    navigate: async (url: string) => {
      await product.loadURL(url);
    },
    resize: async (width: number, height: number) => {
      product.setContentSize(width, height);

      await nextFrame(product);
    },
    click: async (selector: string) => cdp.clickSelector(selector),
    screenshot: async () => {
      const bytes = await cdp.screenshot({ fullPage: true });

      return bytes;
    },
    probe: async (viewport: { width: number; height: number }) => {
      product.setContentSize(viewport.width, viewport.height);

      await nextFrame(product);

      const metrics = await cdp.evaluate(
        `({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth })`,
      );

      const unnamed = await cdp.unnamedControls();

      const record =
        typeof metrics === "object" && metrics !== null
          ? Object.fromEntries(Object.entries(metrics))
          : {};

      const scrollWidth =
        typeof record.scrollWidth === "number" ? record.scrollWidth : 0;

      const innerWidth =
        typeof record.innerWidth === "number"
          ? record.innerWidth
          : viewport.width;

      return {
        overflow: {
          viewport,
          scrollWidth,
          innerWidth,
        },
        unnamedControls: unnamed.map((control) => ({
          role: control.role,
          name: control.name,
        })),
      };
    },
  };

  return host;
}
