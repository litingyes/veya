import { describe, expect, it } from "vite-plus/test";
import { veyaPlugin } from "./index.ts";

const id = `${process.cwd()}/apps/demo/src/Card.tsx`;

describe("veya plugin", () => {
  it("serves the client module with the configured hub", () => {
    const plugin = veyaPlugin({
      hubUrl: "ws://127.0.0.1:7317/v1/runtime",
      appName: "demo",
    });

    const resolved = plugin.resolveId("virtual:veya-client");
    const source = resolved ? plugin.load(resolved) : null;

    expect(source).toContain("ws://127.0.0.1:7317/v1/runtime");
    expect(source).toContain("createRuntime");
    expect(plugin.resolveId("some-other-module")).toBeNull();
  });

  it("injects the client script into the document head", () => {
    const plugin = veyaPlugin();
    const tags = plugin.transformIndexHtml();

    expect(tags[0]?.tag).toBe("script");
    expect(tags[0]?.children).toContain('import "virtual:veya-client"');
  });

  it("injects nothing when disabled", () => {
    const plugin = veyaPlugin({ enabled: false });

    expect(plugin.transformIndexHtml()).toEqual([]);
    expect(plugin.transform("<div />", id)).toBeNull();
  });

  it("annotates jsx during transform", () => {
    const plugin = veyaPlugin();

    const result = plugin.transform(
      `export function Card() {
  return <div>hello</div>;
}
`,
      id,
    );

    expect(result?.code).toContain("data-veya-loc=");
  });
});
