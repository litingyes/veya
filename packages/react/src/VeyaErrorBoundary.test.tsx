import { render } from "@testing-library/react";
import { type ComponentType } from "react";
import { describe, expect, it } from "vite-plus/test";
import { createRuntime } from "@veya/runtime";
import { VeyaProvider } from "./VeyaProvider.tsx";
import { VeyaErrorBoundary } from "./VeyaErrorBoundary.tsx";

const Boom: ComponentType = () => {
  throw new Error("chart exploded");
};

describe("VeyaErrorBoundary", () => {
  it("renders the fallback and reports the failure with context", () => {
    const runtime = createRuntime({ sessionId: "ses_errors" });

    const view = render(
      <VeyaProvider runtime={runtime}>
        <VeyaErrorBoundary
          id="dashboard.revenue"
          fallback={<p>Revenue unavailable</p>}
        >
          <Boom />
        </VeyaErrorBoundary>
      </VeyaProvider>,
    );

    const report = runtime
      .events()
      .find((event) => event.type === "error.uncaught");

    expect(view.container.textContent).toContain("Revenue unavailable");
    expect(report?.payload.message).toBe("chart exploded");
    expect(report?.payload.componentId).toBe("dashboard.revenue");
  });

  it("renders children while nothing throws", () => {
    const runtime = createRuntime({ sessionId: "ses_errors" });

    const view = render(
      <VeyaProvider runtime={runtime}>
        <VeyaErrorBoundary fallback={<p>unused</p>}>
          <p>Revenue ready</p>
        </VeyaErrorBoundary>
      </VeyaProvider>,
    );

    expect(view.container.textContent).toContain("Revenue ready");
    expect(runtime.events()).toEqual([]);
  });
});
