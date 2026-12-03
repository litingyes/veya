import { describe, expect, it } from "vite-plus/test";
import { artifactNames, releaseVersion } from "./release.ts";

describe("release version", () => {
  it("accepts a version with a matching tag", () => {
    expect(releaseVersion("0.1.0", "v0.1.0")).toBe("0.1.0");
  });

  it("accepts a local build without a tag", () => {
    expect(releaseVersion("0.1.0")).toBe("0.1.0");
  });

  it("rejects a tag that does not match the app version", () => {
    expect(() => releaseVersion("0.1.0", "v0.2.0")).toThrow("v0.2.0");
  });

  it("rejects a prerelease version", () => {
    expect(() => releaseVersion("0.1.0-beta.1")).toThrow("major.minor.patch");
  });
});

describe("release artifacts", () => {
  it("names the zip and dmg for the platform and arch", () => {
    expect(artifactNames("0.1.0", "arm64")).toEqual({
      zip: "Veya-0.1.0-macos-arm64.zip",
      dmg: "Veya-0.1.0-macos-arm64.dmg",
    });
  });
});
