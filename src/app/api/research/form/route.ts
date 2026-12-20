import { readFile } from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";

const filename = "فرم تکمیل اطلاعات.docx";

export async function GET() {
  const file = await readFile(path.join(process.cwd(), filename)).catch(() => null);
  if (!file) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
