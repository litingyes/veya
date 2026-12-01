import {
  PROTOCOL_VERSION,
  snapshotSchema,
  type ChannelStatus,
  type ComponentNode,
  type Diagnostics,
  type JsonObject,
  type Viewport,
} from "@veya/protocol";

export interface SnapshotInput {
  sessionId: string;
  capturedAt: number;
  url: string;
  route: string;
  screen?: string;
  viewport: Viewport;
  components: ComponentNode[];
  state: JsonObject;
  diagnostics: Diagnostics;
  channel: ChannelStatus;
}

export function buildSnapshot(input: SnapshotInput) {
  return snapshotSchema.parse({
    protocolVersion: PROTOCOL_VERSION,
    ...input,
  });
}
