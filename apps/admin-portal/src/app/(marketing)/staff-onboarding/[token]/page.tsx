import { notFound } from "next/navigation";
import { StaffOnboardingClient } from "@/components/hr/onboarding/StaffOnboardingClient";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { ONBOARDING_TOKEN_RE } from "@/lib/hr-recruitment-api";

export const metadata = {
  title: "Staff Onboarding | Kinder Pilot",
  description: "Upload your compliance documents and sign the staff policies.",
  robots: { index: false, follow: false },
};

interface Props {
  params: Promise<{ token: string }>;
}

/** Link HR sends after extending an offer (`POST /hr/recruitment/inquiries/{id}/offer`). */
export default async function StaffOnboardingPage({ params }: Props) {
  const { token } = await params;
  if (!ONBOARDING_TOKEN_RE.test(token)) notFound();
  return (
    <QueryProvider>
      <StaffOnboardingClient token={token} />
    </QueryProvider>
  );
}
