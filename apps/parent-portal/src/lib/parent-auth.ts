import { createAuthHandlers } from "@kinder-pilot/api-client/server";
import { PARENT_COOKIES } from "@kinder-pilot/api-client/session";

/** The family app's own session cookies (`kpp_at` / `kpp_sess`), separate from the staff portal's. */
export const parentAuth = createAuthHandlers(PARENT_COOKIES);
