/**
 * Render a laid-out hierarchy plus label specs to an SVG string.
 *
 * Structure: background, leaf cell fills, cell borders (drawn shallow-last
 * so group borders sit on top, with stroke width decreasing by depth),
 * labels, then optional title/subtitle in a header band above the chart.
 */
export function renderSvg(root, labelSpecs, figure) {
  const headerH = figure.title ? (figure.subtitle ? 70 : 46) : 0;
  const width = figure.width;
  const height = figure.height + headerH;

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
      `viewBox="0 0 ${width} ${height}" font-family="${esc(figure.font_family)}">`
  );

  if (figure.background && figure.background !== "transparent") {
    parts.push(`  <rect width="${width}" height="${height}" fill="${esc(figure.background)}"/>`);
  }
  if (figure.title) {
    parts.push(
      `  <text x="${width / 2}" y="30" text-anchor="middle" font-size="22" ` +
        `font-weight="600" fill="#1a1a1a">${esc(figure.title)}</text>`
    );
    if (figure.subtitle) {
      parts.push(
        `  <text x="${width / 2}" y="54" text-anchor="middle" font-size="14" ` +
          `fill="#555">${esc(figure.subtitle)}</text>`
      );
    }
  }

  parts.push(`  <g transform="translate(0,${headerH})">`);

  parts.push(`    <g class="cells">`);
  for (const leaf of root.leaves()) {
    parts.push(
      `      <path d="${path(leaf.polygon)}" fill="${leaf.data.color ?? "#ccc"}">` +
        `<title>${esc(leaf.data.name)}: ${fmt(leaf.data.weight)} (${pct(leaf.data.share)})</title></path>`
    );
  }
  parts.push(`    </g>`);

  parts.push(`    <g class="borders" fill="none" stroke="#333" stroke-linejoin="round">`);
  const maxDepth = root.height;
  for (let depth = maxDepth; depth >= 0; depth--) {
    const w = borderWidth(depth);
    const ds = root.descendants().filter((n) => n.depth === depth);
    const d = ds.map((n) => path(n.polygon)).join(" ");
    parts.push(`      <path stroke-width="${w}" d="${d}"/>`);
  }
  parts.push(`    </g>`);

  if (labelSpecs.length) {
    parts.push(`    <g class="labels" text-anchor="middle">`);
    for (const s of labelSpecs) {
      const style =
        s.kind === "group"
          ? `font-size="${s.fontSize}" font-weight="600" fill="#fff" ` +
            `stroke="rgba(0,0,0,0.4)" stroke-width="${(s.fontSize * 0.1).toFixed(1)}" paint-order="stroke"`
          : `font-size="${s.fontSize}" fill="${s.onDark ? "#f5f5f5" : "#1a1a1a"}"`;
      parts.push(
        `      <text x="${round(s.x)}" y="${round(s.y)}" dy="0.35em" ${style}>${esc(s.text)}</text>`
      );
    }
    parts.push(`    </g>`);
  }

  parts.push(`  </g>`);
  parts.push(`</svg>`);
  return parts.join("\n") + "\n";
}

function borderWidth(depth) {
  return Math.max(0.5, 3.2 - depth * 1.1);
}

function path(polygon) {
  return "M" + polygon.map(([x, y]) => `${round(x)},${round(y)}`).join("L") + "Z";
}

function round(v) {
  return Math.round(v * 100) / 100;
}

function fmt(v) {
  return Number.isInteger(v) ? String(v) : v.toPrecision(4);
}

function pct(share) {
  return `${(share * 100).toFixed(1)}%`;
}

function esc(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
