import { hcl } from "d3-color";
import { leaves } from "./tree.js";

// Tableau 10: distinct, high-contrast but restrained.
export const PALETTE = [
  "#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f",
  "#edc948", "#b07aa1", "#ff9da7", "#9c755f", "#bab0ac",
];

/**
 * Grouped color strategy. By default each top-level group gets a palette
 * color and descendants get that color with deterministic luminance
 * variation, so siblings are distinguishable but stay visually associated.
 *
 * If `colors.key` names a column other than the top level, leaves are
 * colored directly by their key value (carried as `colorKey` by buildTree).
 *
 * Mutates the tree, setting `color` on nodes. Explicit `overrides`
 * (name -> color) win over the palette.
 */
export function assignColors(root, colors, levels) {
  const { overrides = {} } = colors;
  const assigned = new Map();
  const colorOf = (key) => {
    if (!assigned.has(key)) {
      assigned.set(key, overrides[key] ?? PALETTE[assigned.size % PALETTE.length]);
    }
    return assigned.get(key);
  };

  if (colors.key && colors.key !== levels[0]) {
    for (const leaf of leaves(root)) {
      leaf.color = colorOf(leaf.colorKey ?? leaf.name);
    }
    return;
  }

  for (const group of root.children ?? []) {
    group.color = colorOf(group.name);
    spread(group, 14);
  }
}

// Vary luminance across siblings, shrinking the amplitude at each depth.
function spread(node, amplitude) {
  if (!node.children) return;
  const n = node.children.length;
  node.children.forEach((child, i) => {
    const t = n === 1 ? 0 : i / (n - 1) - 0.5; // -0.5 .. 0.5
    const c = hcl(node.color);
    c.l = Math.max(15, Math.min(95, c.l + t * 2 * amplitude));
    child.color = c.formatHex();
    spread(child, amplitude * 0.6);
  });
}
