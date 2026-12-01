import { render } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { createRuntime } from "@veya/runtime";
import { VeyaProvider } from "./VeyaProvider.tsx";
import { useVeyaState } from "./useVeyaState.ts";

function Widget(props: { value: unknown }) {
  useVeyaState("dashboard", props.value);

  return <span />;
}

describe("useVeyaState", () => {
  it("publishes a value, then only the keys that change", () => {
    const runtime = createRuntime({ sessionId: "ses_state" });

    const view = render(
      <VeyaProvider runtime={runtime}>
        <Widget value={{ loading: true, count: 0 }} />
      </VeyaProvider>,
    );

    view.rerender(
      <VeyaProvider runtime={runtime}>
        <Widget value={{ loading: false, count: 0 }} />
      </VeyaProvider>,
    );

    const changes = runtime
      .events()
      .filter((event) => event.type === "state.changed");

    expect(changes.map((event) => event.payload.path)).toEqual([
      "dashboard",
      "dashboard.loading",
    ]);

    expect(runtime.state()).toEqual({
      dashboard: { loading: false, count: 0 },
    });
  });

  it("publishes nothing when the value is unchanged", () => {
    const runtime = createRuntime({ sessionId: "ses_state" });

    const view = render(
      <VeyaProvider runtime={runtime}>
        <Widget value={{ loading: true }} />
      </VeyaProvider>,
    );

    view.rerender(
      <VeyaProvider runtime={runtime}>
        <Widget value={{ loading: true }} />
      </VeyaProvider>,
    );

    const changes = runtime
      .events()
      .filter((event) => event.type === "state.changed");

    expect(changes).toHaveLength(1);
  });
});
