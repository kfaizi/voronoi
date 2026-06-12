import { readFileSync } from "node:fs";
import { csvParse } from "d3-dsv";

export class DataError extends Error {}

/**
 * Read and validate a CSV file against the hierarchy spec.
 * Returns rows as plain objects with the weight column coerced to a number.
 * Rows with zero weight are dropped (reported via `warnings`); negative or
 * non-numeric weights are errors.
 */
export function loadCsv(path, hierarchy) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (err) {
    throw new DataError(`cannot read data file '${path}': ${err.message}`);
  }
  return parseRows(csvParse(text), hierarchy, path);
}

export function parseRows(raw, hierarchy, source = "input") {
  const { levels, weight, label, colorKey } = hierarchy;
  if (raw.length === 0) throw new DataError(`${source}: no data rows`);

  const columns = raw.columns ?? Object.keys(raw[0]);
  const required = [...levels, weight, label, colorKey].filter(Boolean);
  for (const col of required) {
    if (!columns.includes(col)) {
      throw new DataError(
        `${source}: missing column '${col}' (available: ${columns.join(", ")})`
      );
    }
  }

  const rows = [];
  const warnings = [];
  raw.forEach((row, i) => {
    const line = i + 2; // 1-based, after header
    for (const col of levels) {
      if (row[col] == null || row[col].trim() === "") {
        throw new DataError(`${source}:${line}: empty value in level column '${col}'`);
      }
    }
    const w = Number(row[weight]);
    if (row[weight] == null || row[weight].trim() === "" || Number.isNaN(w)) {
      throw new DataError(
        `${source}:${line}: weight column '${weight}' has non-numeric value '${row[weight]}'`
      );
    }
    if (w < 0) {
      throw new DataError(`${source}:${line}: negative weight ${w}`);
    }
    if (w === 0) {
      warnings.push(`${source}:${line}: dropped row with zero weight`);
      return;
    }
    rows.push({ ...row, [weight]: w });
  });

  if (rows.length === 0) throw new DataError(`${source}: all rows had zero weight`);
  return { rows, warnings };
}
