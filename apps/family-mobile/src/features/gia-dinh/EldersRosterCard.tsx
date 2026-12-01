import { dialPhoneSafe } from "@/lib/dial-phone";
import React from "react";
import { View } from "react-native";
import { Phone, Users } from "lucide-react-native";
import { type BandOverview, type ElderRead, LUMO_RADIUS } from "@lumohub/family-shared";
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
    <SurfaceCard style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText variant="h2">Hồ sơ Ba Mẹ</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            Số điện thoại gọi nhanh và LUMO Band đang đeo
          </AppText>
        </View>
        <TouchButton
          size="sm"
          variant="secondary"
          icon={<Users size={15} color={colors.text} />}
          onPress={onManageElders}
        >
          Quản lý
        </TouchButton>
      </View>

      {elders.length === 0 ? (
        <View
          style={{
            borderRadius: LUMO_RADIUS.subcard,
            borderWidth: 1,
            borderStyle: "dashed",
            borderColor: colors.borderStrong,
            backgroundColor: colors.surfaceElevated,
            padding: 14,
            gap: 4,
          }}
        >
          <AppText variant="label">Chưa có hồ sơ ba mẹ</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            Thêm tên gọi và số điện thoại để gia đình gọi trực tiếp ngay khi cần.
          </AppText>
        </View>
      ) : (
        <View>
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
                    <StatusBadge
                      tone={band ? (band.is_ble_connected ? "safe" : "offline") : "offline"}
                      label={band ? `Band ${band.slot_index} · ${wearModeLabelVi(band.wear_mode)}` : "Chưa gán Band"}
                    />
                  </View>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {el.phone || "Chưa có SĐT"} · {mobilityGroupLabelVi(el.mobility_group ?? "independent")}
                  </AppText>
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