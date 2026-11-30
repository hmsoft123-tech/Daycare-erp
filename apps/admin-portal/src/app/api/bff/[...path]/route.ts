import { createBffProxy } from "@kinder-pilot/api-client/server";

/**
 * Authenticated proxy to the KinderPilot API (`/api/bff/<path>` → `/api/v1/<path>`).
 * Only integrated modules are reachable; add a pattern here when a module is integrated.
 */
const handler = createBffProxy({
  allow: [
    /^admissions(\/|$)/, // inquiries, kanban, enrollment, fee lock, waitlist, transfers, challans
    /^fees(\/|$)/, // structures, discounts, calculate
    /^hierarchy(\/|$)/, // company, branches, classrooms (assignment pickers)
    /^branches\/[^/]+\/staff$/, // branch staff user accounts
    /^students(\/|$)/,
    /^security\/rbac(\/|$)/, // role approvals, break-glass log
    /^companies\/[^/]+\/widget(\/key)?$/, // website widget settings, public key and key rotation
    // HR (modules 7.1–7.10): recruitment, staff records, operations, governance, PDFs
    /^hr\/recruitment\/(kanban|inquiries(\/\d{1,12}(\/(stage|schedule-interview|offer|interviews\/\d{1,12}\/score))?)?)$/,
    /^hr\/staff(\/summary|\/\d{1,12}(\/documents\/\d{1,12}\/verify)?)?$/,
    /^hr\/operations\/staff\/\d{1,12}\/(leave-requests|overtime|qualifications|training|reference-checks|policy-acknowledgements|biometric-id)$/,
    /^hr\/operations\/(shifts|leaves(\/\d{1,12}\/status)?|overtime(\/\d{1,12}\/status)?|requisitions(\/\d{1,12}\/approve)?)$/,
    /^hr\/operations\/therapists(\/profile|\/\d{1,12}(\/sessions)?)?$/,
    /^hr\/governance\/(payroll(\/generate|\/advance-loan|\/\d{1,12}\/workflow)?|analytics\/dashboard)$/,
    /^hr\/governance\/(incidents(\/\d{1,12}\/resolve)?|grievances(\/\d{1,12}\/resolve)?|disciplinary-actions|blacklist|exits(\/\d{1,12})?|exit\/clearance|staff\/\d{1,12}\/exit)$/,
    /^hr\/documents\/staff\/\d{1,12}\/(id-card|offer-letter|experience-certificate|warning-letter)$/,
  ],
});

export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };

export const dynamic = "force-dynamic";
