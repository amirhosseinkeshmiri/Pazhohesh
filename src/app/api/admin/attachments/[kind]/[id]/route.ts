import { Readable } from "node:stream";
import { verifyAdminSession } from "@/lib/admin-auth";
import { getPrisma } from "@/lib/prisma";
import { isAttachmentKind, openAttachment } from "@/lib/upload";

export const runtime = "nodejs";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

function failure(status: number, message: string) {
  return Response.json({ message }, { status, headers });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ kind: string; id: string }> },
) {
  if (!(await verifyAdminSession())) return failure(401, "لطفاً وارد پنل مدیریت شوید.");
  const { kind, id } = await params;
  if (!isAttachmentKind(kind) || !/^[a-z0-9_-]{1,128}$/i.test(id)) {
    return failure(400, "درخواست دریافت فایل معتبر نیست.");
  }

  try {
    const db = getPrisma();
    let key: string | null | undefined;
    if (kind === "researcher") {
      const record = await db.researcherSubmission.findUnique({ where: { id }, select: { attachmentPath: true } });
      key = record?.attachmentPath;
    } else {
      const record = await db.companySubmission.findUnique({
        where: { id },
        select: { attachmentPath: true, completedFormPath: true },
      });
      key = kind === "company-form" ? record?.completedFormPath : record?.attachmentPath;
    }
    const attachment = await openAttachment(kind, key ?? null);
    if (!attachment) return failure(404, "فایل در دسترس نیست.");

    const filename = encodeURIComponent(attachment.downloadName)
      .replace(/['()*]/g, character => "%" + character.charCodeAt(0).toString(16));
    const stream = Readable.toWeb(attachment.file.createReadStream(), { strategy: { highWaterMark: 1 } });
    return new Response(stream as ReadableStream<Uint8Array>, {
      headers: {
        ...headers,
        "Content-Type": attachment.type,
        "Content-Length": String(attachment.size),
        "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
      },
    });
  } catch {
    return failure(500, "خطا در دریافت فایل. لطفاً دوباره تلاش کنید.");
  }
}
