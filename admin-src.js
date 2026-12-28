import { upload } from "@vercel/blob/client";
import { createWorker } from "tesseract.js";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { committees, selection, types, year } from "./lib/catalog.mjs";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
const $ = id => document.getElementById(id);
const form = $("upload-form");
const type = $("doc-type");
const committee = $("doc-committee");
const number = $("doc-number");
const status = $("upload-status");
const button = $("upload-button");
const months = ["มกราคม","กุมภาพันธ์","มีนาคม","เมษายน","พฤษภาคม","มิถุนายน","กรกฎาคม","สิงหาคม","กันยายน","ตุลาคม","พฤศจิกายน","ธันวาคม"];

for (const [key, label] of Object.entries(types)) type.add(new Option(label, key));
for (const [key, value] of Object.entries(committees)) committee.add(new Option(value.label, key));
function updateSelection() {
  const previous = Number(number.value);
  number.replaceChildren();
  const max = committees[committee.value].max;
  for (let n = 1; n <= max; n++) number.add(new Option(`${n}/${year} · ${months[n-1]}`, String(n)));
  number.value = String(Math.min(Math.max(previous || 1, 1), max));
  const chosen = selection(type.value, committee.value, Number(number.value));
  $("title-preview").textContent = chosen.title;
  $("file-preview").textContent = `ชื่อไฟล์: ${chosen.fileName}`;
}
for (const el of [type, committee, number]) el.addEventListener("change", updateSelection);
updateSelection();

fetch("/api/status").then(response => response.json()).then(data => {
  if (!data.ready) { $("admin-setup").hidden = false; button.disabled = true; }
}).catch(() => { $("admin-setup").hidden = false; button.disabled = true; });

function report(message, isError = false) {
  status.textContent = message;
  status.classList.toggle("error", isError);
}
async function readPdf(file) {
  const source = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data: source }).promise;
  let worker;
  const pages = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      report(`กำลังอ่านข้อความหน้า ${i}/${pdf.numPages}`);
      const page = await pdf.getPage(i);
      const layer = await page.getTextContent();
      let text = layer.items.map(item => item.str + (item.hasEOL ? "\n" : "")).join("");
      if (text.replace(/\s/g, "").length < 30) {
        if (!worker) worker = await createWorker("tha+eng");
        const viewport = page.getViewport({ scale: 1.6 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: canvas.getContext("2d"), viewport, canvas }).promise;
        const result = await worker.recognize(canvas);
        text = result.data.text || text;
        canvas.width = canvas.height = 0;
      }
      pages.push(text);
      page.cleanup();
    }
  } finally {
    if (worker) await worker.terminate();
    await pdf.destroy();
  }
  return pages.join("\n\n");
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const file = $("document-file").files[0];
  const password = $("password").value;
  const chosen = selection(type.value, committee.value, Number(number.value));
  if (!file || !chosen || !password) return report("กรุณากรอกข้อมูลให้ครบ", true);
  if (!/\.pdf$/i.test(file.name) || file.size > 100 * 1024 * 1024) return report("เลือกไฟล์ PDF ขนาดไม่เกิน 100 MB", true);
  button.disabled = true;
  try {
    const text = await readPdf(file);
    if (!text.trim()) throw new Error("ไม่สามารถอ่านข้อความจากไฟล์นี้ได้ กรุณาตรวจว่า PDF เปิดอ่านได้");
    if (text.length > 1_500_000) throw new Error("ข้อความในไฟล์ยาวเกินขีดจำกัด กรุณาติดต่อผู้ดูแลระบบ");
    const pathname = `docs/${crypto.randomUUID()}/${chosen.fileName}`;
    const renamed = new File([file], chosen.fileName, { type: "application/pdf" });
    report("กำลังอัปโหลดไฟล์ PDF...");
    const blob = await upload(pathname, renamed, {
      access: "public",
      handleUploadUrl: "/api/upload",
      multipart: true,
      clientPayload: JSON.stringify({ password, type: type.value, committee: committee.value, number: Number(number.value) }),
      onUploadProgress: progress => report(`กำลังอัปโหลด ${Math.round(progress.percentage)}%`),
    });
    report("กำลังบันทึกข้อมูลเพื่อให้ค้นหาได้...");
    const response = await fetch("/api/uploads", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${password}` },
      body: JSON.stringify({ url: blob.url, text, type: type.value, committee: committee.value, number: Number(number.value) }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "บันทึกเอกสารไม่สำเร็จ");
    report("อัปโหลดสำเร็จ เอกสารปรากฏในหน้าค้นหาแล้ว");
    $("document-file").value = "";
  } catch (error) {
    report(error.message || "อัปโหลดไม่สำเร็จ", true);
  } finally {
    button.disabled = false;
  }
});
