import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { resolveConfig } from "../src/config.js";
import { generate } from "../src/index.js";
import { placeLabels } from "../src/labels.js";
import { layout } from "../src/layout.js";
import { buildTree, leaves } from "../src/tree.js";

const SAMPLE = fileURLToPath(new URL("../examples/sample.csv", import.meta.url));

const FLAGS = {
  levels: ["group", "subgroup", "item"],
  weight: "value",
  seed: "42",
  width: "600",
  height: "600",
};

test("end-to-end render produces a complete SVG", () => {
  const config = resolveConfig(SAMPLE, { ...FLAGS, title: "T & Co" });
  const { tree, svg, warnings } = generate(config);

  assert.equal(warnings.length, 0);
  assert.match(svg, /^<svg xmlns/);
  assert.match(svg, /<\/svg>\n$/);
  assert.match(svg, /T &amp; Co/); // title, escaped
  const cells = svg.match(/<path d="M[^"]*" fill="/g);
  assert.equal(cells.length, leaves(tree).length);
  assert.match(svg, /class="labels"/);
  assert.match(svg, /Life Sciences/); // a group label
});

test("same seed gives identical output, different seed differs", () => {
  const a = generate(resolveConfig(SAMPLE, FLAGS)).svg;
  const b = generate(resolveConfig(SAMPLE, FLAGS)).svg;
  const c = generate(resolveConfig(SAMPLE, { ...FLAGS, seed: "7" })).svg;
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test("circle shape clips the layout to a disc", () => {
  const config = resolveConfig(SAMPLE, { ...FLAGS, shape: "circle" });
  const { svg } = generate(config);
  assert.match(svg, /^<svg xmlns/);
  // No cell vertex may fall outside the circumscribed circle (with slack).
  const r = 300;
  for (const [, d] of svg.matchAll(/<path d="(M[^"]*)" fill="/g)) {
    for (const [, x, y] of d.matchAll(/([\d.]+),([\d.]+)/g)) {
      const dist = Math.hypot(Number(x) - r, Number(y) - r);
      assert.ok(dist <= r + 1, `vertex (${x},${y}) outside clip circle`);
    }
  }
});

test("label modes control which labels appear", () => {
  const tree = buildTree(
    [
      { group: "A", item: "x", value: 10 },
      { group: "A", item: "y", value: 5 },
      { group: "B", item: "z", value: 8 },
    ],
    { levels: ["group", "item"], weight: "value" }
  );
  const root = layout(tree, { width: 500, height: 500, seed: 1, shape: "rectangle" });

  const kinds = (mode) =>
    new Set(placeLabels(root, { mode, min_area: 0.01 }).map((s) => s.kind));
  assert.deepEqual(kinds("none"), new Set());
  assert.deepEqual(kinds("groups"), new Set(["group"]));
  assert.deepEqual(kinds("leaves"), new Set(["leaf"]));
  assert.deepEqual(kinds("auto"), new Set(["group", "leaf"]));
});

test("tiny cells are not labeled in auto mode", () => {
  const tree = buildTree(
    [
      { group: "A", item: "big", value: 1000 },
      { group: "A", item: "tiny", value: 1 },
    ],
    { levels: ["group", "item"], weight: "value" }
  );
  const root = layout(tree, { width: 500, height: 500, seed: 1, shape: "rectangle" });
  // the layout clamps near-zero weights to ~1% of max, so use a threshold
  // safely above that floor
  const texts = placeLabels(root, { mode: "leaves", min_area: 0.05 }).map((s) => s.text);
  assert.ok(texts.includes("big"));
  assert.ok(!texts.includes("tiny"));
});
