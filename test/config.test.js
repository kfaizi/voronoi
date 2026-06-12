import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { resolveConfig, ConfigError, DEFAULTS } from "../src/config.js";

test("resolveConfig builds a config from CSV path and flags", () => {
  const config = resolveConfig("data.csv", {
    levels: ["a", "b"],
    weight: "w",
    seed: "7",
    width: "800",
    output: "out.svg",
  });
  assert.equal(config.data, "data.csv");
  assert.deepEqual(config.hierarchy.levels, ["a", "b"]);
  assert.equal(config.figure.seed, "7");
  assert.equal(config.figure.width, 800);
  assert.equal(config.figure.height, DEFAULTS.figure.height);
  assert.equal(config.output.svg, "out.svg");
});

test("resolveConfig loads YAML and resolves paths relative to it", () => {
  const dir = mkdtempSync(join(tmpdir(), "vt-"));
  writeFileSync(
    join(dir, "fig.yml"),
    [
      "data: data.csv",
      "hierarchy: {levels: [g, i], weight: v}",
      "figure: {seed: 3}",
      "output: {svg: out/fig.svg}",
    ].join("\n")
  );
  const config = resolveConfig(join(dir, "fig.yml"));
  assert.equal(config.data, resolve(dir, "data.csv"));
  assert.equal(config.output.svg, resolve(dir, "out/fig.svg"));
  assert.equal(config.figure.seed, 3);
});

test("CLI flags override config file values", () => {
  const dir = mkdtempSync(join(tmpdir(), "vt-"));
  writeFileSync(
    join(dir, "fig.yml"),
    ["data: data.csv", "hierarchy: {levels: [g, i], weight: v}", "figure: {seed: 3}"].join("\n")
  );
  const config = resolveConfig(join(dir, "fig.yml"), { seed: "99", labelMode: "none" });
  assert.equal(config.figure.seed, "99");
  assert.equal(config.labels.mode, "none");
});

test("resolveConfig rejects missing hierarchy and bad enums", () => {
  assert.throws(() => resolveConfig("data.csv", { weight: "v" }), ConfigError);
  assert.throws(
    () => resolveConfig("data.csv", { levels: ["a"], weight: "v", shape: "hexagon" }),
    /shape/
  );
  assert.throws(
    () => resolveConfig("data.csv", { levels: ["a"], weight: "v", labelMode: "huge" }),
    /labels.mode/
  );
});
