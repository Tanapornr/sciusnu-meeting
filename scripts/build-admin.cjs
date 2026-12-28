const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");
const root = path.resolve(__dirname, "..");
async function main() {
  await esbuild.build({
    entryPoints: [path.join(root, "admin-src.js")],
    outfile: path.join(root, "admin.bundle.js"),
    bundle: true,
    minify: true,
    format: "esm",
    platform: "browser",
    target: ["es2022"],
  });
  fs.copyFileSync(
    path.join(root, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs"),
    path.join(root, "pdf.worker.min.mjs"),
  );
}
main().catch(error => { console.error(error); process.exitCode = 1; });
