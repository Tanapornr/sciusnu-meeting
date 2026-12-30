import { handleUpload } from "@vercel/blob/client";
import { isAdmin, hasStorage } from "../lib/auth.mjs";
import { selection } from "../lib/catalog.mjs";

export async function POST(request) {
  if (!hasStorage()) return Response.json({ error: "ยังไม่ได้เชื่อม Vercel Blob" }, { status: 503 });
  try {
    const body = await request.json();
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const payload = JSON.parse(clientPayload || "{}");
        if (!isAdmin(payload.password)) throw new Error("รหัสผ่านแอดมินไม่ถูกต้อง");
        const chosen = selection(payload.type, payload.committee, Number(payload.number), Number(payload.year));
        if (!chosen || !/^docs\/[a-f0-9-]{36}\//.test(pathname) || !pathname.endsWith(`/${chosen.fileName}`)) {
          throw new Error("ชื่อไฟล์หรือตัวเลือกไม่ถูกต้อง");
        }
        return {
          allowedContentTypes: ["application/pdf"],
          maximumSizeInBytes: 100 * 1024 * 1024,
          addRandomSuffix: false,
          tokenPayload: JSON.stringify({ type: payload.type, committee: payload.committee, number: payload.number, year: payload.year }),
        };
      },
      onUploadCompleted: async () => {},
    });
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error.message || "อัปโหลดไม่สำเร็จ" }, { status: 400 });
  }
}
