import { createBffProxy } from "@kinder-pilot/api-client/server";
import { PARENT_COOKIES } from "@kinder-pilot/api-client/session";

/**
 * Authenticated proxy for the family app (`/api/bff/<path>` → `/api/v1/<path>`). Only the
 * calls a parent may make are reachable; the backend also limits every call to the
 * parent's own children.
 */
const STUDENT = String.raw`students\/\d{1,12}`;
const handler = createBffProxy({
  cookies: PARENT_COOKIES,
  allow: [
    /^parent\/home$/,
    /^notifications(\/(unread-count|read-all|preferences|\d{1,12}\/read))?$/,
    /^conversations(\/\d{1,12}\/messages)?$/,
    new RegExp(`^${STUDENT}$`),
    new RegExp(
      `^${STUDENT}\\/(care-needs|care-logs|incidents(\\/\\d{1,12}\\/acknowledge)?|medications(\\/\\d{1,12}\\/(permission|doses))?|milestones|progress-reports|documents(\\/\\d{1,12}\\/pdf)?|consents|leave-requests|pickup-pin|pickup-code|payments|challans|charges|attendance|contacts|pickup-schedule)$`
    ),
    /^student-leave-requests\/\d{1,12}\/cancel$/,
    /^payments\/\d{1,12}\/receipt$/,
    /^challans\/[A-Za-z0-9_-]{1,60}\/pdf$/,
    /^policies(\/\d{1,12}\/versions)?$/,
    /^milestones$/,
  ],
});

export { handler as GET, handler as POST, handler as PUT, handler as DELETE };

export const dynamic = "force-dynamic";
