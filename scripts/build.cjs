"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const IMAGES_DIR = path.join(ROOT_DIR, "images");

const REQUIRED_FILES = [
  "index.html",
  "studio.css",
  "ouroboros-models.js",
  "studio-app.js",
  "ouroboros-p5-sketch.js",
];

const MANIFEST_FILES = [
  "manifest.html",
  "manifest.css",
  "quiet-studies.js",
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

function buildPortableHtml(indexHtml, cssText, modelsJs, appJs) {
  let out = inlineStylesheet(indexHtml, "studio.css", cssText);
  out = inlineScript(out, "ouroboros-models.js", modelsJs).html;
  out = inlineScript(out, "studio-app.js", appJs).html;

  return out.endsWith("\n") ? out : `${out}\n`;
}

function buildManifestPortableHtml(manifestHtml, manifestCssText, quietStudiesJs) {
  let out = inlineStylesheet(manifestHtml, "manifest.css", manifestCssText);
  out = inlineScript(out, "quiet-studies.js", quietStudiesJs).html;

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

  const allRequired = [...REQUIRED_FILES, ...MANIFEST_FILES];
  const missing = allRequired.filter((fileName) => !fs.existsSync(path.join(rootDir, fileName)));
  if (missing.length > 0) {
    throw new Error(
      `Cannot build week13-ouroboros-studio: missing required source file(s): ${missing.join(", ")}. ` +
        "Ensure all studio and manifest modules are present before running npm run build."
    );
  }

  // Clean and recreate dist/ and dist/images/
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distImagesDir, { recursive: true });

  // Copy core static files + Quiet Machines manifest files
  for (const fileName of allRequired) {
    fs.copyFileSync(path.join(rootDir, fileName), path.join(distDir, fileName));
  }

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

  // Emit self-contained dist/portable.html with studio CSS + JS cleanly inlined
  const indexHtml = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  const cssText = fs.readFileSync(path.join(rootDir, "studio.css"), "utf8");
  const modelsJs = fs.readFileSync(path.join(rootDir, "ouroboros-models.js"), "utf8");
  const appJs = fs.readFileSync(path.join(rootDir, "studio-app.js"), "utf8");
  const portableHtml = buildPortableHtml(indexHtml, cssText, modelsJs, appJs);
  const portablePath = path.join(distDir, "portable.html");
  fs.writeFileSync(portablePath, portableHtml, "utf8");

  // Emit self-contained dist/quiet-manifest-portable.html with manifest CSS + quiet-studies JS inlined
  const manifestHtml = fs.readFileSync(path.join(rootDir, "manifest.html"), "utf8");
  const manifestCssText = fs.readFileSync(path.join(rootDir, "manifest.css"), "utf8");
  const quietStudiesJs = fs.readFileSync(path.join(rootDir, "quiet-studies.js"), "utf8");
  const quietPortableHtml = buildManifestPortableHtml(manifestHtml, manifestCssText, quietStudiesJs);
  const quietPortablePath = path.join(distDir, "quiet-manifest-portable.html");
  fs.writeFileSync(quietPortablePath, quietPortableHtml, "utf8");

  // GitHub Pages static marker
  fs.writeFileSync(path.join(distDir, ".nojekyll"), "", "utf8");

  // Emit deterministic dist/MANIFEST.json with SHA-256 hashes & exact byte sizes
  const assets = collectManifestAssets(distDir);
  const totalBytes = assets.reduce((sum, asset) => sum + asset.bytes, 0);
  const manifest = {
    schema_version: "week13.ouroboros-manifest.v1",
    id: "week13-ouroboros-studio",
    title: "Week 13 Final — Ouroboros Glass-Box Studio",
    course: "NYU ITP ICM-2026-Media (Week 13 Final)",
    live_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/",
    portable_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/portable.html",
    quiet_manifest_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/manifest.html",
    quiet_manifest_portable_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/quiet-manifest-portable.html",
    manifest_url: "https://noesis-atelier.github.io/week13-ouroboros-studio/MANIFEST.json",
    asset_count: assets.length,
    total_bytes: totalBytes,
    assets,
  };
  const manifestPath = path.join(distDir, "MANIFEST.json");
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  return {
    distDir,
    portableBytes: Buffer.byteLength(portableHtml, "utf8"),
    quietPortableBytes: Buffer.byteLength(quietPortableHtml, "utf8"),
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
      `Built dist/ (${res.assetCount} assets, ${res.pngCount} PNG plates, portable.html ${res.portableBytes} bytes, quiet-manifest-portable.html ${res.quietPortableBytes} bytes, total ${res.totalBytes} bytes)`
    );
  } catch (err) {
    console.error(`[build] ${err.message}`);
    process.exit(1);
  }
}

module.exports = {
  REQUIRED_FILES,
  MANIFEST_FILES,
  sha256Buffer,
  inlineStylesheet,
  buildPortableHtml,
  buildManifestPortableHtml,
  collectManifestAssets,
  buildAll,
};
