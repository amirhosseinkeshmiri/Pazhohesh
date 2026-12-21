import { NextResponse, type NextRequest } from "next/server";

// The production static-file index also matches URL-decoded paths.
export const config = { matcher: ["/uploads/:path*", "/([^/]*%.*)"] };

export function proxy(request: NextRequest) {
  let pathname: string;
  try {
    pathname = decodeURIComponent(request.nextUrl.pathname);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (/^\/uploads(?:\/|$)/i.test(pathname)) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
  return NextResponse.next();
}
