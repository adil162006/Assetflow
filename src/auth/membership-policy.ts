export function selectMembershipForOrganization<
  T extends { organizationId: { toString(): string } }
>(memberships: T[], activeOrganizationId?: string) {
  if (memberships.length === 1) return memberships[0];
  if (!activeOrganizationId) return undefined;
  return memberships.find(
    (membership) => membership.organizationId.toString() === activeOrganizationId
  );
}
