import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, copyFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startPreview } from "../src/preview.js";

const SAMPLE = fileURLToPath(new URL("../examples/sample.csv", import.meta.url));
const FLAGS = { levels: ["group", "subgroup", "item"], weight: "value", width: "400", height: "400" };

const servers = [];
after(() => servers.forEach((s) => s.close()));

function serve(input, flags) {
  const server = startPreview(input, flags);
  servers.push(server);
  return new Promise((resolve) => {
    server.listen(0, () => resolve(`http://localhost:${server.address().port}`));
  });
}

function tmpConfig() {
  const dir = mkdtempSync(join(tmpdir(), "vt-preview-"));
  copyFileSync(SAMPLE, join(dir, "sample.csv"));
  const path = join(dir, "fig.yml");
  writeFileSync(
    path,
    [
      "# my figure recipe",
      "data: sample.csv",
      "hierarchy:",
      "  levels: [group, subgroup, item]",
      "  weight: value # weight column",
      "figure:",
      "  seed: 42",
      "  width: 400",
      "  height: 400",
    ].join("\n") + "\n"
  );
  return path;
}

test("viewer and figure routes serve the rendered SVG", async () => {
  const base = await serve(SAMPLE, FLAGS);

  const home = await fetch(base + "/");
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Use this seed/);

  const fig = await fetch(base + "/figure.svg?seed=3");
  assert.equal(fig.status, 200);
  assert.match(fig.headers.get("content-type"), /image\/svg\+xml/);
  const svg = await fig.text();
  assert.match(svg, /^<svg xmlns/);

  const again = await (await fetch(base + "/figure.svg?seed=3")).text();
  const other = await (await fetch(base + "/figure.svg?seed=4")).text();
  assert.equal(svg, again);
  assert.notEqual(svg, other);
});

test("grid route renders one thumbnail per seed", async () => {
  const base = await serve(SAMPLE, FLAGS);
  const html = await (await fetch(base + "/grid?n=4&start=10")).text();
  assert.equal(html.match(/figure\.svg\?seed=/g).length, 4);
  assert.match(html, /seed 13/);
});

test("confirm writes the seed into the config, preserving comments", async () => {
  const config = tmpConfig();
  const base = await serve(config, {});
  const res = await fetch(base + "/confirm", {
    method: "POST",
    body: JSON.stringify({ seed: "7" }),
  });
  assert.equal(res.status, 200);
  const text = readFileSync(config, "utf8");
  assert.match(text, /seed: 7\b/);
  assert.match(text, /# my figure recipe/);
  assert.match(text, /# weight column/);
  assert.match(text, /levels: \[group, subgroup, item\]/); // no flow-padding churn

  // the updated config renders with the new seed as the default
  const home = await (await fetch(base + "/")).text();
  assert.match(home, /"7"/);
});

test("confirm without a config file explains the --seed flag", async () => {
  const base = await serve(SAMPLE, FLAGS);
  const res = await fetch(base + "/confirm", {
    method: "POST",
    body: JSON.stringify({ seed: "9" }),
  });
  assert.equal(res.status, 400);
  assert.match(await res.text(), /--seed 9/);
});

test("config errors surface as readable responses", async () => {
  const config = tmpConfig();
  writeFileSync(config, "data: sample.csv\nhierarchy: {weight: value}\n");
  const base = await serve(config, {});
  const res = await fetch(base + "/figure.svg?seed=1");
  assert.equal(res.status, 422);
  assert.match(await res.text(), /hierarchy.levels is required/);
});
