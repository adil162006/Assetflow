import { describe, expect, test } from "bun:test";
import { selectMembershipForOrganization } from "./membership-policy";

const memberships = [
  { organizationId: { toString: () => "org-a" } },
  { organizationId: { toString: () => "org-b" } },
];

describe("selectMembershipForOrganization", () => {
  test("selects sole membership when no organization cookie is needed", () => {
    expect(selectMembershipForOrganization([memberships[0]])).toBe(memberships[0]);
  });

  test("requires active organization selection for multiple memberships", () => {
    expect(selectMembershipForOrganization(memberships)).toBeUndefined();
  });

  test("only selects a supplied organization with membership", () => {
    expect(selectMembershipForOrganization(memberships, "org-b")).toBe(memberships[1]);
    expect(selectMembershipForOrganization(memberships, "org-x")).toBeUndefined();
  });
});
