import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { resolveConfig } from "./config.js";
import { loadCsv } from "./data.js";
import { buildTree } from "./tree.js";
import { assignColors } from "./colors.js";
import { layout } from "./layout.js";
import { placeLabels } from "./labels.js";
import { renderSvg } from "./svg.js";

export { resolveConfig, DEFAULTS, ConfigError } from "./config.js";
export { loadCsv, parseRows, DataError } from "./data.js";
export { buildTree, treeDepth, leaves } from "./tree.js";
export { assignColors, PALETTE } from "./colors.js";
export { layout, seededPrng } from "./layout.js";
export { placeLabels } from "./labels.js";
export { renderSvg } from "./svg.js";

/**
 * Run the full pipeline for a resolved config.
 * Returns { tree, svg, warnings } without touching the filesystem outputs.
 */
export function generate(config) {
  const { rows, warnings } = loadCsv(config.data, config.hierarchy);
  const tree = buildTree(rows, config.hierarchy);
  assignColors(tree, config.colors, config.hierarchy.levels);
  const root = layout(tree, config.figure, config.layout);
  const labels = placeLabels(root, config.labels);
  const svg = renderSvg(root, labels, config.figure);
  return { tree, svg, warnings };
}

/** Write configured outputs (svg, json). Returns the paths written. */
export function writeOutputs(config, { tree, svg }) {
  const written = [];
  const write = (path, content) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
    written.push(path);
  };
  if (config.output.svg) write(config.output.svg, svg);
  if (config.output.json) write(config.output.json, JSON.stringify(tree, null, 2) + "\n");
  return written;
}

/**
 * One-call API mirroring the CLI:
 *
 *   render({ data: "data.csv", levels: ["group", "item"],
 *            weight: "value", output: "figure.svg", seed: 7 })
 *
 * `data` may also be a YAML config path; other options override it.
 * Returns { tree, svg, warnings, written }.
 */
export function render(options) {
  const { data, ...flags } = options;
  const config = resolveConfig(data, flags);
  const result = generate(config);
  const written = writeOutputs(config, result);
  return { ...result, written };
}
