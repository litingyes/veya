import {
  type ComponentNode,
  type ContextCapabilities,
  type Snapshot,
} from "@veya/protocol";

function hasSource(nodes: ComponentNode[]): boolean {
  return nodes.some(
    (node) => node.source !== null || hasSource(node.children ?? []),
  );
}

export function capabilitiesOf(snapshot: Snapshot) {
  const runtime = snapshot.channel.runtime;
  const outline = snapshot.outline ?? [];

  return {
    evidence: runtime ? "white-box" : "black-box",
    runtime,
    cdp: snapshot.channel.cdp,
    components: snapshot.components.length > 0,
    state: Object.keys(snapshot.state).length > 0,
    source: hasSource(snapshot.components),
    outline: !runtime && outline.length > 0,
  } satisfies ContextCapabilities;
}
