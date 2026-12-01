import { z } from "zod";
import {
  AdminHubReadSchema,
  AdminHubUnclaimResponseSchema,
  AdminOtaDispatchResponseSchema,
  AdminOverviewReadSchema,
  AdminUserReadSchema,
  type AdminHubRead,
  type AdminHubUnclaimResponse,
  type AdminOtaDispatchRequest,
  type AdminOtaDispatchResponse,
  type AdminOverviewRead,
  type AdminUserPatch,
  type AdminUserRead,
} from "../schemas/admin.ts";
import { VapidPublicKeyResponseSchema, type VapidPublicKeyResponse } from "../schemas/care.ts";
import { HouseholdReadSchema, type HouseholdRead } from "../schemas/household.ts";
import { type IncidentResolveRequest, type IncidentStatus } from "../schemas/incident.ts";
import {
  OrgInviteResponseSchema,
  OrgDashboardReadSchema,
  OrgIncidentReadSchema,
  OrgMemberReadSchema,
  OrganizationReadSchema,
  type OrgDashboardRead,
  type OrgHouseholdAttach,
  type OrgHouseholdCreate,
  type OrgIncidentRead,
  type OrgMemberAdd,
  type OrgMemberRead,
  type OrganizationCreate,
  type OrganizationPatch,
  type OrganizationRead,
} from "../schemas/organization.ts";
import type { HttpRequester } from "./http.ts";

const StatusOkSchema = z.object({ status: z.string() }).passthrough();

export function createAdminOrgEndpoints(http: HttpRequester) {
  return {
    getVapidPublicKey: (): Promise<VapidPublicKeyResponse> =>
      http.requestJson("/push/vapid-public-key", VapidPublicKeyResponseSchema),

    getAdminOverview: (): Promise<AdminOverviewRead> =>
      http.requestJson("/admin/overview", AdminOverviewReadSchema),
    listAdminUsers: (params?: {
      limit?: number;
      offset?: number;
      q?: string;
    }): Promise<AdminUserRead[]> => {
      const qs = new URLSearchParams();
      if (params?.limit !== undefined) qs.set("limit", String(params.limit));
      if (params?.offset !== undefined) qs.set("offset", String(params.offset));
      if (params?.q?.trim()) qs.set("q", params.q.trim());
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      return http.requestJson(`/admin/users${suffix}`, z.array(AdminUserReadSchema));
    },
    patchAdminUser: (uid: number, payload: AdminUserPatch): Promise<AdminUserRead> =>
      http.requestJson(`/admin/users/${uid}`, AdminUserReadSchema, {
        method: "PATCH",
        body: payload,
      }),
    listAdminHubs: (params?: { limit?: number; offset?: number }): Promise<AdminHubRead[]> => {
      const qs = new URLSearchParams();
      if (params?.limit !== undefined) qs.set("limit", String(params.limit));
      if (params?.offset !== undefined) qs.set("offset", String(params.offset));
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      return http.requestJson(`/admin/hubs${suffix}`, z.array(AdminHubReadSchema));
    },
    forceUnclaimHub: (hubId: number): Promise<AdminHubUnclaimResponse> =>
      http.requestJson(`/admin/hubs/${hubId}/unclaim`, AdminHubUnclaimResponseSchema, {
        method: "POST",
        body: {},
      }),
    dispatchHubOta: (
      hubId: number,
      payload: AdminOtaDispatchRequest
    ): Promise<AdminOtaDispatchResponse> =>
      http.requestJson(`/admin/hubs/${hubId}/ota-update`, AdminOtaDispatchResponseSchema, {
        method: "POST",
        body: payload,
      }),

    listOrgs: (): Promise<OrganizationRead[]> =>
      http.requestJson("/orgs", z.array(OrganizationReadSchema)),
    createOrg: (payload: OrganizationCreate): Promise<OrganizationRead> =>
      http.requestJson("/orgs", OrganizationReadSchema, { method: "POST", body: payload }),
    getOrg: (orgId: number): Promise<OrganizationRead> =>
      http.requestJson(`/orgs/${orgId}`, OrganizationReadSchema),
    patchOrg: (orgId: number, payload: OrganizationPatch): Promise<OrganizationRead> =>
      http.requestJson(`/orgs/${orgId}`, OrganizationReadSchema, {
        method: "PATCH",
        body: payload,
      }),
    createOrgInvite: (orgId: number, payload: { email: string; role?: OrgMemberAdd["role"] }) =>
      http.requestJson(`/orgs/${orgId}/invites`, OrgInviteResponseSchema, { method: "POST", body: payload }),
    joinOrg: (inviteCode: string): Promise<OrganizationRead> =>
      http.requestJson("/orgs/join", OrganizationReadSchema, { method: "POST", body: { invite_code: inviteCode } }),
    listOrgMembers: (orgId: number): Promise<OrgMemberRead[]> =>
      http.requestJson(`/orgs/${orgId}/members`, z.array(OrgMemberReadSchema)),
    upsertOrgMember: (orgId: number, payload: OrgMemberAdd): Promise<OrgMemberRead> =>
      http.requestJson(`/orgs/${orgId}/members`, OrgMemberReadSchema, {
        method: "POST",
        body: payload,
      }),
    removeOrgMember: (orgId: number, uid: number) =>
      http.requestJson(`/orgs/${orgId}/members/${uid}`, StatusOkSchema, { method: "DELETE" }),
    listOrgHouseholds: (orgId: number): Promise<HouseholdRead[]> =>
      http.requestJson(`/orgs/${orgId}/households`, z.array(HouseholdReadSchema)),
    createOrgHousehold: (orgId: number, payload: OrgHouseholdCreate): Promise<HouseholdRead> =>
      http.requestJson(`/orgs/${orgId}/households`, HouseholdReadSchema, {
        method: "POST",
        body: payload,
      }),
    attachOrgHousehold: (orgId: number, payload: OrgHouseholdAttach): Promise<HouseholdRead> =>
      http.requestJson(`/orgs/${orgId}/households/attach`, HouseholdReadSchema, {
        method: "POST",
        body: payload,
      }),
    detachOrgHousehold: (orgId: number, householdId: number) =>
      http.requestJson(`/orgs/${orgId}/households/${householdId}`, StatusOkSchema, {
        method: "DELETE",
      }),
    getOrgDashboard: (orgId: number): Promise<OrgDashboardRead> =>
      http.requestJson(`/orgs/${orgId}/dashboard`, OrgDashboardReadSchema),
    listOrgIncidents: (
      orgId: number,
      statusFilter?: IncidentStatus
    ): Promise<OrgIncidentRead[]> => {
      const suffix = statusFilter ? `?status_filter=${statusFilter}` : "";
      return http.requestJson(`/orgs/${orgId}/incidents${suffix}`, z.array(OrgIncidentReadSchema));
    },
    claimCheckOrgIncident: (orgId: number, iid: number): Promise<OrgIncidentRead> =>
      http.requestJson(`/orgs/${orgId}/incidents/${iid}/claim-check`, OrgIncidentReadSchema, {
        method: "POST",
        body: {},
      }),
    resolveOrgIncident: (
      orgId: number,
      iid: number,
      payload: IncidentResolveRequest
    ): Promise<OrgIncidentRead> =>
      http.requestJson(`/orgs/${orgId}/incidents/${iid}/resolve`, OrgIncidentReadSchema, {
        method: "POST",
        body: payload,
      }),
  };
}
