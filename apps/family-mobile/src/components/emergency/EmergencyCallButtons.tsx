import { dialPhoneSafe } from "@/lib/dial-phone";
import React from "react";
import { View } from "react-native";
import { PhoneCall } from "lucide-react-native";
import { type BandOverview, type ElderRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

interface EmergencyCallButtonsProps {
  elders: ElderRead[];
  bands: BandOverview[];
  neighborName: string;
  neighborPhone: string;
  onDialError: (msg: string) => void;
}

export function EmergencyCallButtons({
  elders,
  bands,
  neighborName,
  neighborPhone,
  onDialError,
}: EmergencyCallButtonsProps) {
  const { colors } = useLumoTheme();
  const elderPhones = elders.filter((e) => Boolean(e.phone?.trim()));
  const bandPhones = bands.filter((b) => Boolean(b.elder_phone?.trim()));

  const dialPhone = (phone: string) => {
    const clean = phone.replace(/\s+/g, "");
    void dialPhoneSafe(clean).catch(() => {
      onDialError("Thiết bị này không mở được ứng dụng gọi điện.");
    });
  };

  if (elderPhones.length === 0 && bandPhones.length === 0 && !neighborPhone) {
    return (
      <AppText variant="caption">
        Mẹo: thêm SĐT ba mẹ và hàng xóm trong mục Gia đình để hiện nút gọi nhanh một chạm tại đây.
      </AppText>
    );
  }

  return (
    <View style={{ gap: 8 }}>
      <AppText variant="label" color={colors.textSecondary}>
        Gọi nhanh kiểm tra tình hình:
      </AppText>
      {elderPhones.map((el) => (
        <TouchButton
          key={`elder-${el.id}`}
          variant="secondary"
          size="lg"
          fullWidth
          icon={<PhoneCall size={20} color={colors.accentInk} />}
          style={{ minHeight: 54, backgroundColor: colors.accentSoft, borderColor: colors.accent }}
          onPress={() => el.phone && dialPhone(el.phone)}
        >
          {`Gọi ${el.display_name} (${el.phone})`}
        </TouchButton>
      ))}
      {elderPhones.length === 0 &&
        bandPhones.map((b) => (
          <TouchButton
            key={`band-${b.id}`}
            variant="secondary"
            size="lg"
            fullWidth
            icon={<PhoneCall size={20} color={colors.accentInk} />}
            style={{ minHeight: 54, backgroundColor: colors.accentSoft, borderColor: colors.accent }}
            onPress={() => b.elder_phone && dialPhone(b.elder_phone)}
          >
            {`Gọi ${b.elder_name} (${b.elder_phone})`}
          </TouchButton>
        ))}
      {neighborPhone ? (
        <TouchButton
          variant="secondary"
          size="lg"
          fullWidth
          icon={<PhoneCall size={20} color={colors.warnInk} />}
          style={{ minHeight: 54, backgroundColor: colors.warnSoft, borderColor: colors.warn }}
          onPress={() => dialPhone(neighborPhone)}
        >
          {`Gọi ${neighborName} (${neighborPhone})`}
        </TouchButton>
      ) : null}
    </View>
  );
}