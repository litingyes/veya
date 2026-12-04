import { type Command, type Session } from "@veya/protocol";
import { type HubHost } from "../config.ts";
import { type EvidenceStore } from "../evidence/store.ts";
import { type RuntimeChannel } from "../session/channel.ts";
import { type SessionRegistry } from "../session/registry.ts";
import { executeCommand } from "./command.ts";
import { waitForExpectation } from "./wait.ts";

export interface CommandRunnerOptions {
  registry: SessionRegistry;
  channels: Map<string, RuntimeChannel>;
  hostFor: (session: Session) => HubHost | undefined;
  store: EvidenceStore;
  nextArtifact: () => string;
  onUpdate: (listener: () => void) => () => void;
}

export function createCommandRunner(options: CommandRunnerOptions) {
  const { registry, channels, store } = options;

  return async (id: string, command: Command) => {
    const record = registry.get(id);

    if (!record) {
      throw new Error(`No session ${id}`);
    }

    const host = options.hostFor(record.session);

    if (
      command.kind === "perform" &&
      !record.session.channel.status.runtime &&
      command.steps?.some(
        (step) =>
          step.kind === "expect" &&
          Object.keys(step.expect.state ?? {}).length > 0,
      )
    ) {
      return {
        ok: false,
        action: command,
        observed: [],
        stateChanges: [],
        error: {
          code: "unsupported_without_runtime",
          message:
            "State expectations need the Veya runtime; this page has black-box evidence only.",
        },
      };
    }

    return executeCommand({
      command,
      mark: () => record.events.length,
      click: async (target) => {
        const channel = channels.get(id);

        const fromRuntime = channel ? await channel.click(target) : null;

        if (fromRuntime) {
          return fromRuntime;
        }

        const selectorLike =
          target.startsWith("[") ||
          target.startsWith("#") ||
          target.startsWith(".") ||
          target.startsWith("*") ||
          /[\s>+~:=]/u.test(target);

        const selectors = selectorLike
          ? [target]
          : [`[data-veya-id="${target.replace(/"/gu, '\\"')}"]`, target];

        if (!host) {
          return null;
        }

        const clickFirst = (index: number): Promise<string | null> => {
          const selector = selectors[index];

          if (!selector) {
            return Promise.resolve(null);
          }

          return host
            .click(selector)
            .then((traceId) =>
              traceId !== null ? traceId : clickFirst(index + 1),
            );
        };

        return clickFirst(0);
      },
      capture: async () => {
        if (!host) {
          throw new Error("This hub has no window to capture");
        }

        const artifactId = options.nextArtifact();

        await store.writeArtifact(artifactId, await host.screenshot());

        return artifactId;
      },
      wait: (scope, expect, timeoutMs) =>
        waitForExpectation({
          record,
          scope,
          expect,
          timeoutMs,
          onUpdate: options.onUpdate,
        }),
      ...(host
        ? {
            navigate: (url: string) => host.navigate(url),
            resize: (width: number, height: number) =>
              host.resize(width, height),
          }
        : {}),
    });
  };
}
