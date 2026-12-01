import { describe, expect, it } from "vite-plus/test";
import { annotateJsx } from "./source.ts";

const file = `${process.cwd()}/apps/demo/src/Card.tsx`;

describe("jsx annotation", () => {
  it("stamps a host element with its file, position and owner", () => {
    const result = annotateJsx(
      `export function Card() {
  return <div className="card">hello</div>;
}
`,
      file,
    );

    expect(result?.code).toContain(
      'data-veya-loc="apps/demo/src/Card.tsx:2:10"',
    );

    expect(result?.code).toContain('data-veya-comp="Card"');
  });

  it("leaves component elements alone", () => {
    const result = annotateJsx(
      `export function Card() {
  return <Panel title="x" />;
}
`,
      file,
    );

    expect(result).toBeNull();
  });

  it("annotates host children of a component element", () => {
    const result = annotateJsx(
      `export const Shell = () => (
  <Panel>
    <button type="button">Open</button>
  </Panel>
);
`,
      file,
    );

    expect(result?.code).toContain("data-veya-loc=");
    expect(result?.code).toContain('data-veya-comp="Shell"');
  });

  it("does not annotate the same element twice", () => {
    const first = annotateJsx(
      `export function Card() {
  return <div className="card">hello</div>;
}
`,
      file,
    );

    const second = annotateJsx(first?.code ?? "", file);

    expect(first?.code.match(/data-veya-loc/g)).toHaveLength(1);
    expect(second).toBeNull();
  });

  it("ignores files that are not jsx", () => {
    expect(
      annotateJsx("export const a = 1;", `${process.cwd()}/src/a.ts`),
    ).toBeNull();
  });
});
