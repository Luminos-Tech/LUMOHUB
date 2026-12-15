import React from "react";
import { View } from "react-native";
import { ShieldCheck } from "lucide-react-native";
import { type IncidentRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { type BadgeTone, StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatShortDate, formatTimeHHMM, incidentLabelVi } from "@/lib/format";

interface SafetyIncidentTimelineCardProps {
  incidents: IncidentRead[];
  timezone: string;
}

function mapIncidentBadge(status: IncidentRead["status"]): { tone: BadgeTone; label: string } {
  switch (status) {
    case "open":
      return { tone: "danger", label: "Đang mở" };
    case "checking":
      return { tone: "warn", label: "Đang kiểm tra" };
    case "resolved":
      return { tone: "safe", label: "Đã xử lý" };
    case "false_alarm":
      return { tone: "offline", label: "Báo nhầm" };
  }
}

export function SafetyIncidentTimelineCard({
  incidents,
  timezone,
}: SafetyIncidentTimelineCardProps) {
  const { colors } = useLumoTheme();
  const recent = [...incidents]
    .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at))
    .slice(0, 8);

  const dotColor = (tone: BadgeTone) =>
    tone === "danger"
      ? colors.danger
      : tone === "warn"
        ? colors.warn
        : tone === "safe"
          ? colors.safe
          : colors.offline;

  return (
    <SurfaceCard style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText variant="h2">Nhật ký an toàn gần đây</AppText>
          <AppText variant="caption" color={colors.textMuted}>
            Dữ liệu tham khảo gia đình trong giai đoạn nguyên mẫu
          </AppText>
        </View>
        <AppText variant="caption" color={colors.textMuted} style={{ fontVariant: ["tabular-nums"], flexShrink: 0 }}>
          {`${recent.length} sự kiện`}
        </AppText>
      </View>

      {recent.length === 0 ? (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.border,
            paddingTop: 10,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
          }}
        >
          <ShieldCheck size={17} color={colors.safeInk} />
          <AppText variant="secondary" style={{ flex: 1 }}>
            Chưa có cảnh báo bất thường nào được ghi nhận gần đây.
          </AppText>
        </View>
      ) : (
        <View>
          {recent.map((inc, idx) => {
            const badge = mapIncidentBadge(inc.status);
            const hasMore = idx < recent.length - 1;
            return (
              <View key={inc.id} style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ width: 14, alignItems: "center", paddingTop: 6 }}>
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      backgroundColor: dotColor(badge.tone),
                    }}
                  />
                  {hasMore ? (
                    <View
                      style={{
                        width: 2,
                        flex: 1,
                        marginTop: 4,
                        backgroundColor: colors.border,
                      }}
                    />
                  ) : null}
                </View>

                <View
                  style={{
                    flex: 1,
                    minWidth: 0,
                    paddingBottom: hasMore ? 12 : 0,
                    borderBottomWidth: hasMore ? 1 : 0,
                    borderBottomColor: colors.border,
                    marginBottom: hasMore ? 12 : 0,
                    gap: 6,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <AppText variant="label">{incidentLabelVi(inc.incident_type)}</AppText>
                      <AppText variant="caption" color={colors.textSecondary} style={{ fontVariant: ["tabular-nums"] }}>
                        {formatTimeHHMM(inc.occurred_at, timezone)} · {formatShortDate(inc.occurred_at, timezone)}
                        {inc.resolved_at ? ` · Đóng ${formatTimeHHMM(inc.resolved_at, timezone)}` : ""}
                      </AppText>
                    </View>
                    <View style={{ flexShrink: 0, paddingTop: 1 }}>
                      <StatusBadge tone={badge.tone} label={badge.label} />
                    </View>
                  </View>
                  {inc.resolution_note ? (
                    <View
                      style={{
                        borderLeftWidth: 2,
                        borderLeftColor: colors.borderStrong,
                        paddingLeft: 10,
                        paddingVertical: 2,
                      }}
                    >
                      <AppText variant="caption" color={colors.textSecondary}>
                        {`Ghi chú: ${inc.resolution_note}`}
                      </AppText>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </SurfaceCard>
  );
}
