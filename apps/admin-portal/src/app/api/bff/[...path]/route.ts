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
    /^programs(\/\d{1,12}(\/activate)?)?$/, // company programs (grades)
    /^classrooms\/\d{1,12}\/(teachers(\/\d{1,12})?|summary|ratio)$/, // classroom teachers, daily summary, ratio
    /^students(\/|$)/,
    /^fee-adjustments(\/\d{1,12}\/decision)?$/, // refunds, credit notes, corrections, reversals (phase 3)
    /^payments(\/\d{1,12}\/receipt)?$/, // part payments and receipt PDFs (phase 3)
    /^challans\/[A-Za-z0-9_-]{1,60}\/pdf$/, // challan PDF
    /^expenses(\/\d{1,12}\/void)?$/,
    /^reports\/finance\/(profit-loss|outstanding)$/,
    /^school-settings\/billing$/,
    // Communication (phase 4)
    /^notifications(\/(unread-count|read-all|preferences|\d{1,12}\/read))?$/,
    /^conversations(\/\d{1,12}\/(messages|close))?$/,
    /^student-leave-requests(\/\d{1,12}\/(decision|cancel))?$/,
    /^broadcasts(\/\d{1,12})?$/,
    /^notification-templates(\/[A-Z][A-Z0-9_]{0,59})?$/,
    /^school-settings\/communication$/,
    /^message-accounts(\/(SMS|WHATSAPP)(\/test)?)?$/,
    /^security\/rbac(\/|$)/, // role approvals, break-glass log
    /^companies\/[^/]+\/widget(\/key)?$/, // website widget settings, public key and key rotation
    // HR (modules 7.1–7.10): recruitment, staff records, operations, governance, PDFs
    /^hr\/recruitment\/(kanban|inquiries(\/\d{1,12}(\/(stage|schedule-interview|offer|interviews\/\d{1,12}\/score|checklist(\/\d{1,12})?))?)?)$/,
    /^hr\/recruitment\/interviews\/\d{1,12}\/(panel|scores(\/mine)?)$/, // interview panels and score sheets (phase 5)
    /^hr\/staff(\/summary|\/\d{1,12}(\/documents\/\d{1,12}\/verify)?)?$/,
    /^hr\/staff\/\d{1,12}\/(salary|login|policies|leave-balances|leave-adjustments|health-records(\/\d{1,12})?|appraisals(\/\d{1,12}(\/complete)?)?)$/,
    /^hr\/operations\/staff\/\d{1,12}\/(leave-requests|overtime|qualifications|training|reference-checks|policy-acknowledgements|biometric-id)$/,
    /^hr\/operations\/(shifts|leaves(\/\d{1,12}\/status)?|overtime(\/\d{1,12}\/status)?|requisitions(\/\d{1,12}\/(approve|close))?)$/,
    /^hr\/operations\/therapists(\/profile|\/\d{1,12}(\/sessions)?)?$/,
    /^hr\/governance\/(payroll(\/generate|\/advance-loan|\/workflow|\/\d{1,12}\/(workflow|payslip(\/pdf)?))?|analytics\/dashboard)$/,
    /^hr\/governance\/(incidents(\/\d{1,12}\/(resolve|steps))?|grievances(\/\d{1,12}\/resolve)?|disciplinary-actions|blacklist|exits(\/\d{1,12}(\/(settlement(\/pdf)?|interview))?)?|exit\/clearance|staff\/\d{1,12}\/exit)$/,
    // HR phase 5: own HR page, salary setup, settlements, leave setup, therapy, reports, settings
    /^hr\/me\/(leaves(\/\d{1,12}\/cancel)?|leave-balances|payslips(\/\d{1,12}\/pdf)?|policies(\/\d{1,12}\/sign)?|appraisals)$/,
    /^hr\/(salary-components(\/\d{1,12})?|salary-tax-rules|leave-carry-over|substitutes)$/,
    /^hr\/settlements\/\d{1,12}\/(approve|paid)$/,
    /^hr\/reports\/(payroll-cost|workforce|vacancies|deadlines)$/,
    /^hr\/leave-types(\/[A-Za-z0-9_-]{1,40})?$/,
    /^hr\/documents\/staff\/\d{1,12}\/(id-card|offer-letter|experience-certificate|warning-letter|transfer-letter|clearance-certificate|evaluation-form\/\d{1,12})$/,
    /^therapy-plans(\/\d{1,12}\/(close|sessions))?$/,
    /^therapy-sessions\/\d{1,12}$/,
    /^therapists\/(me|\d{1,12}\/(plans|schedule))$/,
    /^school-settings\/hr$/,
  ],
});

export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };

export const dynamic = "force-dynamic";
