import { NextResponse, type NextRequest } from "next/server";
import { resolveTenantSlugFromHost } from "@kinder-pilot/api-client/tenant";
import { PARENT_COOKIES, unsealSession } from "@kinder-pilot/api-client/session";
import { isParentRoles } from "@/lib/parent-roles";

const STATIC_EXT =
  /\.(ico|png|jpg|jpeg|svg|gif|webp|css|js|map|txt|woff|woff2|ttf|eot)$/i;

const PUBLIC_PATHS = ["/login"];

function isStaticOrApi(pathname: string): boolean {
  if (pathname.startsWith("/_next") || pathname.startsWith("/api")) return true;
  if (pathname === "/favicon.ico") return true;
  return STATIC_EXT.test(pathname);
}

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Parent portal edge routing:
 * 1. Resolve tenant from host
 * 2. Auth gate: the signed session cookie of a parent account (set by /api/auth/login)
 * 3. Rewrite into /i/parents/[tenant]/...
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isStaticOrApi(pathname)) {
    return NextResponse.next();
  }

  // Internal rewrite targets — reaching them directly would bypass the auth gate
  // and host → tenant resolution below.
  if (pathname.startsWith("/i/parents/")) {
    return process.env.NODE_ENV === "production"
      ? new NextResponse(null, { status: 404 })
      : NextResponse.next();
  }

  const host = request.headers.get("host") ?? "";
  const tenant =
    resolveTenantSlugFromHost(host) ??
    process.env.NEXT_PUBLIC_DEFAULT_TENANT ??
    "kinder-pilot";

  const headers = new Headers(request.headers);
  headers.set("x-tenant-slug", tenant);

  const session = await unsealSession(request.cookies.get(PARENT_COOKIES.session)?.value);
  const authed = !!session && !!request.cookies.get(PARENT_COOKIES.access)?.value && isParentRoles(session.roles);

  // Unauthenticated users → /login (visible URL)
  if (!authed && !isPublic(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // Authenticated on login/root → /home
  if (authed && (pathname === "/" || pathname === "/login")) {
    const url = request.nextUrl.clone();
    url.pathname = "/home";
    return NextResponse.redirect(url);
  }

  const url = request.nextUrl.clone();
  const path = pathname === "/" ? "/home" : pathname;
  url.pathname = `/i/parents/${tenant}${path}`;

  return NextResponse.rewrite(url, { request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
