import type { OrgRole, OrgType } from "@lumohub/family-shared";

export const ORG_TYPE_LABELS: Record<OrgType, string> = {
  nursing_home: "Viện dưỡng lão",
  disability_center: "Trung tâm hỗ trợ người khuyết tật",
  clinic: "Phòng khám / Điều dưỡng",
  insurance_partner: "Đối tác bảo hiểm",
};

export const ROLE_LABELS: Record<OrgRole, string> = {
  org_admin: "Quản trị tổ chức",
  care_staff: "Điều dưỡng trực",
  viewer: "Chỉ xem",
};
