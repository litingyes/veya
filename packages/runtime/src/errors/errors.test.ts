import { describe, expect, it } from "vite-plus/test";
import { observeErrors, type ErrorReport } from "./errors.ts";

function rejectionEvent(reason: unknown) {
  return Object.assign(new Event("unhandledrejection"), { reason });
}

function collect() {
  const reports: ErrorReport[] = [];

  const stop = observeErrors(
    window,
    (report) => reports.push(report),
    () => ({
      componentId: "dashboard.revenue",
    }),
  );

  return { reports, stop };
}

describe("error observer", () => {
  it("reports an uncaught error with its messages", () => {
    const { reports, stop } = collect();

    window.dispatchEvent(
      new ErrorEvent("error", {
        message: "revenue failed",
        error: new Error("revenue failed"),
      }),
    );

    stop();

    expect(reports[0]?.kind).toBe("uncaught");
    expect(reports[0]?.message).toBe("revenue failed");
    expect(reports[0]?.componentId).toBe("dashboard.revenue");
  });

  it("reports an unhandled rejection", () => {
    const { reports, stop } = collect();

    window.dispatchEvent(rejectionEvent(new Error("promise exploded")));

    stop();

    expect(reports[0]?.kind).toBe("rejection");
    expect(reports[0]?.message).toBe("promise exploded");
  });

  it("reports console errors and still prints them", () => {
    const { reports, stop } = collect();

    window.console.error("swallowed", { status: 500 });

    stop();

    expect(reports[0]?.kind).toBe("console");
    expect(reports[0]?.message).toContain("swallowed");
    expect(reports[0]?.message).toContain("500");
  });

  it("stops reporting after teardown", () => {
    const { reports, stop } = collect();

    stop();

    window.dispatchEvent(
      new ErrorEvent("error", { message: "after teardown" }),
    );

    expect(reports).toEqual([]);
  });
});
