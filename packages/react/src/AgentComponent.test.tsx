import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { createRuntime } from "@veya/runtime";
import { AgentComponent } from "./AgentComponent.tsx";
import { VeyaProvider } from "./VeyaProvider.tsx";

function setup() {
  const runtime = createRuntime({ sessionId: "ses_react" });

  const view = render(
    <VeyaProvider runtime={runtime}>
      <AgentComponent
        id="project.create"
        name="CreateProject"
        purpose="Create a new project"
        productRole="primary-action"
      >
        <button type="button">Create</button>
      </AgentComponent>
    </VeyaProvider>,
  );

  return { runtime, view };
}

describe("AgentComponent", () => {
  it("renders the semantic attributes an agent reads", () => {
    const { view } = setup();

    const element = view.container.querySelector(
      "[data-veya-id='project.create']",
    );

    expect(element?.getAttribute("data-veya-purpose")).toBe(
      "Create a new project",
    );

    expect(element?.getAttribute("data-veya-role")).toBe("primary-action");
  });

  it("registers the component with purpose and role", () => {
    const { runtime } = setup();
    const node = runtime.inspect().components[0];

    expect(node?.id).toBe("project.create");
    expect(node?.type).toBe("CreateProject");
    expect(node?.purpose).toBe("Create a new project");
    expect(node?.role).toBe("primary-action");
  });

  it("unregisters the component when it unmounts", () => {
    const { runtime, view } = setup();

    view.unmount();

    expect(runtime.inspect().components).toEqual([]);
  });
});
