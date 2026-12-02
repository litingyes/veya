import {
  type ComponentNode,
  type ContextComponent,
  type JsonObject,
} from "@veya/protocol";

export function projectComponents(nodes: ComponentNode[]) {
  const components: ContextComponent[] = [];

  const visit = (node: ComponentNode, parentId?: string) => {
    const component: ContextComponent = {
      id: node.id,
      type: node.type,
      status: node.status,
      visible: node.visible,
      source: node.source,
    };

    if (parentId) {
      component.parentId = parentId;
    }

    if (node.name) {
      component.name = node.name;
    }

    if (node.purpose) {
      component.purpose = node.purpose;
    }

    if (node.role) {
      component.role = node.role;
    }

    if (node.disabled !== undefined) {
      component.disabled = node.disabled;
    }

    if (node.loading !== undefined) {
      component.loading = node.loading;
    }

    if (node.dataStatus) {
      component.dataStatus = node.dataStatus;
    }

    components.push(component);

    for (const child of node.children ?? []) {
      visit(child, node.id);
    }
  };

  for (const node of nodes) {
    visit(node);
  }

  return components;
}

export function stateEntries(state: JsonObject) {
  return Object.entries(state).toSorted(([left], [right]) =>
    left.localeCompare(right),
  );
}
