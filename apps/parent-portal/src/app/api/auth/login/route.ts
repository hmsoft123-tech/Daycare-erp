import { NextResponse } from "next/server";
import { cookieOptions, PARENT_COOKIES } from "@kinder-pilot/api-client/session";
import { parentAuth } from "@/lib/parent-auth";
import { isParentRoles } from "@/lib/parent-roles";

/**
 * Parent sign-in: the shared BFF login (tenant from the Host, JWT in an HttpOnly cookie),
 * then a check that the account is a parent. Staff accounts are signed out again here, so a
 * staff login cannot open the family app (and its parent-only API calls would fail anyway).
 */
export async function POST(request: Request) {
  const res = await parentAuth.login(request);
  if (!res.ok) return res;
  let roles: string[] = [];
  try {
    const data = (await res.clone().json()) as { user?: { roles?: string[] } };
    roles = data.user?.roles ?? [];
  } catch {
    /* unreadable answer: treated as not a parent */
  }
  if (isParentRoles(roles)) return res;
  const denied = NextResponse.json(
    { message: "This is the family app. Staff sign in on the school's staff portal." },
    { status: 403, headers: { "Cache-Control": "no-store" } }
  );
  denied.cookies.set(PARENT_COOKIES.access, "", cookieOptions(0));
  denied.cookies.set(PARENT_COOKIES.session, "", cookieOptions(0));
  return denied;
}

export const dynamic = "force-dynamic";
