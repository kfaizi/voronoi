# Hierarchical Voronoi Treemap Generator

## Purpose

Build a general-purpose plotting utility for generating hierarchical Voronoi treemaps from weighted data. The tool should make it easy to turn flat tabular data or nested tree data into publication-quality static figures, while also supporting reproducible layouts, configurable styling, and reusable figure recipes.

The core promise is:

```bash
voronoi-treemap data.csv \
  --levels group subgroup item \
  --weight value \
  --output figure.svg
```

The default experience should produce a useful figure with minimal configuration. Advanced users should be able to control hierarchy, labels, color assignment, typography, output size, layout seed, and export formats through a configuration file.

## Product Goals

- Generate hierarchical Voronoi treemaps from common data formats.
- Provide a simple command-line workflow for quick figure generation.
- Support configuration files for reproducible, polished figures.
- Produce static SVG as the primary output.
- Preserve deterministic layout behavior through an explicit seed.
- Keep domain-specific data transformation outside the core renderer.
- Make color and label behavior predictable, configurable, and reusable.

## Non-Goals

- Do not build a dashboarding framework.
- Do not require users to hand-author nested JSON for common use cases.
- Do not hard-code assumptions about any scientific, business, or application domain.
- Do not make the plotting engine depend on one-off preprocessing scripts.
- Do not prioritize interactive analysis before static figure generation is solid.

## Primary Workflows

### Quick Render

Render a figure directly from a CSV file:

```bash
voronoi-treemap render data.csv \
  --levels group subgroup item \
  --weight value \
  --output figure.svg
```

### Config-Driven Render

Render from a reusable configuration file:

```bash
voronoi-treemap render figure.yml
```

### Validation

Validate data and configuration without rendering:

```bash
voronoi-treemap validate figure.yml
```

### Intermediate JSON Export

Build the normalized tree specification for inspection, reuse, or debugging:

```bash
voronoi-treemap build-json figure.yml --output build/tree.json
```

### Preview

Start a local browser preview for tuning layout, labels, and styling:

```bash
voronoi-treemap preview figure.yml
```

## Input Data

The first-class input format should be flat tabular data. CSV support is the initial priority.

Example:

```csv
group,subgroup,item,value
A,A1,Alpha,10
A,A1,Beta,5
A,A2,Gamma,12
B,B1,Delta,7
B,B2,Epsilon,3
```

The user specifies:

- hierarchy columns, ordered from root-adjacent to leaf
- numeric weight column
- optional display label column
- optional color key column
- optional metadata columns

Nested JSON can be supported later as a direct input format for users who already have hierarchical data.

## Normalized Tree Model

All inputs should be converted into a normalized tree before rendering.

Example:

```json
{
  "name": "root",
  "weight": 37,
  "children": [
    {
      "name": "A",
      "weight": 27,
      "children": [
        {
          "name": "A1",
          "weight": 15,
          "children": [
            { "name": "Alpha", "weight": 10 },
            { "name": "Beta", "weight": 5 }
          ]
        }
      ]
    }
  ]
}
```

Each node may include:

- `name`
- `label`
- `secondary_label`
- `weight`
- `share`
- `value_label`
- `color`
- `children`
- `metadata`

Internal node weights should be computed from children unless explicitly provided and validated.

## Configuration Format

Configuration should be expressed in YAML.

Example:

```yaml
data: data.csv

hierarchy:
  levels: [group, subgroup, item]
  weight: value
  label: item

figure:
  title: Hierarchical Composition
  subtitle: Cell area is proportional to value
  width: 1200
  height: 1200
  seed: 42
  background: white

colors:
  strategy: grouped
  key: group

labels:
  mode: auto
  min_area: 0.012
  reference_labels: true

output:
  svg: figure.svg
  html: figure.html
  json: build/tree.json
```

## Output Formats

Initial outputs:

- SVG figure
- normalized JSON tree/specification
- optional standalone HTML preview/export

Potential later outputs:

- PNG
- PDF

SVG should be the primary target because it is editable, publication-friendly, and suitable for downstream layout tools.

## Visual Defaults

The default visual style should be clean and publication-oriented:

- white or transparent background
- high-contrast but restrained categorical colors
- distinct parent-group colors
- child colors derived from parent colors
- readable group labels where space allows
- leaf labels only when there is enough area
- deterministic layout with explicit or generated seed
- descending weight sort by default
- optional title, subtitle, caption, and source text

Small cells should be handled gracefully through label suppression, reference labels, legends, or a separate annotation table.

## Color Behavior

Coloring should be hierarchy-aware.

The default grouped strategy should:

- assign visually distinct colors to top-level groups or a configured color key
- derive child colors from the parent color
- keep related nodes visually associated
- avoid producing indistinguishable neighboring colors
- allow explicit color overrides

Additional strategies may include:

- categorical palette
- continuous numeric scale
- explicit mapping from data values to colors
- single-hue family for constrained use cases

## Label Behavior

Labeling should support several modes:

- `none`: no labels
- `groups`: label internal/group nodes only
- `leaves`: label leaf nodes where possible
- `auto`: choose labels based on available area
- `reference`: render numbered or keyed labels for external reference

Labels should never be allowed to dominate the layout or make the figure illegible. Area thresholds and collision rules should be explicit configuration options.

## Rendering Architecture

The implementation should separate data preparation from browser rendering.

Suggested package layout:

```text
voronoi_treemap/
  cli.py
  config.py
  data.py
  tree.py
  colors.py
  labels.py
  render.py
  browser.py
  schemas.py
  templates/
    index.html
    renderer.js
```

Suggested pipeline:

```text
CSV / JSON
  -> validate input
  -> build normalized tree
  -> compute aggregate weights and shares
  -> assign colors and labels
  -> write render specification JSON
  -> render in browser using D3
  -> extract SVG
```

## Browser Rendering

The renderer may use browser-based D3 libraries for the Voronoi layout. This keeps the geometry and SVG generation close to the existing ecosystem and avoids reimplementing weighted Voronoi layout logic in Python.

The browser export path should:

- serve local assets from a temporary HTTP server
- render from a deterministic JSON specification
- wait for an explicit rendered marker
- extract the generated SVG
- fail clearly if rendering does not complete

Headless Chromium is an acceptable initial renderer dependency.

## Command-Line Interface

Proposed command structure:

```bash
voronoi-treemap render <input-or-config>
voronoi-treemap validate <input-or-config>
voronoi-treemap build-json <input-or-config>
voronoi-treemap preview <input-or-config>
```

The CLI should accept direct flags for quick rendering and a config file for durable figure recipes.

Direct flags should cover:

- hierarchy levels
- weight column
- label column
- color key column
- output path
- width and height
- seed
- label mode
- title and subtitle

## Python API

The core functionality should also be available as a Python API.

Example:

```python
from voronoi_treemap import render

render(
    data="data.csv",
    levels=["group", "subgroup", "item"],
    weight="value",
    output="figure.svg",
    seed=42,
)
```

The API should expose the same concepts as the CLI rather than requiring users to shell out.

## Testing Strategy

Tests should cover:

- CSV parsing and validation
- tree construction from flat rows
- aggregate weight computation
- share computation
- sorting behavior
- color assignment stability
- label mode decisions
- config parsing
- render specification generation
- failure messages for missing columns and invalid weights

Browser rendering can be tested with a small fixture and a deterministic seed. The test does not need to verify every polygon coordinate, but it should verify that an SVG is produced, contains expected labels/classes, and is non-empty.

## Migration From Prototype Code

A new implementation should be built as a clean general-purpose package. The existing prototype should be used as reference material rather than directly generalized in place.

Useful concepts to preserve:

- deterministic layout seed
- browser-based SVG export
- hierarchy-aware colors
- label modes
- intermediate JSON representation

Concepts to avoid carrying forward:

- hard-coded input filenames
- domain-specific transformation logic in the renderer
- generated artifacts mixed with reusable source code
- renderer entry points named after old example datasets
- missing implicit dependencies

## Initial Milestone

The first complete milestone should be intentionally narrow:

- CSV input
- configurable hierarchy columns
- configurable weight column
- normalized JSON tree output
- deterministic SVG output
- grouped color strategy
- basic label modes
- one reusable HTML/D3 renderer template
- one CLI command for render

This milestone should produce a working plotting utility before expanding into more formats or advanced interactivity.
