import { createPublicProxy } from "@kinder-pilot/api-client/server";

/**
 * Unauthenticated proxy for marketing-site forms and tokenized enrollment links
 * (`/api/public/<path>` → `/api/v1/public/<path>`).
 */
const handler = createPublicProxy({
  allow: [
    /^forms\/(general-inquiry|online-registration|employment-application|teacher-application|corporate-partnership|franchise-application|feedback|tour-appointment)$/,
    /^enrollment\/validate-token\/[A-Za-z0-9_-]{8,128}$/,
    /^enrollment\/[A-Za-z0-9_-]{8,128}\/(submit|documents)$/,
    // Website widget lookups for the public inquiry form (branches, programs per branch)
    /^widget\/[A-Za-z0-9_-]{8,128}\/branches(\/\d{1,12}\/programs)?$/,
    // Careers page: open vacancies and job applications (land on the HR recruitment board)
    /^widget\/[A-Za-z0-9_-]{8,128}\/careers\/(jobs|inquiries)$/,
    // Staff onboarding link from an HR offer: pre-fill, document upload, final submit
    /^staff-onboarding\/[A-Za-z0-9_-]{8,128}(\/(documents|submit))?$/,
  ],
});

export { handler as GET, handler as POST };

export const dynamic = "force-dynamic";
