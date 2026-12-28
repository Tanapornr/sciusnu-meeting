import { hasStorage } from "../lib/auth.mjs";
export function GET() {
  return Response.json({ ready: Boolean(process.env.ADMIN_PASSWORD) && hasStorage() }, { headers: { "Cache-Control": "no-store" } });
}
