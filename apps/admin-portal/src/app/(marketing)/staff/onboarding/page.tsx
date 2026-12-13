import { notFound, redirect } from "next/navigation";
import { ONBOARDING_TOKEN_RE } from "@/lib/hr-recruitment-api";

/** The backend's own onboarding links use `/staff/onboarding?token=…`; the form lives at `/staff-onboarding/{token}`. */
export default async function StaffOnboardingLinkPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const value = Array.isArray(token) ? token[0] : token;
  if (!value || !ONBOARDING_TOKEN_RE.test(value)) notFound();
  redirect(`/staff-onboarding/${value}`);
}
