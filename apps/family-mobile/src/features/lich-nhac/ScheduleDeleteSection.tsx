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
      <TouchButton size="sm" variant="ghost" disabled={disabled} icon={<Trash2 size={16} color={colors.dangerInk} />} onPress={() => setConfirming(true)}>
        <AppText variant="label" color={colors.dangerInk}>Xóa</AppText>
      </TouchButton>
    );
  }

  return (
    <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 10, gap: 8 }}>
      <AppText variant="label" color={colors.dangerInk}>Xóa lịch này?</AppText>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TouchButton size="sm" variant="secondary" style={{ flex: 1 }} disabled={disabled} onPress={() => setConfirming(false)}>Hủy</TouchButton>
        <TouchButton size="sm" variant="danger" style={{ flex: 1 }} loading={disabled} onPress={async () => { await onConfirmDelete(); setConfirming(false); }}>Xóa</TouchButton>
      </View>
    </View>
  );
}
