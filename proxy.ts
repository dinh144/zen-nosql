import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-zen-language", request.nextUrl.searchParams.get("lang") === "en" ? "en" : "vi");
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/", "/admin/:path*", "/cart", "/catalogue", "/orders/:path*", "/products/:path*", "/scenes", "/seller/:path*"] };
