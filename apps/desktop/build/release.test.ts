import { describe, expect, it } from "vite-plus/test";
import {
  artifactNames,
  nextReleaseVersion,
  releaseVersion,
} from "./release.ts";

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

describe("next release version", () => {
  it("accepts a greater version", () => {
    expect(nextReleaseVersion("0.1.0", "0.2.0")).toBe("0.2.0");

    expect(nextReleaseVersion("0.2.0", "0.2.1")).toBe("0.2.1");

    expect(nextReleaseVersion("0.9.0", "1.0.0")).toBe("1.0.0");
  });

  it("rejects the same or a lower version", () => {
    expect(() => nextReleaseVersion("0.2.0", "0.2.0")).toThrow(
      "must be greater",
    );

    expect(() => nextReleaseVersion("0.2.0", "0.1.9")).toThrow(
      "must be greater",
    );
  });

  it("rejects a malformed or prerelease version", () => {
    expect(() => nextReleaseVersion("0.1.0", "0.2")).toThrow(
      "major.minor.patch",
    );

    expect(() => nextReleaseVersion("0.1.0", "0.2.0-beta.1")).toThrow(
      "major.minor.patch",
    );

    expect(() => nextReleaseVersion("0.1", "0.2.0")).toThrow(
      "major.minor.patch",
    );
  });
});
