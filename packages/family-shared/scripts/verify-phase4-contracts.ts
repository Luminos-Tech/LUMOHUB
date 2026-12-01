import assert from "node:assert/strict";
import { z } from "zod";
import {
  AdminHubReadSchema,
  AdminHubUnclaimResponseSchema,
  AdminOtaDispatchRequestSchema,
  AdminOtaDispatchResponseSchema,
  AdminOverviewReadSchema,
  AdminUserPatchSchema,
  AdminUserReadSchema,
  ErrorEnvelopeSchema,
  HouseholdReadSchema,
  IncidentResolveRequestSchema,
  OrgDashboardReadSchema,
  OrgHouseholdAttachSchema,
  OrgHouseholdCreateSchema,
  OrgIncidentReadSchema,
  OrgInviteRequestSchema,
  OrgInviteResponseSchema,
  OrgJoinRequestSchema,
  OrgMemberAddSchema,
  OrgMemberReadSchema,
  OrganizationCreateSchema,
  OrganizationPatchSchema,
  OrganizationReadSchema,
  RegisterRequestSchema,
  SchedulePatchSchema,
  VapidPublicKeyResponseSchema,
  WEEKDAY_BITS,
  WsBandDiscoveredSchema,
  WsFamilyServerMessageSchema,
} from "../src/index.ts";

export function verifyPhase4Contracts(
  rest: Record<string, Record<string, unknown>>,
  ws: Record<string, unknown[]>,
  verify: (label: string, schema: z.ZodTypeAny, data: unknown) => void
): void {
  verify("POST /api/v2/orgs", OrganizationCreateSchema, rest["POST /api/v2/orgs"]?.request);
  verify("GET /api/v2/orgs", z.array(OrganizationReadSchema), rest["GET /api/v2/orgs"]?.response);
  verify("GET /api/v2/orgs/{org_id}", OrganizationReadSchema, rest["GET /api/v2/orgs/{org_id}"]?.response);
  verify("PATCH /api/v2/orgs/{org_id}", OrganizationPatchSchema, rest["PATCH /api/v2/orgs/{org_id}"]?.request);
  verify("GET /api/v2/orgs/{org_id}/members", z.array(OrgMemberReadSchema), rest["GET /api/v2/orgs/{org_id}/members"]?.response);
  verify("POST /api/v2/orgs/{org_id}/members", OrgMemberAddSchema, rest["POST /api/v2/orgs/{org_id}/members"]?.request);
  const orgInvite = rest["POST /api/v2/orgs/{org_id}/invites"];
  const orgJoin = rest["POST /api/v2/orgs/join"];
  if (orgInvite && orgJoin) {
    verify("POST /api/v2/orgs/{org_id}/invites (request)", OrgInviteRequestSchema, orgInvite.request);
    verify("POST /api/v2/orgs/{org_id}/invites (response)", OrgInviteResponseSchema, orgInvite.response);
    verify("POST /api/v2/orgs/join", OrgJoinRequestSchema, orgJoin.request);
    if (orgJoin.response) verify("POST /api/v2/orgs/join (response)", OrganizationReadSchema, orgJoin.response);
  } else {
    console.log("Org invite fixture pending backend handoff.");
  }
  verify("GET /api/v2/orgs/{org_id}/households", z.array(HouseholdReadSchema), rest["GET /api/v2/orgs/{org_id}/households"]?.response);
  verify("POST /api/v2/orgs/{org_id}/households", OrgHouseholdCreateSchema, rest["POST /api/v2/orgs/{org_id}/households"]?.request);
  verify("POST /api/v2/orgs/{org_id}/households/attach", OrgHouseholdAttachSchema, rest["POST /api/v2/orgs/{org_id}/households/attach"]?.request);
  verify("GET /api/v2/orgs/{org_id}/dashboard", OrgDashboardReadSchema, rest["GET /api/v2/orgs/{org_id}/dashboard"]?.response);
  verify("GET /api/v2/orgs/{org_id}/incidents", z.array(OrgIncidentReadSchema), rest["GET /api/v2/orgs/{org_id}/incidents"]?.response);
  verify("POST /api/v2/orgs/{org_id}/incidents/{iid}/claim-check", ErrorEnvelopeSchema, rest["POST /api/v2/orgs/{org_id}/incidents/{iid}/claim-check"]?.error);
  verify("POST /api/v2/orgs/{org_id}/incidents/{iid}/resolve", IncidentResolveRequestSchema, rest["POST /api/v2/orgs/{org_id}/incidents/{iid}/resolve"]?.request);

  verify("GET /api/v2/push/vapid-public-key", VapidPublicKeyResponseSchema, rest["GET /api/v2/push/vapid-public-key"]?.response);

  verify("GET /api/v2/admin/overview", AdminOverviewReadSchema, rest["GET /api/v2/admin/overview"]?.response);
  verify("GET /api/v2/admin/users", z.array(AdminUserReadSchema), rest["GET /api/v2/admin/users"]?.response);
  verify("PATCH /api/v2/admin/users/{uid}", AdminUserPatchSchema, rest["PATCH /api/v2/admin/users/{uid}"]?.request);
  verify("GET /api/v2/admin/hubs", z.array(AdminHubReadSchema), rest["GET /api/v2/admin/hubs"]?.response);
  verify("POST /api/v2/admin/hubs/{hub_id}/unclaim", AdminHubUnclaimResponseSchema, rest["POST /api/v2/admin/hubs/{hub_id}/unclaim"]?.response);
  verify("POST /api/v2/admin/hubs/{hub_id}/ota-update (request)", AdminOtaDispatchRequestSchema, rest["POST /api/v2/admin/hubs/{hub_id}/ota-update"]?.request);
  verify("POST /api/v2/admin/hubs/{hub_id}/ota-update (response)", AdminOtaDispatchResponseSchema, rest["POST /api/v2/admin/hubs/{hub_id}/ota-update"]?.response);

  for (const frame of ws["/ws/family_owner_only"] ?? []) {
    verify("WS /ws/family_owner_only band.discovered", WsBandDiscoveredSchema, frame);
    verify("WS union band.discovered", WsFamilyServerMessageSchema, frame);
  }

  assert.equal(WEEKDAY_BITS.length, 7);
  assert.equal(WEEKDAY_BITS[0]?.bit, 1);
  assert.equal(WEEKDAY_BITS[6]?.bit, 64);
  assert.equal(
    SchedulePatchSchema.safeParse({
      title: "Uống thuốc",
      time_of_day: "08:30",
      days_mask: 127,
      is_enabled: true,
    }).success,
    true
  );
  assert.equal(
    RegisterRequestSchema.safeParse({
      email: "a@example.com",
      full_name: "Test",
      password: "short",
      platform: "web",
    }).success,
    false
  );
  assert.equal(
    AdminOtaDispatchRequestSchema.safeParse({
      version: "v2.2.0",
      url: "https://ota.example.com/fw.bin",
      sha256: "a".repeat(64),
    }).success,
    false
  );
  assert.equal(
    AdminOtaDispatchRequestSchema.safeParse({
      version: "2.2.0",
      url: "https://ota.example.com/fw.bin",
      sha256: "a".repeat(64),
    }).success,
    true
  );
}
