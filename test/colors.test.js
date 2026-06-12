import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTree, leaves } from "../src/tree.js";
import { assignColors, PALETTE } from "../src/colors.js";

const HIER = { levels: ["group", "item"], weight: "value" };

function sampleTree() {
  return buildTree(
    [
      { group: "A", item: "x", value: 10 },
      { group: "A", item: "y", value: 5 },
      { group: "B", item: "z", value: 8 },
    ],
    HIER
  );
}

test("groups get palette colors in weight order, stable across runs", () => {
  const t1 = sampleTree();
  const t2 = sampleTree();
  assignColors(t1, { overrides: {} }, HIER.levels);
  assignColors(t2, { overrides: {} }, HIER.levels);
  assert.equal(t1.children[0].color, PALETTE[0]);
  assert.equal(t1.children[1].color, PALETTE[1]);
  assert.deepEqual(
    leaves(t1).map((l) => l.color),
    leaves(t2).map((l) => l.color)
  );
});

test("sibling leaves get distinct shades of the group color", () => {
  const tree = sampleTree();
  assignColors(tree, { overrides: {} }, HIER.levels);
  const a = tree.children.find((c) => c.name === "A");
  const [x, y] = a.children;
  assert.notEqual(x.color, y.color);
});

test("overrides replace palette colors", () => {
  const tree = sampleTree();
  assignColors(tree, { overrides: { B: "#123456" } }, HIER.levels);
  assert.equal(tree.children.find((c) => c.name === "B").color, "#123456");
});

test("a non-level color key colors leaves by key value", () => {
  const tree = buildTree(
    [
      { group: "A", item: "x", value: 10, kind: "k1" },
      { group: "B", item: "z", value: 8, kind: "k1" },
      { group: "A", item: "y", value: 5, kind: "k2" },
    ],
    { ...HIER, colorKey: "kind" }
  );
  assignColors(tree, { key: "kind", overrides: {} }, HIER.levels);
  const byName = Object.fromEntries(leaves(tree).map((l) => [l.name, l.color]));
  assert.equal(byName.x, byName.z); // same kind, same color
  assert.notEqual(byName.x, byName.y);
});
