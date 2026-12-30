import { upload } from "@vercel/blob/client";
import { createWorker } from "tesseract.js";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { availableSlots, committees, selection, slotKey, types, usedSlot } from "./lib/catalog.mjs";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
const $ = id => document.getElementById(id);
const form = $("upload-form");
const type = $("doc-type");
const committee = $("doc-committee");
const number = $("doc-number");
const status = $("upload-status");
const button = $("upload-button");
let documents = [];
let inventoryReady = false;
let storageReady = false;
let busy = false;

for (const [key, label] of Object.entries(types)) type.add(new Option(label, key));
for (const [key, value] of Object.entries(committees)) committee.add(new Option(value.label, key));
function updateButton() {
  button.disabled = busy || !inventoryReady || !storageReady || number.options.length === 0 || !number.value;
}
function updateSelection() {
  const previous = number.value;
  number.replaceChildren();
  if (!inventoryReady) {
    number.add(new Option("กำลังตรวจรายการที่ใช้แล้ว...", ""));
    number.disabled = true;
    $("title-preview").textContent = "กำลังโหลดข้อมูล";
    $("file-preview").textContent = "";
    updateButton();
    return;
  }
  for (const slot of availableSlots(type.value, committee.value, documents)) {
    number.add(new Option(`${slot.number}/${slot.year}`, `${slot.number}/${slot.year}`));
  }
  if (number.options.length === 0) {
    number.disabled = true;
    $("title-preview").textContent = "รายการนี้ใช้ครบทุกครั้งแล้ว";
    $("file-preview").textContent = "";
    updateButton();
    return;
  }
  number.disabled = busy;
  number.value = [...number.options].some(option => option.value === previous)
    ? previous : number.options[0].value;
  const [selectedNumber, selectedYear] = number.value.split("/").map(Number);
  const chosen = selection(type.value, committee.value, selectedNumber, selectedYear);
  $("doc-year").value = chosen.year;
  $("title-preview").textContent = chosen.title;
  $("file-preview").textContent = `ชื่อไฟล์: ${chosen.fileName}`;
  updateButton();
}
for (const el of [type, committee, number]) el.addEventListener("change", updateSelection);
updateSelection();

async function loadUsed() {
  const response = await fetch("/api/uploads", { cache: "no-store" });
  if (!response.ok) throw new Error("ตรวจรายการที่อัปโหลดแล้วไม่สำเร็จ กรุณาลองใหม่");
  const data = await response.json();
  if (!data.configured) throw new Error("ยังไม่ได้เชื่อม Vercel Blob");
  documents = data.documents || [];
  inventoryReady = true;
  updateSelection();
}
Promise.all([fetch("/api/status").then(response => response.json()), loadUsed()])
  .then(([data]) => {
    storageReady = Boolean(data.ready);
    $("admin-setup").hidden = storageReady;
    updateButton();
  })
  .catch(error => {
    $("admin-setup").hidden = false;
    report(error.message || "โหลดข้อมูลไม่สำเร็จ", true);
    updateButton();
  });

function report(message, isError = false) {
  status.textContent = message;
  status.classList.toggle("error", isError);
}
async function readPdf(file) {
  const source = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data: source });
  let pdf;
  let worker;
  const pages = [];
  try {
    pdf = await loadingTask.promise;
    for (let i = 1; i <= pdf.numPages; i++) {
      report(`กำลังอ่านข้อความหน้า ${i}/${pdf.numPages}`);
      const page = await pdf.getPage(i);
      const layer = await page.getTextContent();
      let text = layer.items.map(item => item.str + (item.hasEOL ? "\n" : "")).join("");
      if (text.replace(/\s/g, "").length < 30) {
        report(`กำลังแปลงหน้าสแกนด้วย OCR หน้า ${i}/${pdf.numPages}`);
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
    await loadingTask.destroy();
  }
  return pages.join("\n\n");
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!inventoryReady || !storageReady) return report("ยังตรวจรายการที่ใช้แล้วไม่สำเร็จ", true);
  const file = $("document-file").files[0];
  const password = $("password").value;
  const selectedType = type.value;
  const selectedCommittee = committee.value;
  const [selectedNumber, selectedYear] = number.value.split("/").map(Number);
  const chosen = selection(selectedType, selectedCommittee, selectedNumber, selectedYear);
  if (!file || !chosen || !password) return report("กรุณากรอกข้อมูลให้ครบ", true);
  if (!/\.pdf$/i.test(file.name) || file.size > 100 * 1024 * 1024) return report("เลือกไฟล์ PDF ขนาดไม่เกิน 100 MB", true);
  busy = true;
  type.disabled = committee.disabled = number.disabled = true;
  updateButton();
  try {
    await loadUsed();
    if (documents.some(doc => usedSlot(doc) === slotKey(selectedType, selectedCommittee, selectedNumber, selectedYear))) {
      throw new Error("รายการนี้มีไฟล์อยู่แล้ว กรุณาเลือกครั้งที่อื่น");
    }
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
      clientPayload: JSON.stringify({ password, type: selectedType, committee: selectedCommittee, number: selectedNumber, year: selectedYear }),
      onUploadProgress: progress => report(`กำลังอัปโหลด ${Math.round(progress.percentage)}%`),
    });
    report("กำลังบันทึกข้อมูลเพื่อให้ค้นหาได้...");
    const response = await fetch("/api/uploads", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${password}` },
      body: JSON.stringify({ url: blob.url, text, type: selectedType, committee: selectedCommittee, number: selectedNumber, year: selectedYear }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "บันทึกเอกสารไม่สำเร็จ");
    report("อัปโหลดสำเร็จ เอกสารปรากฏในหน้าค้นหาแล้ว");
    $("document-file").value = "";
    documents.push(result.document);
    $("success-document").textContent = result.document.title;
    $("success-link").href = result.document.url;
    $("upload-success").showModal();
  } catch (error) {
    report(error.message || "อัปโหลดไม่สำเร็จ", true);
  } finally {
    busy = false;
    type.disabled = committee.disabled = false;
    updateSelection();
  }
});
