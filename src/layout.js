import { hierarchy } from "d3-hierarchy";
import { voronoiTreemap } from "d3-voronoi-treemap";

/**
 * Compute the Voronoi treemap layout for a normalized tree.
 * Returns the d3-hierarchy root; every node carries a `polygon`
 * (array of [x, y] vertices) and `data` pointing at the tree node.
 */
export function layout(tree, figure, options = {}) {
  const root = hierarchy(tree)
    .sum((d) => (d.children ? 0 : d.weight))
    .sort((a, b) => b.value - a.value);

  voronoiTreemap()
    .clip(clipPolygon(figure))
    .prng(seededPrng(figure.seed))
    .convergenceRatio(options.convergence ?? 0.01)
    .maxIterationCount(options.max_iterations ?? 200)(root);

  return root;
}

function clipPolygon({ width, height, shape }) {
  if (shape === "circle") {
    const r = Math.min(width, height) / 2;
    const [cx, cy] = [width / 2, height / 2];
    const n = 96;
    return Array.from({ length: n }, (_, i) => {
      const a = (2 * Math.PI * i) / n;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    });
  }
  return [[0, 0], [width, 0], [width, height], [0, height]];
}

/** Deterministic PRNG (mulberry32) keyed by a string or numeric seed. */
export function seededPrng(seed) {
  let a = fnv1a(String(seed));
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
