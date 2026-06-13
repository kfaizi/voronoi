import { basename, extname } from "node:path";
import { Command } from "commander";
import { resolveConfig, ConfigError } from "./config.js";
import { DataError } from "./data.js";
import { treeDepth, leaves } from "./tree.js";
import { generate, writeOutputs } from "./index.js";
import { startPreview, openBrowser } from "./preview.js";

export function makeProgram() {
  const program = new Command("voronoi-treemap")
    .description("Generate hierarchical Voronoi treemaps from weighted tabular data")
    .configureOutput({ outputError: (str, write) => write(str) });

  const withDataFlags = (cmd) =>
    cmd
      .argument("<input>", "CSV data file or YAML config file")
      .option("--levels <columns...>", "hierarchy columns, root-adjacent first")
      .option("--weight <column>", "numeric weight column")
      .option("--label <column>", "display label column")
      .option("--color-key <column>", "column that determines color grouping")
      .option("--width <px>", "figure width")
      .option("--height <px>", "figure height")
      .option("--seed <value>", "layout seed")
      .option("--label-mode <mode>", "none | groups | leaves | auto")
      .option("--title <text>")
      .option("--subtitle <text>");

  withDataFlags(program.command("render"))
    .description("render a figure to SVG")
    .option("-o, --output <path>", "output SVG path")
    .action(run(renderAction));

  withDataFlags(program.command("validate"))
    .description("validate data and config without rendering")
    .action(run(validateAction));

  withDataFlags(program.command("preview"))
    .description("preview seeds live in the browser")
    .option("--port <n>", "port to listen on", "8765")
    .option("--no-open", "do not open a browser window")
    .action(run(previewAction));

  withDataFlags(program.command("build-json"))
    .description("write the normalized tree JSON")
    .option("-o, --output <path>", "output JSON path (default: stdout)")
    .action(run(buildJsonAction));

  return program;
}

function renderAction(input, flags) {
  const config = resolveConfig(input, flags);
  if (!config.output.svg) {
    config.output.svg = basename(input, extname(input)) + ".svg";
  }
  const result = generate(config);
  warn(result.warnings);
  for (const path of writeOutputs(config, result)) {
    console.error(`wrote ${path}`);
  }
}

function validateAction(input, flags) {
  const config = resolveConfig(input, flags);
  const result = generate(config); // full pipeline: config, data, layout
  warn(result.warnings);
  const n = leaves(result.tree).length;
  console.error(
    `ok: ${n} leaves, depth ${treeDepth(result.tree)}, total weight ${result.tree.weight}`
  );
}

function previewAction(input, flags) {
  const { port, open, ...rest } = flags;
  resolveConfig(input, rest); // fail fast on config errors before serving
  startPreview(input, rest).listen(Number(port), () => {
    const url = `http://localhost:${port}`;
    console.error(`previewing ${input} at ${url} (ctrl-c to stop)`);
    if (open) openBrowser(url);
  });
}

function buildJsonAction(input, flags) {
  const { output, ...rest } = flags;
  const config = resolveConfig(input, rest);
  const result = generate(config);
  warn(result.warnings);
  const json = JSON.stringify(result.tree, null, 2) + "\n";
  if (output) {
    config.output.json = output;
    config.output.svg = null;
    writeOutputs(config, result);
    console.error(`wrote ${output}`);
  } else {
    process.stdout.write(json);
  }
}

function warn(warnings) {
  for (const w of warnings) console.error(`warning: ${w}`);
}

// Wrap an action so expected errors print cleanly instead of stack-tracing.
function run(action) {
  return (...args) => {
    try {
      action(...args);
    } catch (err) {
      if (err instanceof ConfigError || err instanceof DataError) {
        console.error(`error: ${err.message}`);
        process.exitCode = 1;
      } else {
        throw err;
      }
    }
  };
}
