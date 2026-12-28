import { createHash, timingSafeEqual } from "node:crypto";
export function isAdmin(value) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || typeof value !== "string") return false;
  const a = createHash("sha256").update(value).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
export function hasStorage() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}
