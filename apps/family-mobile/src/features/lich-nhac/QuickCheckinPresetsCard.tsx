import React from "react";
import { Pressable, View } from "react-native";
import { Sparkles } from "lucide-react-native";
import { LUMO_RADIUS, type ScheduleRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";

export const QUICK_CHECKIN_PRESETS = [
  { hhmm: "08:00", label: "Chào sáng", title: "Nhắc điểm danh buổi sáng" },
  { hhmm: "12:00", label: "Nghỉ trưa", title: "Nhắc điểm danh buổi trưa" },
  { hhmm: "20:00", label: "Buổi tối", title: "Nhắc điểm danh buổi tối" },
] as const;

interface QuickCheckinPresetsCardProps {
  schedules: ScheduleRead[];
  busy: boolean;
  onSelectPreset: (preset: (typeof QUICK_CHECKIN_PRESETS)[number]) => void;
}

export function QuickCheckinPresetsCard({
  schedules,
  busy,
  onSelectPreset,
}: QuickCheckinPresetsCardProps) {
  const { colors } = useLumoTheme();

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Sparkles size={16} color={colors.accentInk} />
        <AppText variant="h3" style={{ flexShrink: 1 }}>
          Nhắc điểm danh 1 chạm
        </AppText>
      </View>
      <AppText variant="caption" color={colors.textSecondary}>
        Chọn nhanh khung giờ quen thuộc để LUMO Hub nhắc ba mẹ bấm nút điểm danh trong ngày.
      </AppText>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {QUICK_CHECKIN_PRESETS.map((preset) => {
          const active = schedules.some(
            (s) => s.schedule_type === "checkin_prompt" && s.time_of_day === preset.hhmm && s.is_enabled
          );
          return (
            <Pressable
              key={preset.hhmm}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`Bật hoặc tắt ${preset.label} lúc ${preset.hhmm}`}
              onPress={() => onSelectPreset(preset)}
              style={{
                flex: 1,
                minHeight: 50,
                borderRadius: LUMO_RADIUS.subcard,
                backgroundColor: active ? colors.accentSoft : colors.bgMuted,
                opacity: busy ? 0.6 : 1,
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: 6,
                paddingHorizontal: 4,
              }}
            >
              <AppText
                variant="caption"
                numberOfLines={1}
                color={active ? colors.accentInk : colors.text}
                style={{ fontFamily: "BeVietnamPro_700Bold" }}
              >
                {preset.label}
              </AppText>
              <AppText variant="num" color={active ? colors.accentInk : colors.textSecondary} style={{ fontSize: 12 }}>
                {preset.hhmm}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </SurfaceCard>
  );
}