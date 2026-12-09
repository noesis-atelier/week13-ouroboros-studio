"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT_DIR = path.resolve(__dirname, "..");

const FOLIO_FILES = [
  "index.html",
  "folio.css",
  "folio-app.js",
  "jepa-nano.js",
  "ouroboros-p5-sketch.js",
  "ouroboros.txt",
];

const LAB_FILES = [
  "lab.html",
  "studio.css",
  "ouroboros-models.js",
  "studio-app.js",
];

const MANIFEST_FILES = [
  "manifest.html",
  "manifest.css",
  "quiet-studies.js",
];

const EMBODIED_FILES = [
  "embodied.html",
  "embodied.css",
  "ouroboros-nano.js",
  "embodied-app.js",
];

function sha256Buffer(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function escapeStyleContent(cssText) {
  return cssText.replace(/<\/style/gi, "<\\/style");
}

function escapeScriptContent(jsText) {
  return jsText.replace(/<\/script/gi, "<\\/script");
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function injectBeforeTag(html, closingTag, block) {
  const re = new RegExp(`(${escapeRegex(closingTag)})`, "i");
  if (re.test(html)) {
    return html.replace(re, () => `${block}\n${closingTag}`);
  }
  return `${html}\n${block}\n`;
}

function inlineStylesheet(html, fileName, cssText) {
  const safeCss = escapeStyleContent(cssText.trimEnd());
  const styleBlock = `<style data-inlined="${fileName}">\n${safeCss}\n</style>`;
  const linkRe = new RegExp(
    `<link\\b[^>]*href=(["'])(?:\\.\\/)?${escapeRegex(fileName)}(?:\\?[^"']*)?\\1[^>]*>`,
    "i"
  );
  return linkRe.test(html)
    ? html.replace(linkRe, () => styleBlock)
    : injectBeforeTag(html, "</head>", styleBlock);
}

function inlineScript(html, fileName, jsText) {
  const safeJs = escapeScriptContent(jsText.trimEnd());
  const inlineBlock = `<script data-inlined="${fileName}">\n${safeJs}\n</script>`;
  const scriptRe = new RegExp(
    `<script\\b([^>]*)src=(["'])(?:\\.\\/)?${escapeRegex(fileName)}(?:\\?[^"']*)?\\2([^>]*)>\\s*<\\/script>`,
    "i"
  );
  const match = scriptRe.exec(html);
  if (!match) {
    return { html: injectBeforeTag(html, "</body>", inlineBlock), movedToBody: false };
  }

  const attrs = `${match[1]} ${match[3]}`;
  const headCloseIdx = html.search(/<\/head>/i);
  const isDeferredInHead =
    /\bdefer\b/i.test(attrs) && headCloseIdx !== -1 && match.index < headCloseIdx;

  if (isDeferredInHead) {
    const stripped = html.slice(0, match.index) + html.slice(match.index + match[0].length);
    return { html: injectBeforeTag(stripped, "</body>", inlineBlock), movedToBody: true };
  }

  const replaced = html.slice(0, match.index) + inlineBlock + html.slice(match.index + match[0].length);
  return { html: replaced, movedToBody: false };
}

function buildFolioPortableHtml(indexHtml, folioCss, ouroWeightsJs, jepaWeightsJs, nanoJs, jepaJs, folioAppJs) {
  let out = inlineStylesheet(indexHtml, "folio.css", folioCss);
  out = inlineScript(out, "weights/ouroboros-nano-weights.js", ouroWeightsJs).html;
  out = inlineScript(out, "weights/jepa-nano-weights.js", jepaWeightsJs).html;
  out = inlineScript(out, "ouroboros-nano.js", nanoJs).html;
  out = inlineScript(out, "jepa-nano.js", jepaJs).html;
  out = inlineScript(out, "folio-app.js", folioAppJs).html;
  return out.endsWith("\n") ? out : `${out}\n`;
}

function buildLabPortableHtml(labHtml, cssText, modelsJs, appJs) {
  let out = inlineStylesheet(labHtml, "studio.css", cssText);
  out = inlineScript(out, "ouroboros-models.js", modelsJs).html;
  out = inlineScript(out, "studio-app.js", appJs).html;
  return out.endsWith("\n") ? out : `${out}\n`;
}

function buildManifestPortableHtml(manifestHtml, manifestCssText, quietStudiesJs) {
  let out = inlineStylesheet(manifestHtml, "manifest.css", manifestCssText);
  out = inlineScript(out, "quiet-studies.js", quietStudiesJs).html;
  return out.endsWith("\n") ? out : `${out}\n`;
}

function buildEmbodiedPortableHtml(embodiedHtml, embodiedCssText, weightsJs, nanoJs, embodiedAppJs) {
  let out = inlineStylesheet(embodiedHtml, "embodied.css", embodiedCssText);
  out = inlineScript(out, "weights/ouroboros-nano-weights.js", weightsJs).html;
  out = inlineScript(out, "ouroboros-nano.js", nanoJs).html;
  out = inlineScript(out, "embodied-app.js", embodiedAppJs).html;
  return out.endsWith("\n") ? out : `${out}\n`;
}

function listFilesRecursive(baseDir, currentDir = baseDir) {
  const results = [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(baseDir, fullPath));
    } else if (entry.isFile()) {
      const relPosix = path.relative(baseDir, fullPath).split(path.sep).join("/");
      results.push({ relPosix, fullPath });
    }
  }
  return results;
}

function collectManifestAssets(distDir) {
  const allFiles = listFilesRecursive(distDir);
  const assets = [];

  for (const file of allFiles) {
    if (file.relPosix === "MANIFEST.json" || file.relPosix === ".nojekyll") {
      continue;
    }
    const buf = fs.readFileSync(file.fullPath);
    assets.push({
      path: file.relPosix,
      bytes: buf.length,
      sha256: sha256Buffer(buf),
    });
  }

  assets.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return assets;
}

function buildAll(rootDir = ROOT_DIR) {
  const distDir = path.join(rootDir, "dist");
  const imagesSrcDir = path.join(rootDir, "images");
  const distImagesDir = path.join(distDir, "images");
  const ouroWeightsPath = path.join(rootDir, "weights", "ouroboros-nano-weights.json");
  const jepaWeightsPath = path.join(rootDir, "weights", "jepa-nano-weights.json");
  const distWeightsDir = path.join(distDir, "weights");

  const allRequired = [...FOLIO_FILES, ...LAB_FILES, ...MANIFEST_FILES, ...EMBODIED_FILES];
  const missing = allRequired.filter((fileName) => !fs.existsSync(path.join(rootDir, fileName)));
  if (!fs.existsSync(ouroWeightsPath)) missing.push("weights/ouroboros-nano-weights.json");
  if (!fs.existsSync(jepaWeightsPath)) missing.push("weights/jepa-nano-weights.json");
  if (missing.length > 0) {
    throw new Error(
      `Cannot build week13-ouroboros-studio: missing required source file(s): ${missing.join(", ")}.`
    );
  }

  // Clean and recreate dist/, dist/images/, dist/weights/
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distImagesDir, { recursive: true });
  fs.mkdirSync(distWeightsDir, { recursive: true });

  // Copy all static modules
  for (const fileName of allRequired) {
    fs.copyFileSync(path.join(rootDir, fileName), path.join(distDir, fileName));
  }

  // Copy both real PyTorch weight JSONs + emit browser-safe JS wrappers (HTTP + file://)
  const ouroJsonText = fs.readFileSync(ouroWeightsPath, "utf8").trim();
  const ouroWeightsJs = `window.__OUROBOROS_NANO_WEIGHTS__ = ${ouroJsonText};\n`;
  fs.writeFileSync(path.join(distWeightsDir, "ouroboros-nano-weights.json"), `${ouroJsonText}\n`, "utf8");
  fs.writeFileSync(path.join(distWeightsDir, "ouroboros-nano-weights.js"), ouroWeightsJs, "utf8");

  const jepaJsonText = fs.readFileSync(jepaWeightsPath, "utf8").trim();
  const jepaWeightsJs = `window.__JEPA_NANO_WEIGHTS__ = ${jepaJsonText};\n`;
  fs.writeFileSync(path.join(distWeightsDir, "jepa-nano-weights.json"), `${jepaJsonText}\n`, "utf8");
  fs.writeFileSync(path.join(distWeightsDir, "jepa-nano-weights.js"), jepaWeightsJs, "utf8");

  // Copy all images/*.png deterministically
  let pngCount = 0;
  if (fs.existsSync(imagesSrcDir)) {
    const pngNames = fs
      .readdirSync(imagesSrcDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".png"))
      .map((entry) => entry.name)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

    for (const pngName of pngNames) {
      fs.copyFileSync(path.join(imagesSrcDir, pngName), path.join(distImagesDir, pngName));
      pngCount += 1;
    }
  }

  // 1. Self-contained dist/portable.html (NEW Unified Root Manifest + BOTH real PyTorch weights inlined)
  const indexHtml = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  const folioCss = fs.readFileSync(path.join(rootDir, "folio.css"), "utf8");
  const nanoJs = fs.readFileSync(path.join(rootDir, "ouroboros-nano.js"), "utf8");
  const jepaJs = fs.readFileSync(path.join(rootDir, "jepa-nano.js"), "utf8");
  const folioAppJs = fs.readFileSync(path.join(rootDir, "folio-app.js"), "utf8");
  const portableHtml = buildFolioPortableHtml(
    indexHtml,
    folioCss,
    ouroWeightsJs,
    jepaWeightsJs,
    nanoJs,
    jepaJs,
    folioAppJs
  );
  fs.writeFileSync(path.join(distDir, "portable.html"), portableHtml, "utf8");

  // 2. Self-contained dist/lab-portable.html (5-Species Lab)
  const labHtml = fs.readFileSync(path.join(rootDir, "lab.html"), "utf8");
  const studioCss = fs.readFileSync(path.join(rootDir, "studio.css"), "utf8");
  const modelsJs = fs.readFileSync(path.join(rootDir, "ouroboros-models.js"), "utf8");
  const studioAppJs = fs.readFileSync(path.join(rootDir, "studio-app.js"), "utf8");
  const labPortableHtml = buildLabPortableHtml(labHtml, studioCss, modelsJs, studioAppJs);
  fs.writeFileSync(path.join(distDir, "lab-portable.html"), labPortableHtml, "utf8");

  // 3. Self-contained dist/quiet-manifest-portable.html (5 Quiet Studies)
  const manifestHtml = fs.readFileSync(path.join(rootDir, "manifest.html"), "utf8");
  const manifestCss = fs.readFileSync(path.join(rootDir, "manifest.css"), "utf8");
  const quietStudiesJs = fs.readFileSync(path.join(rootDir, "quiet-studies.js"), "utf8");
  const quietPortableHtml = buildManifestPortableHtml(manifestHtml, manifestCss, quietStudiesJs);
  fs.writeFileSync(path.join(distDir, "quiet-manifest-portable.html"), quietPortableHtml, "utf8");

  // 4. Self-contained dist/embodied-portable.html (Full-Stage Embodied)
  const embodiedHtml = fs.readFileSync(path.join(rootDir, "embodied.html"), "utf8");
  const embodiedCss = fs.readFileSync(path.join(rootDir, "embodied.css"), "utf8");
  const embodiedAppJs = fs.readFileSync(path.join(rootDir, "embodied-app.js"), "utf8");
  const embodiedPortableHtml = buildEmbodiedPortableHtml(
    embodiedHtml,
    embodiedCss,
    ouroWeightsJs,
    nanoJs,
    embodiedAppJs
  );
  fs.writeFileSync(path.join(distDir, "embodied-portable.html"), embodiedPortableHtml, "utf8");

  // GitHub Pages static marker
  fs.writeFileSync(path.join(distDir, ".nojekyll"), "", "utf8");

  // Deterministic dist/MANIFEST.json
  const assets = collectManifestAssets(distDir);
  const totalBytes = assets.reduce((sum, asset) => sum + asset.bytes, 0);
  const manifest = {
    schema_version: "week13.ouroboros-manifest.v2",
    id: "week13-ouroboros-studio",
    title: "Two Ways a Machine Forgets — NYU ITP ICM Week 13",
    course: "NYU ITP ICM-2026-Media (Week 13 Final)",
    live_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/",
    portable_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/portable.html",
    lab_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/lab.html",
    lab_portable_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/lab-portable.html",
    quiet_manifest_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/manifest.html",
    quiet_manifest_portable_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/quiet-manifest-portable.html",
    embodied_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/embodied.html",
    embodied_portable_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/embodied-portable.html",
    manifest_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/MANIFEST.json",
    asset_count: assets.length,
    total_bytes: totalBytes,
    assets,
  };
  fs.writeFileSync(path.join(distDir, "MANIFEST.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  return {
    distDir,
    portableBytes: Buffer.byteLength(portableHtml, "utf8"),
    labPortableBytes: Buffer.byteLength(labPortableHtml, "utf8"),
    quietPortableBytes: Buffer.byteLength(quietPortableHtml, "utf8"),
    embodiedPortableBytes: Buffer.byteLength(embodiedPortableHtml, "utf8"),
    pngCount,
    assetCount: assets.length,
    totalBytes,
    manifest,
  };
}

if (require.main === module) {
  try {
    const res = buildAll();
    console.log(
      `Built dist/ (${res.assetCount} assets, ${res.pngCount} PNG plates, portable.html ${res.portableBytes} B, lab-portable.html ${res.labPortableBytes} B, quiet-manifest-portable.html ${res.quietPortableBytes} B, embodied-portable.html ${res.embodiedPortableBytes} B, total ${res.totalBytes} B)`
    );
  } catch (err) {
    console.error(`[build] ${err.message}`);
    process.exit(1);
  }
}

module.exports = {
  FOLIO_FILES,
  LAB_FILES,
  MANIFEST_FILES,
  EMBODIED_FILES,
  sha256Buffer,
  inlineStylesheet,
  buildFolioPortableHtml,
  buildLabPortableHtml,
  buildManifestPortableHtml,
  buildEmbodiedPortableHtml,
  collectManifestAssets,
  buildAll,
};
