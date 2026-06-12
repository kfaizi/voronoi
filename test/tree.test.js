import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRows, DataError } from "../src/data.js";
import { buildTree, treeDepth, leaves } from "../src/tree.js";

const HIER = { levels: ["group", "item"], weight: "value" };

function rows(data) {
  const parsed = data.map((d) => ({ ...d, value: String(d.value) }));
  parsed.columns = Object.keys(data[0]);
  return parsed;
}

test("parseRows coerces weights and keeps valid rows", () => {
  const { rows: out, warnings } = parseRows(
    rows([{ group: "A", item: "x", value: "10" }]),
    HIER
  );
  assert.equal(out.length, 1);
  assert.equal(out[0].value, 10);
  assert.equal(warnings.length, 0);
});

test("parseRows rejects missing columns", () => {
  assert.throws(
    () => parseRows(rows([{ group: "A", value: "1" }]), HIER),
    (err) => err instanceof DataError && /missing column 'item'/.test(err.message)
  );
});

test("parseRows rejects non-numeric and negative weights", () => {
  assert.throws(
    () => parseRows(rows([{ group: "A", item: "x", value: "abc" }]), HIER),
    /non-numeric/
  );
  assert.throws(
    () => parseRows(rows([{ group: "A", item: "x", value: "-2" }]), HIER),
    /negative weight/
  );
});

test("parseRows drops zero-weight rows with a warning", () => {
  const { rows: out, warnings } = parseRows(
    rows([
      { group: "A", item: "x", value: "0" },
      { group: "A", item: "y", value: "5" },
    ]),
    HIER
  );
  assert.equal(out.length, 1);
  assert.match(warnings[0], /zero weight/);
});

test("parseRows rejects empty level values", () => {
  assert.throws(
    () => parseRows(rows([{ group: " ", item: "x", value: "1" }]), HIER),
    /empty value in level column 'group'/
  );
});

test("buildTree aggregates weights and computes shares", () => {
  const tree = buildTree(
    [
      { group: "A", item: "x", value: 10 },
      { group: "A", item: "y", value: 5 },
      { group: "B", item: "z", value: 5 },
    ],
    HIER
  );
  assert.equal(tree.weight, 20);
  assert.equal(tree.share, 1);
  const a = tree.children.find((c) => c.name === "A");
  assert.equal(a.weight, 15);
  assert.equal(a.share, 0.75);
  assert.equal(treeDepth(tree), 2);
  assert.equal(leaves(tree).length, 3);
});

test("buildTree sorts children by descending weight", () => {
  const tree = buildTree(
    [
      { group: "B", item: "z", value: 1 },
      { group: "A", item: "x", value: 10 },
    ],
    HIER
  );
  assert.deepEqual(
    tree.children.map((c) => c.name),
    ["A", "B"]
  );
});

test("buildTree sums duplicate paths", () => {
  const tree = buildTree(
    [
      { group: "A", item: "x", value: 3 },
      { group: "A", item: "x", value: 4 },
    ],
    HIER
  );
  assert.equal(leaves(tree).length, 1);
  assert.equal(leaves(tree)[0].weight, 7);
});

test("buildTree carries label and colorKey columns onto leaves", () => {
  const tree = buildTree(
    [{ group: "A", item: "x", value: 1, pretty: "X!", kind: "k1" }],
    { ...HIER, label: "pretty", colorKey: "kind" }
  );
  const [leaf] = leaves(tree);
  assert.equal(leaf.label, "X!");
  assert.equal(leaf.colorKey, "k1");
});
