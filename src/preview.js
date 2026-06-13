import { readFileSync, writeFileSync, watchFile, unwatchFile } from "node:fs";
import { basename } from "node:path";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { parseDocument } from "yaml";
import { resolveConfig, ConfigError } from "./config.js";
import { DataError } from "./data.js";
import { generate } from "./index.js";

/**
 * Live preview server. Every request re-resolves config and re-renders, so
 * edits to the config or data file show up immediately (a file watcher
 * nudges the browser over SSE). Routes:
 *
 *   GET  /                 viewer with seed stepping
 *   GET  /figure.svg?seed= the rendered figure (export-identical SVG)
 *   GET  /grid?n=&start=   contact sheet of candidate seeds
 *   GET  /events           SSE; emits when watched files change
 *   POST /confirm {seed}   write figure.seed into the YAML config
 *
 * Confirm requires a YAML config input; for bare CSV input the client is
 * told to use --seed instead.
 */
export function startPreview(input, flags = {}) {
  const isConfigFile = /\.ya?ml$/i.test(input);
  const sseClients = new Set();
  const watched = new Set();

  const render = (seed) => {
    const config = resolveConfig(input, flags);
    if (seed != null) config.figure.seed = seed;
    watch(input);
    watch(config.data);
    return { config, ...generate(config) };
  };

  const watch = (path) => {
    if (watched.has(path)) return;
    watched.add(path);
    watchFile(path, { interval: 300 }, () => {
      for (const res of sseClients) res.write("data: change\n\n");
    });
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    try {
      if (url.pathname === "/") {
        const { config } = render();
        send(res, 200, "text/html", viewerHtml(input, config, isConfigFile));
      } else if (url.pathname === "/figure.svg") {
        const { svg } = render(url.searchParams.get("seed") ?? undefined);
        send(res, 200, "image/svg+xml", svg);
      } else if (url.pathname === "/grid") {
        const n = Number(url.searchParams.get("n")) || 12;
        const start = Number(url.searchParams.get("start")) || 1;
        send(res, 200, "text/html", gridHtml(input, start, n));
      } else if (url.pathname === "/events") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
        });
        res.write("\n");
        sseClients.add(res);
        req.on("close", () => sseClients.delete(res));
      } else if (url.pathname === "/confirm" && req.method === "POST") {
        const { seed } = JSON.parse(await body(req));
        if (!isConfigFile) {
          send(res, 400, "text/plain", `no config file to update; render with --seed ${seed}`);
          return;
        }
        confirmSeed(input, seed);
        send(res, 200, "text/plain", `saved seed ${seed} to ${basename(input)}`);
      } else {
        send(res, 404, "text/plain", "not found");
      }
    } catch (err) {
      if (err instanceof ConfigError || err instanceof DataError) {
        send(res, 422, "text/plain", err.message);
      } else {
        send(res, 500, "text/plain", err.message);
      }
    }
  });

  server.on("close", () => watched.forEach((p) => unwatchFile(p)));
  return server;
}

/**
 * Open `url` in a browser window. Chromium-family browsers are tried first
 * in app mode (a chromeless popup window); otherwise the platform's default
 * opener gets a regular tab. Failures are silent — the URL is printed to
 * the terminal regardless.
 */
export async function openBrowser(url) {
  const candidates =
    process.platform === "darwin"
      ? [
          ["open", ["-na", "Google Chrome", "--args", `--app=${url}`]],
          ["open", [url]],
        ]
      : process.platform === "win32"
        ? [["cmd", ["/c", "start", "", url]]]
        : [
            ...["chromium", "chromium-browser", "google-chrome", "brave"].map(
              (browser) => [browser, [`--app=${url}`]]
            ),
            ["xdg-open", [url]],
          ];

  for (const [cmd, args] of candidates) {
    if (await trySpawn(cmd, args)) return true;
  }
  return false;
}

function trySpawn(cmd, args) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: "ignore", detached: true });
    child.on("error", () => resolve(false)); // not installed; try the next one
    child.on("spawn", () => {
      child.unref();
      resolve(true);
    });
  });
}

// Edit figure.seed in place via the YAML document model, which preserves
// comments and formatting elsewhere in the file.
function confirmSeed(path, seed) {
  const doc = parseDocument(readFileSync(path, "utf8"));
  const n = Number(seed);
  doc.setIn(["figure", "seed"], Number.isFinite(n) && String(seed).trim() !== "" ? n : seed);
  writeFileSync(path, doc.toString({ flowCollectionPadding: false }));
}

function body(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function send(res, status, type, content) {
  res.writeHead(status, { "Content-Type": `${type}; charset=utf-8` });
  res.end(content);
}

const STYLE = `
  body { margin: 0; font-family: system-ui, sans-serif; background: #fafafa; color: #1a1a1a; }
  header { display: flex; align-items: center; gap: 12px; padding: 10px 16px;
           background: #fff; border-bottom: 1px solid #ddd; flex-wrap: wrap; }
  header .name { font-weight: 600; }
  header input { width: 5em; font: inherit; padding: 4px 6px; }
  button { font: inherit; padding: 4px 10px; cursor: pointer; }
  #status { color: #555; font-size: 0.9em; }
  main { display: flex; justify-content: center; padding: 16px; }
  main img { max-width: min(95vw, 900px); max-height: 85vh; background: #fff;
             box-shadow: 0 1px 4px rgba(0,0,0,0.15); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
          gap: 12px; padding: 16px; }
  .grid a { text-align: center; text-decoration: none; color: inherit; }
  .grid img { width: 100%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.15); }
`;

function viewerHtml(input, config, isConfigFile) {
  const initialSeed = JSON.stringify(String(config.figure.seed));
  const confirmTitle = isConfigFile
    ? "write this seed into the config file"
    : "no config file; shows the --seed flag to use";
  return `<!doctype html>
<meta charset="utf-8">
<title>voronoi-treemap preview</title>
<style>${STYLE}</style>
<header>
  <span class="name">${escapeHtml(basename(input))}</span>
  <button id="prev" title="previous seed (←)">←</button>
  <input id="seed" autocomplete="off">
  <button id="next" title="next seed (→)">→</button>
  <button id="save" title="${confirmTitle}">Use this seed</button>
  <a href="/grid">grid view</a>
  <span id="status"></span>
</header>
<main><img id="fig" alt="figure"></main>
<script>
  const seedBox = document.getElementById("seed");
  const fig = document.getElementById("fig");
  const status = document.getElementById("status");
  seedBox.value = new URLSearchParams(location.search).get("seed") ?? ${initialSeed};

  function show() {
    const url = "/figure.svg?seed=" + encodeURIComponent(seedBox.value);
    history.replaceState(null, "", "?seed=" + encodeURIComponent(seedBox.value));
    fig.onerror = async () => { status.textContent = await (await fetch(url)).text(); };
    status.textContent = "";
    fig.src = url + "&t=" + Date.now();
  }
  function step(delta) {
    const n = parseInt(seedBox.value, 10);
    seedBox.value = Number.isInteger(n) ? n + delta : 1;
    show();
  }
  document.getElementById("prev").onclick = () => step(-1);
  document.getElementById("next").onclick = () => step(1);
  seedBox.onchange = show;
  document.addEventListener("keydown", (e) => {
    if (e.target === seedBox) return;
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  document.getElementById("save").onclick = async () => {
    const res = await fetch("/confirm", { method: "POST", body: JSON.stringify({ seed: seedBox.value }) });
    status.textContent = await res.text();
  };
  new EventSource("/events").onmessage = show;
  show();
</script>
`;
}

function gridHtml(input, start, n) {
  const cells = Array.from({ length: n }, (_, i) => {
    const seed = start + i;
    return `<a href="/?seed=${seed}"><img loading="lazy" src="/figure.svg?seed=${seed}"><div>seed ${seed}</div></a>`;
  }).join("\n  ");
  return `<!doctype html>
<meta charset="utf-8">
<title>voronoi-treemap grid</title>
<style>${STYLE}</style>
<header>
  <span class="name">${escapeHtml(basename(input))}</span>
  <span>seeds ${start}–${start + n - 1} (click one to open it in the viewer)</span>
  <a href="/grid?start=${start + n}&n=${n}">next ${n} →</a>
</header>
<div class="grid">
  ${cells}
</div>
`;
}

function escapeHtml(s) {
  return String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
