import React, { useState } from "react";
import { View } from "react-native";
import { Trash2 } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

interface ScheduleDeleteSectionProps {
  disabled: boolean;
  onConfirmDelete: () => Promise<void>;
}

export function ScheduleDeleteSection({ disabled, onConfirmDelete }: ScheduleDeleteSectionProps) {
  const { colors } = useLumoTheme();
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <TouchButton variant="ghost" disabled={disabled} icon={<Trash2 size={16} color={colors.dangerInk} />} onPress={() => setConfirming(true)}>
        <AppText variant="label" color={colors.dangerInk}>Xóa lịch nhắc này</AppText>
      </TouchButton>
    );
  }

  return (
    <View style={{ borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.dangerSoft, padding: 12, gap: 10 }}>
      <AppText variant="label" color={colors.dangerInk}>Chắc chắn xóa lịch nhắc này?</AppText>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TouchButton variant="secondary" style={{ flex: 1 }} disabled={disabled} onPress={() => setConfirming(false)}>Hủy</TouchButton>
        <TouchButton variant="danger" style={{ flex: 1 }} loading={disabled} onPress={async () => { await onConfirmDelete(); setConfirming(false); }}>Xóa ngay</TouchButton>
      </View>
    </View>
  );
}
