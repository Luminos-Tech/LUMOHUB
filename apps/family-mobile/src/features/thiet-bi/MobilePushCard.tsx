import React, { useState } from "react";
import { Platform, View } from "react-native";
import { BellRing } from "lucide-react-native";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { triggerCriticalLocalTestAlert } from "@/lib/push-notifications";
import { useMobileSessionStore } from "@/store/mobile-session-store";

export function MobilePushCard() {
  const { colors } = useLumoTheme();
  const pushStatus = useMobileSessionStore((s) => s.pushStatus);
  const pushMessage = useMobileSessionStore((s) => s.pushMessage);
  const refreshPushRegistration = useMobileSessionStore((s) => s.refreshPushRegistration);

  const [testNotice, setTestNotice] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const handleTestLocal = async () => {
    setTestNotice(null);
    try {
      await triggerCriticalLocalTestAlert();
      setTestNotice({ type: "ok", msg: "Đã gửi thông báo thử mức ưu tiên cao lên điện thoại này." });
    } catch {
      setTestNotice({ type: "err", msg: "Chưa kích hoạt được thông báo thử trên thiết bị này." });
    }
  };

  const statusHint =
    pushMessage ??
    (pushStatus === "denied"
      ? "Chưa cấp quyền thông báo trong Cài đặt thiết bị."
      : pushStatus === "simulator"
        ? "Máy ảo không nhận thông báo đẩy, hãy kiểm tra trên máy thật."
        : Platform.OS === "android"
          ? "Ưu tiên âm báo lớn và rung liên tục khi có tín hiệu khẩn cấp."
          : "Bật Thông báo ưu tiên để nhận cảnh báo khi ở chế độ Tập trung.");

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <BellRing size={18} color={colors.accentInk} style={{ flexShrink: 0 }} />
        <AppText variant="h2" style={{ flex: 1 }}>
          Cảnh báo trên điện thoại
        </AppText>
      </View>

      <AppText variant="secondary">{statusHint}</AppText>

      <View style={{ flexDirection: "row", gap: 8 }}>
        <TouchButton variant="secondary" style={{ flex: 1 }} onPress={() => void refreshPushRegistration()}>
          Kiểm tra
        </TouchButton>
        <TouchButton variant="secondary" style={{ flex: 1 }} onPress={() => void handleTestLocal()}>
          Thử chuông báo
        </TouchButton>
      </View>

      {testNotice ? (
        <AppText variant="caption" color={testNotice.type === "ok" ? colors.safeInk : colors.dangerInk}>
          {testNotice.msg}
        </AppText>
      ) : null}
    </SurfaceCard>
  );
}