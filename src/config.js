import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parse as parseYaml } from "yaml";

export class ConfigError extends Error {}

export const DEFAULTS = {
  figure: {
    width: 1000,
    height: 1000,
    seed: 42,
    background: "white",
    shape: "rectangle", // or "circle"
    title: null,
    subtitle: null,
    font_family: "Helvetica, Arial, sans-serif",
  },
  colors: {
    strategy: "grouped",
    key: null, // column or level name; defaults to the top level
    overrides: {}, // group name -> color
  },
  labels: {
    mode: "auto", // none | groups | leaves | auto
    min_area: 0.01, // minimum cell share of total area for a leaf label
  },
  layout: {
    max_iterations: 200,
    convergence: 0.01,
  },
};

/**
 * Resolve a complete config from either a YAML config file or a CSV path
 * plus CLI flags. Flags override config-file values. Relative paths inside
 * a config file are resolved against the config file's directory.
 */
export function resolveConfig(input, flags = {}) {
  let config;
  if (/\.ya?ml$/i.test(input)) {
    config = loadConfigFile(input);
  } else {
    config = { data: input, hierarchy: {}, output: {} };
  }
  applyFlags(config, flags);
  fillDefaults(config);
  validate(config);
  return config;
}

function loadConfigFile(path) {
  let doc;
  try {
    doc = parseYaml(readFileSync(path, "utf8"));
  } catch (err) {
    throw new ConfigError(`cannot read config '${path}': ${err.message}`);
  }
  if (!doc || typeof doc !== "object") {
    throw new ConfigError(`config '${path}' is empty or not a mapping`);
  }
  const base = dirname(path);
  const config = {
    data: doc.data && resolve(base, doc.data),
    hierarchy: { ...doc.hierarchy },
    figure: { ...doc.figure },
    colors: { ...doc.colors },
    labels: { ...doc.labels },
    layout: { ...doc.layout },
    output: { ...doc.output },
  };
  for (const key of Object.keys(config.output)) {
    config.output[key] = resolve(base, config.output[key]);
  }
  return config;
}

function applyFlags(config, flags) {
  const h = config.hierarchy ??= {};
  if (flags.levels) h.levels = flags.levels;
  if (flags.weight) h.weight = flags.weight;
  if (flags.label) h.label = flags.label;
  if (flags.colorKey) (config.colors ??= {}).key = flags.colorKey;

  const f = config.figure ??= {};
  if (flags.width != null) f.width = Number(flags.width);
  if (flags.height != null) f.height = Number(flags.height);
  if (flags.seed != null) f.seed = flags.seed;
  if (flags.title) f.title = flags.title;
  if (flags.subtitle) f.subtitle = flags.subtitle;
  if (flags.shape) f.shape = flags.shape;

  if (flags.labelMode) (config.labels ??= {}).mode = flags.labelMode;
  if (flags.output) (config.output ??= {}).svg = flags.output;
}

function fillDefaults(config) {
  for (const [section, defaults] of Object.entries(DEFAULTS)) {
    config[section] = { ...defaults, ...config[section] };
  }
  config.hierarchy ??= {};
  config.output ??= {};
}

function validate(config) {
  if (!config.data) throw new ConfigError("no data file specified");
  const { levels, weight } = config.hierarchy;
  if (!levels?.length) {
    throw new ConfigError("hierarchy.levels is required (--levels col1 col2 ...)");
  }
  if (!weight) throw new ConfigError("hierarchy.weight is required (--weight col)");

  const f = config.figure;
  if (!(f.width > 0) || !(f.height > 0)) {
    throw new ConfigError(`figure size must be positive (got ${f.width}x${f.height})`);
  }
  if (!["rectangle", "circle"].includes(f.shape)) {
    throw new ConfigError(`figure.shape must be 'rectangle' or 'circle', got '${f.shape}'`);
  }
  const mode = config.labels.mode;
  if (!["none", "groups", "leaves", "auto"].includes(mode)) {
    throw new ConfigError(`labels.mode must be none|groups|leaves|auto, got '${mode}'`);
  }
  if (config.colors.strategy !== "grouped") {
    throw new ConfigError(`colors.strategy '${config.colors.strategy}' not supported yet (only 'grouped')`);
  }
}
