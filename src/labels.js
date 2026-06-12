import { hcl } from "d3-color";
import { polygonArea, polygonCentroid } from "d3-polygon";

/**
 * Decide label placement for a laid-out hierarchy.
 * Returns specs: { x, y, text, fontSize, kind: 'group' | 'leaf', onDark }.
 *
 * Leaves are labeled at the cell centroid when the cell is large enough
 * (share of total area >= min_area) and the text fits; group labels shrink
 * to fit and are dropped below a readability floor. Leaf labels that would
 * collide with a group label are suppressed. Labels never alter the layout.
 */
export function placeLabels(root, labels) {
  if (labels.mode === "none") return [];

  const totalArea = Math.abs(polygonArea(root.polygon));
  const wantGroups = labels.mode === "groups" || labels.mode === "auto";
  const wantLeaves = labels.mode === "leaves" || labels.mode === "auto";
  const groups = [];
  const leaves = [];

  for (const node of root.descendants()) {
    const isLeaf = !node.children;
    if (isLeaf ? !wantLeaves : !(wantGroups && node.depth === 1)) continue;

    const area = Math.abs(polygonArea(node.polygon));
    if (isLeaf && area / totalArea < labels.min_area) continue;

    const text = node.data.label ?? node.data.name;
    const fontSize = isLeaf
      ? fit(text, node.polygon, area, { scale: 0.14, max: 18, min: 8 })
      : fit(text, node.polygon, area, { scale: 0.2, max: 30, min: 11 });
    if (!fontSize) continue;

    const [x, y] = polygonCentroid(node.polygon);
    const onDark = isLeaf && node.data.color != null && hcl(node.data.color).l < 55;
    (isLeaf ? leaves : groups).push({ x, y, text, fontSize, onDark, kind: isLeaf ? "leaf" : "group" });
  }

  const taken = groups.map(box);
  return [...groups, ...leaves.filter((s) => !taken.some((b) => intersects(box(s), b)))];
}

function box(s) {
  const w = 0.62 * s.fontSize * s.text.length;
  return { x0: s.x - w / 2, x1: s.x + w / 2, y0: s.y - s.fontSize * 0.7, y1: s.y + s.fontSize * 0.7 };
}

function intersects(a, b) {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

// Font size proportional to cell size, shrunk until the text's estimated
// extent fits in the cell's bounding box; null if it can't fit readably.
function fit(text, polygon, area, { scale, max, min }) {
  const xs = polygon.map((p) => p[0]);
  const ys = polygon.map((p) => p[1]);
  const boxW = Math.max(...xs) - Math.min(...xs);
  const boxH = Math.max(...ys) - Math.min(...ys);

  let size = Math.min(max, Math.sqrt(area) * scale);
  size = Math.min(size, (0.8 * boxW) / (0.62 * text.length), 0.5 * boxH);
  return size >= min ? Math.round(size * 10) / 10 : null;
}
