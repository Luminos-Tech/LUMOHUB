import React from "react";
import { Pressable, View } from "react-native";
import { CalendarDays, Check } from "lucide-react-native";
import { LUMO_RADIUS, type WeekDot } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatShortDate, getShortWeekdayVi } from "@/lib/format";

interface WeekCheckinStripProps {
  weekDots: WeekDot[];
  checkedDays: number;
  timezone: string;
  onDark?: boolean;
  showModal: boolean;
  setShowModal: (open: boolean) => void;
}

export function WeekCheckinStrip({
  weekDots,
  checkedDays,
  timezone,
  onDark = false,
  showModal,
  setShowModal,
}: WeekCheckinStripProps) {
  const { colors } = useLumoTheme();

  if (weekDots.length === 0) return null;

  return (
    <>
      <View style={{ borderTopWidth: 1, borderTopColor: onDark ? colors.heroTrack : colors.border, paddingTop: 12, gap: 10 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
            <AppText variant="label" color={onDark ? colors.heroTextSecondary : colors.textSecondary} style={{ fontSize: 13 }}>
              Nhịp điểm danh 7 ngày
            </AppText>
            <View style={{ borderRadius: LUMO_RADIUS.pill, backgroundColor: onDark ? colors.heroTray : colors.safeSoft, paddingHorizontal: 8, paddingVertical: 2 }}>
              <AppText variant="caption" color={onDark ? colors.heroSafe : colors.safeInk} style={{ fontFamily: "Manrope_700Bold" }}>
                {checkedDays}/{weekDots.length} ngày
              </AppText>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            hitSlop={6}
            onPress={() => setShowModal(true)}
            style={{ minHeight: 36, paddingHorizontal: 8, borderRadius: LUMO_RADIUS.button, flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 0 }}
          >
            <CalendarDays size={14} color={onDark ? colors.heroAccent : colors.accentInk} />
            <AppText variant="label" color={onDark ? colors.heroAccent : colors.accentInk} style={{ fontSize: 13 }}>
              Chi tiết
            </AppText>
          </Pressable>
        </View>

        <View style={{ flexDirection: "row", gap: 6 }}>
          {weekDots.map((dot, idx) => {
            const isToday = idx === weekDots.length - 1;
            return (
              <Pressable
                key={dot.date}
                onPress={() => setShowModal(true)}
                accessibilityRole="button"
                accessibilityLabel={`${getShortWeekdayVi(dot.date)} ngày ${formatShortDate(dot.date, timezone)}: ${dot.checked_in ? "Đã điểm danh" : "Chưa ghi nhận"}`}
                style={{
                  flex: 1,
                  minHeight: 54,
                  borderRadius: LUMO_RADIUS.subcard,
                  backgroundColor: isToday ? (onDark ? colors.heroTray : colors.accentSoft) : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  paddingVertical: 6,
                }}
              >
                <AppText
                  variant="caption"
                  color={isToday ? (onDark ? colors.heroText : colors.accentInk) : onDark ? colors.heroTextSecondary : colors.textMuted}
                  style={isToday ? { fontFamily: "BeVietnamPro_700Bold" } : undefined}
                >
                  {getShortWeekdayVi(dot.date)}
                </AppText>
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: LUMO_RADIUS.pill,
                    backgroundColor: dot.checked_in
                      ? onDark
                        ? colors.heroSafe
                        : colors.safe
                      : onDark
                        ? colors.heroTrack
                        : colors.bgMuted,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {dot.checked_in ? (
                    <Check size={13} color={onDark ? colors.warmPopInk : colors.onAccent} strokeWidth={3} />
                  ) : (
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: onDark ? colors.heroTextSecondary : colors.textMuted, opacity: onDark ? 0.55 : 1 }} />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      <SettingsSheetModal visible={showModal} title="Chi tiết điểm danh 7 ngày" onClose={() => setShowModal(false)}>
        <SurfaceCard style={{ gap: 2 }}>
          {weekDots.map((dot, idx) => (
            <View
              key={dot.date}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                paddingVertical: 10,
                borderBottomWidth: idx < weekDots.length - 1 ? 1 : 0,
                borderBottomColor: colors.border,
              }}
            >
              <AppText variant="num" style={{ flexShrink: 1 }}>
                {getShortWeekdayVi(dot.date)} · {formatShortDate(dot.date, timezone)}
              </AppText>
              <StatusBadge tone={dot.checked_in ? "safe" : "offline"} label={dot.checked_in ? "Đã điểm danh" : "Chưa có dữ liệu"} />
            </View>
          ))}
        </SurfaceCard>
      </SettingsSheetModal>
    </>
  );
}