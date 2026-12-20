import { parentAuth } from "@/lib/parent-auth";

export const GET = parentAuth.session;

export const dynamic = "force-dynamic";
