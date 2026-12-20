import { referencePdf, researchCatalog } from "@/lib/research";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const file = params.get("file");
  const headers = { "Cache-Control": "no-store" };
  if (file === null) return Response.json(await researchCatalog(), { headers });

  const pdf = await referencePdf(params.get("field") ?? "", params.get("project"), file).catch(() => null);
  if (!pdf) return new Response(null, { status: 404, headers });

  const filename = encodeURIComponent(file).replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16));
  return new Response(new Uint8Array(pdf), {
    headers: {
      ...headers,
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
