import { dialPhoneSafe } from "@/lib/dial-phone";
import React from "react";
import { Pressable, View } from "react-native";
import { Cake, Phone, Settings, Watch } from "lucide-react-native";
import { formatBirthDateVi, type BandOverview, type ElderRead, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { mobilityGroupLabelVi, wearModeLabelVi } from "@/lib/format";

interface EldersRosterCardProps {
  elders: ElderRead[];
  bands: BandOverview[];
  onManageElders: () => void;
}

export function EldersRosterCard({
  elders,
  bands,
  onManageElders,
}: EldersRosterCardProps) {
  const { colors } = useLumoTheme();

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 }}>
          <AppText variant="h2" numberOfLines={1}>Hồ sơ Ba Mẹ</AppText>
          <AppText variant="caption" color={colors.textMuted} style={{ fontVariant: ["tabular-nums"] }}>
            {elders.length}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quản lý hồ sơ Ba Mẹ"
          hitSlop={8}
          onPress={onManageElders}
          style={{ width: 34, height: 34, borderRadius: LUMO_RADIUS.pill, alignItems: "center", justifyContent: "center", flexShrink: 0 }}
        >
          <Settings size={17} color={colors.textSecondary} />
        </Pressable>
      </View>

      {elders.length === 0 ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Thêm tên, SĐT và ngày sinh để gọi nhanh và báo sinh nhật.
          </AppText>
        </View>
      ) : (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
          {elders.map((el, idx) => {
            const band = bands.find((b) => b.elder_profile_id === el.id);
            const hasNext = idx < elders.length - 1;
            return (
              <View
                key={el.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  paddingVertical: 10,
                  borderBottomWidth: hasNext ? 1 : 0,
                  borderBottomColor: colors.border,
                }}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                    <AppText variant="label">{el.display_name}</AppText>
                    <StatusBadge tone="accent" label={mobilityGroupLabelVi(el.mobility_group ?? "independent")} />
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                    <AppText variant="caption" color={colors.textSecondary} style={{ fontVariant: ["tabular-nums"] }}>
                      {el.phone || "Chưa có SĐT"}
                    </AppText>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                      <Watch size={12} color={colors.accentInk} />
                      <AppText variant="caption" color={colors.textSecondary}>
                        {band ? `${wearModeLabelVi(band.wear_mode)}${band.battery_pct !== null ? ` · ${band.battery_pct}%` : ""}` : "Chưa gán"}
                      </AppText>
                    </View>
                    {el.birth_date ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                        <Cake size={12} color={colors.warmInk} />
                        <AppText variant="caption" color={colors.textSecondary} style={{ fontVariant: ["tabular-nums"] }}>
                          {`Sinh nhật ${formatBirthDateVi(el.birth_date)}`}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                </View>

                {el.phone ? (
                  <TouchButton
                    size="sm"
                    variant="secondary"
                    icon={<Phone size={14} color={colors.accentInk} />}
                    onPress={() => void dialPhoneSafe(el.phone).catch(() => {})}
                  >
                    Gọi
                  </TouchButton>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </SurfaceCard>
  );
}
