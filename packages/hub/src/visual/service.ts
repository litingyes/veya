import {
  visualReportSchema,
  visualRequestSchema,
  type VisualRequest,
} from "@veya/protocol";
import { type HubHost } from "../config.ts";
import { type EvidenceStore } from "../evidence/store.ts";
import { type SessionRecord } from "../session/session.ts";
import { compareVisual } from "./compare.ts";

export function createVisualService(options: {
  record: (id: string) => SessionRecord | null;
  hostFor: (session: SessionRecord["session"]) => HubHost | undefined;
  store: EvidenceStore;
  nextArtifact: () => string;
  now: () => number;
  notify: () => void;
}) {
  return async (id: string, input: VisualRequest) => {
    const record = options.record(id);

    if (!record) {
      throw new Error(`No session ${id}`);
    }

    const request = visualRequestSchema.parse(input);
    const host = options.hostFor(record.session);

    const base = {
      reference: request.reference,
      viewport: request.viewport,
      capturedAt: options.now(),
      targets: [],
      tokens: { changed: [], missing: [], extra: [], truncated: false },
      mismatches: 0,
    };

    if (!host?.visual) {
      return visualReportSchema.parse({
        ...base,
        ok: false,
        error: {
          code: "host_unavailable",
          message: "This hub has no window to compare",
        },
      });
    }

    let probe;

    try {
      probe = await host.visual(request);
    } catch (error) {
      return visualReportSchema.parse({
        ...base,
        ok: false,
        error: {
          code: "visual_failed",
          message: error instanceof Error ? error.message : String(error),
        },
      });
    }

    if (!probe.ok) {
      return visualReportSchema.parse({
        ...base,
        ok: false,
        error: probe.error,
      });
    }

    const liveArtifact = options.nextArtifact();
    const referenceArtifact = options.nextArtifact();

    await options.store.writeArtifact(liveArtifact, probe.liveScreenshot);

    await options.store.writeArtifact(
      referenceArtifact,
      probe.referenceScreenshot,
    );

    const report = visualReportSchema.parse(
      compareVisual({
        request,
        live: probe.live,
        reference: probe.reference,
        snapshot: record.snapshot,
        artifacts: { live: liveArtifact, reference: referenceArtifact },
        now: options.now(),
      }),
    );

    if (!report.error) {
      record.visual = report;

      options.notify();
    }

    return report;
  };
}
