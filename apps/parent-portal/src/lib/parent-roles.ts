/** The backend gives parent access only to the PARENT role (ROLE_ prefix tolerated). */
const PARENT_ROLES = new Set(["PARENT", "ROLE_PARENT"]);

export function isParentRoles(roles: readonly string[] | null | undefined): boolean {
  return !!roles?.some((r) => PARENT_ROLES.has(String(r).toUpperCase()));
}
