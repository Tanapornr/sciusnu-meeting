// Refresh the text index for PDFs already listed in documents.json.
// Requires Node 20+, tesseract.js, Poppler's pdfinfo/pdftoppm, and public Drive download access.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { pipeline } = require("node:stream/promises");
const { Readable } = require("node:stream");
const { createWorker } = require("tesseract.js");

const root = path.resolve(__dirname, "..");
const source = path.join(root, "documents.json");
const target = path.join(root, "content-index.json");
const docs = JSON.parse(fs.readFileSync(source, "utf8"));
const index = new Map(JSON.parse(fs.readFileSync(target, "utf8")).map(item => [item.id, item]));
const onlyId = process.argv[2];
const pending = docs.filter(doc => (!onlyId || doc.id === onlyId) && index.get(doc.id)?.status !== "indexed");

function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(result.stderr || String(result.error || command));
  return result.stdout;
}
function save() {
  const values = docs.map(doc => index.get(doc.id) || { id: doc.id, text: "", status: "no_text" });
  fs.writeFileSync(target + ".tmp", JSON.stringify(values));
  fs.renameSync(target + ".tmp", target);
}
async function download(id, output) {
  const response = await fetch(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`);
  if (!response.ok || !response.body) throw new Error(`Download HTTP ${response.status}`);
  await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(output));
  const header = Buffer.alloc(4);
  const file = fs.openSync(output, "r");
  fs.readSync(file, header, 0, 4, 0);
  fs.closeSync(file);
  if (header.toString() !== "%PDF") throw new Error("Drive did not return a PDF");
}
async function main() {
  console.log(`OCR pending: ${pending.length}`);
  if (!pending.length) return;
  let cursor = 0;
  async function processQueue() {
    const worker = await createWorker("tha+eng");
    try {
    while (cursor < pending.length) {
      const position = cursor++;
      const doc = pending[position];
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sciusnu-ocr-"));
      const pdf = path.join(tmp, "source.pdf");
      try {
        await download(doc.id, pdf);
        const info = run("pdfinfo", [pdf]);
        const pages = Number(info.match(/^Pages:\s+(\d+)/m)?.[1]);
        if (!pages) throw new Error("Cannot read page count");
        const pieces = [];
        for (let page = 1; page <= pages; page++) {
          const image = path.join(tmp, "page");
          run("pdftoppm", ["-f", String(page), "-l", String(page), "-r", "120", "-png", "-singlefile", pdf, image]);
          const result = await worker.recognize(image + ".png");
          pieces.push(result.data.text || "");
          fs.rmSync(image + ".png", { force: true });
          if (page % 5 === 0 || page === pages) console.log(`${position + 1}/${pending.length} ${doc.title}: ${page}/${pages} pages`);
        }
        const text = pieces.join("\n\n");
        index.set(doc.id, { id: doc.id, text, status: text.trim() ? "indexed" : "no_text" });
        save();
      } catch (error) {
        console.error(`Failed ${doc.id}: ${error.message}`);
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    }
    } finally {
      await worker.terminate();
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, pending.length) }, processQueue));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
