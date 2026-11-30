import React, { useState } from "react";
import { Platform, View } from "react-native";
import { BellRing } from "lucide-react-native";
import { LUMO_COLORS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { triggerCriticalLocalTestAlert } from "@/lib/push-notifications";
import { LUMO_CRITICAL_CHANNEL_ID } from "@/lib/push-payload";
import { useMobileSessionStore } from "@/store/mobile-session-store";

export function MobilePushCard() {
  const pushStatus = useMobileSessionStore((s) => s.pushStatus);
  const pushMessage = useMobileSessionStore((s) => s.pushMessage);
  const refreshPushRegistration = useMobileSessionStore((s) => s.refreshPushRegistration);

  const [testNotice, setTestNotice] = useState<string | null>(null);

  const handleTestLocal = async () => {
    setTestNotice(null);
    try {
      await triggerCriticalLocalTestAlert();
      setTestNotice("Đã gửi thông báo thử mức ưu tiên cao lên điện thoại này.");
    } catch {
      setTestNotice("Chưa kích hoạt được thông báo thử trên thiết bị này.");
    }
  };

  const badgeTone =
    pushStatus === "registered"
      ? "safe"
      : pushStatus === "denied" || pushStatus === "error"
        ? "warn"
        : "offline";

  const badgeLabel =
    pushStatus === "registered"
      ? "Push đã bật"
      : pushStatus === "simulator"
        ? "Máy ảo"
        : pushStatus === "denied"
          ? "Chưa cấp quyền"
          : "Chờ đăng ký";

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
          <BellRing size={18} color={LUMO_COLORS.accent} />
          <AppText variant="h2">Cảnh báo trên điện thoại</AppText>
        </View>
        <StatusBadge tone={badgeTone} label={badgeLabel} />
      </View>

      <AppText variant="secondary">
        {pushMessage ??
          (Platform.OS === "android"
            ? `Dùng kênh ${LUMO_CRITICAL_CHANNEL_ID} (âm cao, rung liên tục) cho SOS và té ngã.`
            : "Dùng Time-Sensitive Notifications để ưu tiên nhận báo động khẩn cấp.")}
      </AppText>

      <View style={{ flexDirection: "row", gap: 8 }}>
        <TouchButton
          variant="secondary"
          style={{ flex: 1 }}
          onPress={() => void refreshPushRegistration()}
        >
          Đăng ký lại Push
        </TouchButton>
        <TouchButton variant="secondary" style={{ flex: 1 }} onPress={() => void handleTestLocal()}>
          Thử chuông báo
        </TouchButton>
      </View>

      {testNotice ? (
        <AppText variant="caption" color={LUMO_COLORS.safe}>
          {testNotice}
        </AppText>
      ) : null}
    </SurfaceCard>
  );
}
