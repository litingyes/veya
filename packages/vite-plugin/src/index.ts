import { clientModule } from "./client.ts";
import { annotateJsx } from "./source.ts";

export interface VeyaPluginOptions {
  hubUrl?: string;
  appName?: string;
  enabled?: boolean;
}

const clientId = "virtual:veya-client";
const resolvedClientId = `\0${clientId}`;

export function veyaPlugin(options: VeyaPluginOptions = {}) {
  const enabled = options.enabled ?? true;

  return {
    name: "veya",
    apply: "serve" as const,
    enforce: "pre" as const,
    resolveId(id: string) {
      return id === clientId ? resolvedClientId : null;
    },
    load(id: string) {
      return id === resolvedClientId ? clientModule(options) : null;
    },
    transform(code: string, id: string) {
      return enabled ? annotateJsx(code, id) : null;
    },
    transformIndexHtml() {
      if (!enabled) {
        return [];
      }

      return [
        {
          tag: "script",
          attrs: { type: "module" },
          children: `import "${clientId}";`,
          injectTo: "head-prepend" as const,
        },
      ];
    },
  };
}

export type VeyaPlugin = ReturnType<typeof veyaPlugin>;
