import { randomUUID } from "node:crypto";
import { head, list, put } from "@vercel/blob";
import { isAdmin, hasStorage } from "../lib/auth.mjs";
import { selection } from "../lib/catalog.mjs";

export async function GET() {
  if (!hasStorage()) return Response.json({ documents: [], configured: false }, { headers: { "Cache-Control": "no-store" } });
  try {
    const blobs = [];
    let cursor;
    do {
      const page = await list({ prefix: "meta/", cursor, limit: 1000 });
      blobs.push(...page.blobs);
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    const documents = (await Promise.all(blobs.map(async blob => {
      const response = await fetch(blob.url);
      return response.ok ? response.json() : null;
    }))).filter(Boolean);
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
    const chosen = selection(input.type, input.committee, Number(input.number));
    if (!chosen || typeof input.url !== "string" || typeof input.text !== "string" || input.text.length > 1_500_000) throw new Error("ข้อมูลเอกสารไม่ถูกต้อง");
    const stored = await head(input.url);
    if (!stored.pathname.startsWith("docs/") || !stored.pathname.endsWith(`/${chosen.fileName}`) || stored.contentType !== "application/pdf") throw new Error("ไฟล์ที่อัปโหลดไม่ตรงกับตัวเลือก");
    const doc = { id: randomUUID(), title: chosen.title, type: chosen.type, committee: chosen.committee, year: chosen.year, number: chosen.number, url: stored.url, text: input.text, ocrStatus: input.text.trim() ? "indexed" : "no_text" };
    await put(`meta/${doc.id}.json`, JSON.stringify(doc), { access: "public", contentType: "application/json", addRandomSuffix: false });
    return Response.json({ document: doc }, { status: 201 });
  } catch (error) {
    return Response.json({ error: error.message || "บันทึกรายการไม่สำเร็จ" }, { status: 400 });
  }
}
