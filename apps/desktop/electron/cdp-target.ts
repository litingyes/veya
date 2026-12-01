import { type WebContents } from "electron";
import { type CdpTarget } from "@veya/cdp";

export function createCdpTarget(contents: WebContents) {
  const listeners = new Map<
    string,
    Set<(params: Record<string, unknown>) => void>
  >();

  const detachListeners = new Set<(reason: string) => void>();
  let attached = false;

  const attach = () => {
    if (attached) {
      return;
    }

    try {
      contents.debugger.attach("1.3");

      attached = true;
    } catch {
      attached = false;
    }
  };

  attach();

  contents.debugger.on("message", (_event, method, params) => {
    for (const listener of listeners.get(method) ?? []) {
      listener(params);
    }
  });

  contents.debugger.on("detach", (_event, reason) => {
    attached = false;

    for (const listener of detachListeners) {
      listener(reason);
    }
  });

  const target: CdpTarget = {
    send: async (method, params) => {
      attach();

      return contents.debugger.sendCommand(method, params);
    },
    on: (method, listener) => {
      const set = listeners.get(method) ?? new Set();

      set.add(listener);

      listeners.set(method, set);

      return () => {
        set.delete(listener);
      };
    },
    onDetach: (listener) => {
      detachListeners.add(listener);

      return () => {
        detachListeners.delete(listener);
      };
    },
    close: () => {
      if (attached) {
        contents.debugger.detach();

        attached = false;
      }
    },
  };

  return target;
}
