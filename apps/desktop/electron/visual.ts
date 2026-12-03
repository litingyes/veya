import { type BrowserWindow } from "electron";
import {
  parseVisualPage,
  visualProbeExpression,
  type CdpClient,
} from "@veya/cdp";
import { type VisualProbeResult } from "@veya/hub";
import { type VisualRequest } from "@veya/protocol";

type VisualGate = <T>(task: () => Promise<T>) => Promise<T>;

function errorWithCode(code: string, message: string) {
  return Object.assign(new Error(message), { code });
}

function codeOf(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }

  return "visual_failed";
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, code: string) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(errorWithCode(code, `Timed out after ${timeoutMs} ms`));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);

        resolve(value);

        return undefined;
      },
      (error) => {
        clearTimeout(timer);

        reject(error);

        return undefined;
      },
    );
  });
}

function settle(window: BrowserWindow) {
  return window.webContents.executeJavaScript(
    "(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))",
  );
}

function waitFor(window: BrowserWindow, selector: string) {
  return window.webContents.executeJavaScript(`new Promise((resolve) => {
    const wanted = ${JSON.stringify(selector)};
    const found = () => {
      try {
        return document.querySelector(wanted);
      } catch (error) {
        return null;
      }
    };
    if (found()) {
      resolve(true);
      return;
    }
    const observer = new MutationObserver(() => {
      if (found()) {
        observer.disconnect();
        resolve(true);
      }
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
    });
  })`);
}

export const createVisualGate = () => {
  let tail: Promise<void> = Promise.resolve();

  return <T>(task: () => Promise<T>) => {
    const next = tail.then(task, task);

    tail = next.then(
      () => undefined,
      () => undefined,
    );

    return next;
  };
};

export function createVisualProbe(options: {
  product: BrowserWindow;
  cdp: CdpClient;
  reference: BrowserWindow;
  referenceCdp: CdpClient;
  gate: VisualGate;
}) {
  const { product, cdp, reference, referenceCdp, gate } = options;

  const load = async (request: VisualRequest) => {
    try {
      await withTimeout(
        reference.loadURL(request.reference),
        request.timeoutMs,
        "reference_timeout",
      );
    } catch (error) {
      if (codeOf(error) === "reference_timeout") {
        throw error;
      }

      throw errorWithCode(
        "reference_unavailable",
        error instanceof Error ? error.message : String(error),
      );
    }
  };

  const run = async (request: VisualRequest) => {
    try {
      product.setContentSize(request.viewport.width, request.viewport.height);

      reference.setContentSize(request.viewport.width, request.viewport.height);

      await load(request);

      await Promise.all([
        withTimeout(settle(product), request.timeoutMs, "live_unavailable"),
        withTimeout(settle(reference), request.timeoutMs, "reference_timeout"),
      ]);

      if (request.waitFor) {
        await Promise.all([
          withTimeout(
            waitFor(product, request.waitFor),
            request.timeoutMs,
            "live_unavailable",
          ),
          withTimeout(
            waitFor(reference, request.waitFor),
            request.timeoutMs,
            "reference_timeout",
          ),
        ]);
      }

      const expression = visualProbeExpression({ targets: request.targets });

      const [liveValue, referenceValue, liveScreenshot, referenceScreenshot] =
        await Promise.all([
          withTimeout(
            cdp.evaluate(expression),
            request.timeoutMs,
            "live_unavailable",
          ),
          withTimeout(
            referenceCdp.evaluate(expression),
            request.timeoutMs,
            "probe_failed",
          ),
          withTimeout(
            cdp.screenshot({ fullPage: true }),
            request.timeoutMs,
            "capture_failed",
          ),
          withTimeout(
            referenceCdp.screenshot({ fullPage: true }),
            request.timeoutMs,
            "capture_failed",
          ),
        ]);

      const success: VisualProbeResult = {
        ok: true,
        live: parseVisualPage(liveValue),
        reference: parseVisualPage(referenceValue),
        liveScreenshot,
        referenceScreenshot,
      };

      return success;
    } catch (error) {
      const failure: VisualProbeResult = {
        ok: false,
        error: {
          code: codeOf(error),
          message: error instanceof Error ? error.message : String(error),
        },
      };

      return failure;
    }
  };

  return (request: VisualRequest) => gate(() => run(request));
}
