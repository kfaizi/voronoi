/**
 * Build the normalized tree from flat rows.
 *
 * Each row becomes a leaf at the path given by the hierarchy's level
 * columns; duplicate paths have their weights summed. Internal weights are
 * computed from children, shares are relative to the root total, and
 * children are sorted by descending weight.
 */
export function buildTree(rows, hierarchy) {
  const { levels, weight, label, colorKey } = hierarchy;
  const root = { name: "root", children: [] };

  for (const row of rows) {
    let node = root;
    for (const level of levels) {
      const name = row[level].trim();
      let child = (node.children ??= []).find((c) => c.name === name);
      if (!child) {
        child = { name, children: [] };
        node.children.push(child);
      }
      node = child;
    }
    // `node` is now the leaf for this row; all leaves sit at the same
    // depth (levels.length), so a leaf can never also be a parent
    node.weight = (node.weight ?? 0) + row[weight];
    if (label && row[label]) node.label = row[label];
    if (colorKey && row[colorKey]) node.colorKey = row[colorKey];
    delete node.children;
  }

  aggregate(root);
  sortByWeight(root);
  computeShares(root, root.weight);
  return root;
}

function aggregate(node) {
  if (!node.children) return node.weight;
  node.weight = node.children.reduce((sum, c) => sum + aggregate(c), 0);
  return node.weight;
}

function sortByWeight(node) {
  if (!node.children) return;
  node.children.sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name));
  node.children.forEach(sortByWeight);
}

function computeShares(node, total) {
  node.share = node.weight / total;
  node.children?.forEach((c) => computeShares(c, total));
}

/** Depth of the deepest leaf (root = 0). */
export function treeDepth(node) {
  return node.children ? 1 + Math.max(...node.children.map(treeDepth)) : 0;
}

/** All leaves, in tree order. */
export function leaves(node) {
  return node.children ? node.children.flatMap(leaves) : [node];
}
