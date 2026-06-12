# voronoi-treemap

Hierarchical treemaps with Voronoi tessellation, rendered to publication-quality
SVG from flat CSV data. Layouts are deterministic for a given seed — no browser,
no manual refresh-until-it-looks-good.

Built on [d3-voronoi-treemap](https://github.com/Kcnarf/d3-voronoi-treemap),
which runs directly in Node; the SVG is generated as a plain string.

## Install

```bash
npm install        # from a clone
npm link           # optional: make `voronoi-treemap` available on PATH
```

Requires Node >= 18.

## Quick render

```bash
voronoi-treemap render data.csv \
  --levels group subgroup item \
  --weight value \
  --output figure.svg
```

The level columns define the hierarchy from root-adjacent to leaf; each row is
one leaf cell whose area is proportional to the weight column. Rows with the
same path are summed; zero-weight rows are dropped with a warning.

## Config-driven render

For reusable figure recipes, put everything in a YAML file
(see `examples/sample.yml`):

```yaml
data: sample.csv

hierarchy:
  levels: [group, subgroup, item]
  weight: value
  # label: pretty_name        # optional display-label column

figure:
  title: Research Funding by Field
  subtitle: Cell area is proportional to funding
  width: 1000
  height: 1000
  seed: 42                    # any string or number; fixes the layout
  shape: circle               # rectangle | circle
  background: white

colors:
  strategy: grouped           # palette per top-level group, shaded children
  # key: category             # color by another column instead
  # overrides: {Engineering: "#b07aa1"}

labels:
  mode: auto                  # none | groups | leaves | auto
  min_area: 0.008             # min cell share of total area for a leaf label

output:
  svg: ../figs/sample.svg
  json: ../figs/sample.tree.json   # normalized tree, for inspection/reuse
```

```bash
voronoi-treemap render examples/sample.yml
```

Paths inside a config file are resolved relative to the file. CLI flags
override config values (`--seed 7` to try another layout, etc.).

## Other commands

```bash
voronoi-treemap validate figure.yml       # check config + data + layout, no output
voronoi-treemap build-json figure.yml     # print the normalized tree JSON
```

## API

The same pipeline is available programmatically:

```js
import { render } from "voronoi-treemap";

const { tree, svg } = render({
  data: "data.csv",
  levels: ["group", "subgroup", "item"],
  weight: "value",
  output: "figure.svg",
  seed: 42,
});
```

Lower-level pieces (`loadCsv`, `buildTree`, `assignColors`, `layout`,
`placeLabels`, `renderSvg`) are exported individually for custom pipelines.

## Behavior notes

- **Determinism**: the layout uses a seeded PRNG; the same data + config +
  seed always produces byte-identical SVG.
- **Colors**: top-level groups get distinct palette colors; descendants get
  the group color with luminance variation so siblings are distinguishable
  but stay visually associated.
- **Labels**: sized to their cell and suppressed when too small to read
  (`labels.min_area`), when they would not fit, or when they would collide
  with a group label. Leaf text flips to white on dark cells.
- **Borders**: stroke width decreases with depth, so group boundaries read
  as the strongest lines.

## Development

```bash
npm test    # node --test
```

`SPEC.md` is the original design document; this implementation follows its
initial milestone but renders in pure Node rather than via headless Chromium.
