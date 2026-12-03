import { dialPhoneSafe } from "@/lib/dial-phone";
import React from "react";
import { Share, View } from "react-native";
import { MapPin, Moon, Phone, Share2, ShieldAlert, UserCog } from "lucide-react-native";
import { type HouseholdRead, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

interface EmergencyContactsCardProps {
  household: HouseholdRead | null;
  onEditContacts: () => void;
  onOpenAccount: () => void;
}

export function EmergencyContactsCard({
  household,
  onEditContacts,
  onOpenAccount,
}: EmergencyContactsCardProps) {
  const { colors } = useLumoTheme();
  const addressText = household?.address?.trim() || "";
  const neighborName = household?.neighbor_name?.trim() || "";
  const neighborPhone = household?.neighbor_phone?.trim() || "";
  const quietEnabled = household?.quiet_hours_enabled ?? true;
  const quietStart = household?.quiet_start_time ?? "21:30";
  const quietEnd = household?.quiet_end_time ?? "06:00";
  const silenceHours = household?.silence_threshold_hours ?? 12;

  return (
    <SurfaceCard style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <AppText variant="h2" style={{ flex: 1, minWidth: 0 }}>Liên hệ &amp; Quy tắc nhà</AppText>
        <TouchButton size="sm" variant="secondary" onPress={onEditContacts}>
          Chỉnh sửa
        </TouchButton>
      </View>

      <View
        style={{
          borderRadius: LUMO_RADIUS.subcard,
          backgroundColor: colors.surfaceElevated,
          padding: 12,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
          <View style={{ width: 28, height: 28, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <MapPin size={14} color={colors.accentInk} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <AppText variant="caption" color={colors.textMuted}>Địa chỉ nhà ba mẹ</AppText>
            <AppText variant="label">
              {addressText || "Chưa có địa chỉ"}
            </AppText>
          </View>
          {addressText ? (
            <TouchButton
              pill
              size="sm"
              variant="secondary"
              icon={<Share2 size={14} color={colors.text} />}
              onPress={() => void Share.share({ message: `Địa chỉ nhà ba mẹ: ${addressText}` }).catch(() => {})}
            >
              Chia sẻ
            </TouchButton>
          ) : null}
        </View>

        <View style={{ height: 1, backgroundColor: colors.border }} />

        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 28, height: 28, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.warmSoft, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <ShieldAlert size={14} color={colors.warmInk} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <AppText variant="caption" color={colors.textMuted}>Hàng xóm gần nhà</AppText>
            <AppText variant="label">
              {neighborName || neighborPhone
                ? `${neighborName || "Hàng xóm"} · ${neighborPhone || "Chưa có SĐT"}`
                : "Chưa có liên hệ"}
            </AppText>
          </View>
          {neighborPhone ? (
            <TouchButton
              pill
              size="sm"
              variant="warm"
              icon={<Phone size={14} color={colors.warmPopInk} />}
              onPress={() => void dialPhoneSafe(neighborPhone).catch(() => {})}
            >
              Gọi
            </TouchButton>
          ) : null}
        </View>

        <View style={{ height: 1, backgroundColor: colors.border }} />

        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 28, height: 28, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.plumSoft, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Moon size={14} color={colors.plumInk} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <AppText variant="caption" color={colors.textMuted}>Giờ yên tĩnh</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {quietEnabled
                ? `${quietStart} – ${quietEnd} · Im lặng > ${silenceHours}g`
                : `Đang tắt · Im lặng > ${silenceHours}g`}
            </AppText>
          </View>
        </View>
      </View>

      <TouchButton
        variant="ghost"
        fullWidth
        icon={<UserCog size={16} color={colors.accentInk} />}
        onPress={onOpenAccount}
      >
        Tài khoản &amp; Giao diện
      </TouchButton>
    </SurfaceCard>
  );
}