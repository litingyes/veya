import { beforeEach, describe, expect, it } from "vite-plus/test";
import { createRegistry } from "./registry.ts";

function mount(html: string) {
  document.body.innerHTML = html;

  return document.body;
}

const geometry = (element: Element) => {
  const box = element.getAttribute("data-test-box") ?? "0,0,0,0";
  const [x, y, width, height] = box.split(",").map(Number);

  return { x: x ?? 0, y: y ?? 0, width: width ?? 0, height: height ?? 0 };
};

describe("node registry", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("nests a registered child under its registered parent", () => {
    mount(
      `<section data-veya-loc="src/panel.tsx:3:2" data-test-box="0,0,400,300">
         <button data-veya-loc="src/panel.tsx:9:4" data-test-box="16,16,120,32"></button>
       </section>`,
    );

    const registry = createRegistry({ geometry });
    const section = document.querySelector("section") ?? document.body;
    const button = document.querySelector("button") ?? document.body;

    registry.register({ id: "panel", type: "Panel" }, section);

    registry.register({ id: "panel.submit", type: "Submit" }, button);

    const tree = registry.tree();

    expect(tree).toHaveLength(1);
    expect(tree[0]?.id).toBe("panel");

    expect(tree[0]?.children?.map((child) => child.id)).toEqual([
      "panel.submit",
    ]);
  });

  it("reads the source from the nearest annotated ancestor", () => {
    mount(
      `<section data-veya-loc="src/panel.tsx:3:2"><button></button></section>`,
    );

    const registry = createRegistry({ geometry });
    const button = document.querySelector("button") ?? document.body;

    registry.register({ id: "panel.submit", type: "Submit" }, button);

    expect(registry.tree()[0]?.source).toEqual({
      file: "src/panel.tsx",
      line: 3,
      column: 2,
    });
  });

  it("reports a null source instead of inventing one", () => {
    mount(`<div><button></button></div>`);

    const registry = createRegistry({ geometry });
    const button = document.querySelector("button") ?? document.body;

    registry.register({ id: "bare", type: "Bare" }, button);

    expect(registry.tree()[0]?.source).toBeNull();
  });

  it("carries purpose, role and data status into the node", () => {
    mount(
      `<button data-veya-status="loading" data-test-box="0,0,40,40" disabled></button>`,
    );

    const registry = createRegistry({ geometry });
    const button = document.querySelector("button") ?? document.body;

    registry.register(
      {
        id: "project.create",
        type: "CreateProject",
        purpose: "Create a new project",
        role: "primary-action",
      },
      button,
    );

    const node = registry.tree()[0];

    expect(node?.purpose).toBe("Create a new project");
    expect(node?.role).toBe("primary-action");
    expect(node?.dataStatus).toBe("loading");
    expect(node?.loading).toBe(true);
    expect(node?.disabled).toBe(true);
  });

  it("drops an unmounted node", () => {
    mount(`<div><button></button></div>`);

    const registry = createRegistry({ geometry });
    const button = document.querySelector("button") ?? document.body;

    registry.register({ id: "gone", type: "Gone" }, button);

    button.remove();

    expect(registry.tree()).toEqual([]);
    expect(registry.size()).toBe(1);
  });
});
