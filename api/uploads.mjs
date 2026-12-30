import { randomUUID } from "node:crypto";
import { head, list, put } from "@vercel/blob";
import { isAdmin, hasStorage } from "../lib/auth.mjs";
import { selection, slotKey, usedSlot } from "../lib/catalog.mjs";

async function loadDocuments() {
  const blobs = [];
  let cursor;
  do {
    const page = await list({ prefix: "meta/", cursor, limit: 1000 });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return (await Promise.all(blobs.map(async blob => {
    const response = await fetch(blob.url, { cache: "no-store" });
    if (!response.ok) throw new Error("อ่านรายการที่อัปโหลดไม่สำเร็จ");
    return response.json();
  })));
}

export async function GET() {
  if (!hasStorage()) return Response.json({ documents: [], configured: false }, { headers: { "Cache-Control": "no-store" } });
  try {
    const documents = await loadDocuments();
    return Response.json({ documents, configured: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ documents: [], error: "โหลดเอกสารที่อัปโหลดไม่สำเร็จ" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request) {
  if (!hasStorage()) return Response.json({ error: "ยังไม่ได้เชื่อม Vercel Blob" }, { status: 503 });
  if (!isAdmin(request.headers.get("authorization")?.replace(/^Bearer\s+/i, ""))) return Response.json({ error: "รหัสผ่านแอดมินไม่ถูกต้อง" }, { status: 401 });
  try {
    const input = await request.json();
    const chosen = selection(input.type, input.committee, Number(input.number), Number(input.year));
    if (!chosen || typeof input.url !== "string" || typeof input.text !== "string" || !input.text.trim() || input.text.length > 1_500_000) throw new Error("ข้อมูลเอกสารไม่ถูกต้อง");
    const documents = await loadDocuments();
    if (documents.some(doc => usedSlot(doc) === slotKey(input.type, input.committee, Number(input.number), chosen.year))) {
      return Response.json({ error: "รายการนี้มีไฟล์อยู่แล้ว กรุณาเลือกครั้งที่อื่น" }, { status: 409 });
    }
    const stored = await head(input.url);
    if (!stored.pathname.startsWith("docs/") || !stored.pathname.endsWith(`/${chosen.fileName}`) || stored.contentType !== "application/pdf") throw new Error("ไฟล์ที่อัปโหลดไม่ตรงกับตัวเลือก");
    const doc = { id: randomUUID(), title: chosen.title, type: chosen.type, committee: chosen.committee, committeeKey: input.committee, year: chosen.year, number: chosen.number, url: stored.url, text: input.text, ocrStatus: "indexed" };
    await put(`meta/${chosen.year}/${input.type}/${input.committee}/${chosen.number}.json`, JSON.stringify(doc), { access: "public", contentType: "application/json", addRandomSuffix: false });
    return Response.json({ document: doc }, { status: 201 });
  } catch (error) {
    return Response.json({ error: error.message || "บันทึกรายการไม่สำเร็จ" }, { status: 400 });
  }
}
