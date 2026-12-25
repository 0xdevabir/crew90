import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("project base", () => {
  it("keeps databases and environment files out of git", () => {
    const ignore = readFileSync(".gitignore", "utf8").split("\n");
    for (const line of ["data/", "*.db", ".env", "!.env.example"]) expect(ignore).toContain(line);
  });

  it("only uses port 3102", () => {
    const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };
    expect(scripts.dev).toContain("-p 3102");
    expect(scripts.start).toContain("-p 3102");
  });
});
