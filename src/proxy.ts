import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "ame_admin";

/**
 * Quick first check: no session cookie → login page. The real check (session
 * looked up in the database) happens in requireAdmin() on every admin page
 * and server action.
 */
export function proxy(req: NextRequest) {
  if (req.nextUrl.pathname === "/admin/login") return NextResponse.next();
  if (req.cookies.get(SESSION_COOKIE)?.value) return NextResponse.next();
  return NextResponse.redirect(new URL("/admin/login", req.url));
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
