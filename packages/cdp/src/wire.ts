import { boxCenter, decodeBase64 } from "./decode.ts";
import { interactiveWithoutName } from "./accessibility.ts";

export interface CdpTarget {
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
  on(
    method: string,
    listener: (params: Record<string, unknown>) => void,
  ): () => void;
  onDetach(listener: (reason: string) => void): () => void;
  close(): void;
}

function asRecord(value: unknown) {
  return typeof value === "object" && value !== null
    ? Object.fromEntries(Object.entries(value))
    : null;
}

function axNodesOf(value: unknown) {
  const record = asRecord(value);
  const nodes = record?.nodes;

  if (!Array.isArray(nodes)) {
    return [];
  }

  return nodes.flatMap((node) => {
    const entry = asRecord(node);

    if (!entry) {
      return [];
    }

    const role = asRecord(entry.role)?.value;
    const name = asRecord(entry.name)?.value;

    return typeof role === "string"
      ? [{ role, name: typeof name === "string" ? name : "" }]
      : [];
  });
}

export function createCdpClient(target: CdpTarget) {
  let state: "attached" | "detached" = "attached";

  target.onDetach(() => {
    state = "detached";
  });

  const evaluate = async (expression: string) => {
    const result = asRecord(
      await target.send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      }),
    );

    return asRecord(result?.result)?.value ?? null;
  };

  let accessibility = false;

  const enableBase = async () => {
    await target.send("Network.enable");

    await target.send("Runtime.enable");

    await target.send("Log.enable");

    await target.send("Page.enable");
  };

  const enable = async () => {
    await enableBase();

    await target.send("Accessibility.enable");

    accessibility = true;
  };

  const ensureAccessibility = async () => {
    if (accessibility) {
      return;
    }

    await target.send("Accessibility.enable");

    accessibility = true;
  };

  const boxOf = async (selector: string) => {
    const value = await evaluate(
      `(() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      })()`,
    );

    const record = asRecord(value);

    if (!record) {
      return null;
    }

    const { x, y, width, height } = record;

    return typeof x === "number" &&
      typeof y === "number" &&
      typeof width === "number" &&
      typeof height === "number"
      ? { x, y, width, height }
      : null;
  };

  const clickAt = async (point: { x: number; y: number }) => {
    const base = { ...point, button: "left", clickCount: 1 };

    await target.send("Input.dispatchMouseEvent", {
      ...base,
      type: "mousePressed",
    });

    await target.send("Input.dispatchMouseEvent", {
      ...base,
      type: "mouseReleased",
    });
  };

  const clickSelector = async (selector: string) => {
    const box = await boxOf(selector);

    if (!box) {
      return false;
    }

    await clickAt(boxCenter(box));

    return true;
  };

  const screenshot = async (options: { fullPage?: boolean } = {}) => {
    const result = asRecord(
      await target.send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: options.fullPage ?? false,
      }),
    );

    const data = result?.data;

    return typeof data === "string" ? decodeBase64(data) : new Uint8Array();
  };

  const setViewport = async (width: number, height: number, dpr = 1) => {
    await target.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: dpr,
      mobile: false,
    });
  };

  const axTree = async () => {
    await ensureAccessibility();

    return axNodesOf(await target.send("Accessibility.getFullAXTree"));
  };

  const unnamedControls = async () => interactiveWithoutName(await axTree());

  return {
    state: () => state,
    enable,
    enableBase,
    evaluate,
    boxOf,
    clickAt,
    clickSelector,
    screenshot,
    setViewport,
    axTree,
    unnamedControls,
    on: (method: string, listener: (params: Record<string, unknown>) => void) =>
      target.on(method, listener),
    detach: () => target.close(),
  };
}

export type CdpClient = ReturnType<typeof createCdpClient>;
