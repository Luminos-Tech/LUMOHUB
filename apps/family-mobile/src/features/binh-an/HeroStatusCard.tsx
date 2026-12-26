import { useNowTick } from "@/hooks/useNowTick";
import React, { useState } from "react";
import { View } from "react-native";
import { BatteryCharging, BatteryWarning, MicOff } from "lucide-react-native";
import { buildHeroStatusViewModel, LUMO_RADIUS, type OverviewResponse } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { TelemetryDial } from "@/features/binh-an/TelemetryDial";
import { WeekCheckinStrip } from "@/features/binh-an/WeekCheckinStrip";

interface HeroStatusCardProps {
  overview: OverviewResponse;
  onOpenHubSheet?: () => void;
  onOpenBandSheet?: () => void;
}

export function HeroStatusCard({
  overview,
  onOpenHubSheet,
  onOpenBandSheet,
}: HeroStatusCardProps) {
  const { colors } = useLumoTheme();
  const nowMs = useNowTick();
  const [showWeekModal, setShowWeekModal] = useState(false);

  const {
    tz,
    hub,
    hubOnline,
    tone,
    badgeLabel,
    headline,
    subline,
    weekDots,
    checkedDays,
    checkinDialTone,
    bands,
    totalSteps,
    totalActiveMin,
    movementDialPct,
    movementDialTone,
    powerPct,
    powerTone,
  } = buildHeroStatusViewModel(overview, nowMs);

  const heroAmbientTone =
    tone === "safe"
      ? "safe"
      : tone === "warn"
        ? "warn"
        : tone === "danger"
          ? "danger"
          : "offline";

  const statusDotColor =
    tone === "safe"
      ? colors.heroSafe
      : tone === "warn"
        ? colors.heroWarn
        : tone === "danger"
          ? colors.heroDanger
          : colors.heroTextSecondary;

  const householdPillBg = tone === "offline" ? colors.offlineBadgeBg : colors.heroTray;

  return (
    <>
      <SurfaceCard heroDark ambientTone={heroAmbientTone} style={{ padding: 14 }}>
        <HeroWaveBg />
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            {overview.active_incident ? (
              <>
                <StatusBadge tone={tone} label={badgeLabel} pulse={tone === "danger"} />
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    borderRadius: LUMO_RADIUS.pill,
                    backgroundColor: householdPillBg,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: statusDotColor }} />
                  <AppText variant="caption" color={colors.heroText} numberOfLines={1} style={{ fontFamily: "BeVietnamPro_600SemiBold", flexShrink: 1 }}>
                    {overview.household.name}
                  </AppText>
                </View>
              </>
            ) : (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  borderRadius: LUMO_RADIUS.pill,
                  backgroundColor: householdPillBg,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}
              >
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: statusDotColor }} />
                <AppText variant="caption" color={colors.heroText} numberOfLines={1} style={{ fontFamily: "BeVietnamPro_600SemiBold", flexShrink: 1 }}>
                  {overview.household.name}
                </AppText>
              </View>
            )}
          </View>

          <View style={{ gap: 2 }}>
            <AppText variant="h1" color={colors.heroText}>{headline}</AppText>
            <AppText variant="caption" color={colors.heroTextSecondary}>{subline}</AppText>
          </View>

          <View style={{ height: 1, backgroundColor: colors.heroText, opacity: 0.16 }} />

          <View style={{ flexDirection: "row", gap: 4 }}>
            <TelemetryDial
              onDark
              neutralTrack={tone === "offline"}
              title="Bình An"
              valueText={weekDots.length > 0 ? `${checkedDays}/${weekDots.length}` : "--"}
              subtitle={weekDots.length > 0 ? (checkedDays >= 5 ? "Đều · 7 ngày" : "7 ngày qua") : "Chưa có"}
              progressPct={weekDots.length > 0 ? (checkedDays / weekDots.length) * 100 : null}
              tone={checkinDialTone}
              ariaLabel={`Nhịp điểm danh 7 ngày: ${checkedDays} ngày`}
              onPress={weekDots.length > 0 ? () => setShowWeekModal(true) : undefined}
            />
            <TelemetryDial
              onDark
              neutralTrack={tone === "offline"}
              title="Vận Động"
              valueText={bands.length > 0 ? totalSteps.toLocaleString("vi-VN") : "--"}
              unit={bands.length > 0 ? "bước" : undefined}
              subtitle={bands.length > 0 ? `${totalActiveMin}p · ${Math.round(movementDialPct ?? 0)}%` : "Chưa ghép"}
              progressPct={movementDialPct}
              tone={movementDialTone}
              ariaLabel={bands.length > 0 ? `Vận động ${totalSteps} bước` : "Chưa ghép Band"}
              onPress={hub ? onOpenBandSheet : undefined}
            />
            <TelemetryDial
              onDark
              neutralTrack={tone === "offline"}
              title="Nguồn Hub"
              valueText={powerPct !== null ? `${powerPct}%` : "--"}
              subtitle={!hub ? "Chưa ghép" : !hubOnline ? "Chưa kết nối" : hub.is_charging_ac ? "Cắm điện" : "Pin dự phòng"}
              progressPct={powerPct}
              tone={powerTone}
              ariaLabel={powerPct !== null ? `Pin LUMO Hub ${powerPct}%` : "Chưa có dữ liệu pin Hub"}
              onPress={onOpenHubSheet}
            />
          </View>

          {hub && (!hub.is_charging_ac || hub.mic_muted_hw) ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {!hub.is_charging_ac ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.heroTray, paddingHorizontal: 10, paddingVertical: 5 }}>
                  {hub.battery_pct !== null && hub.battery_pct < 25 ? (
                    <BatteryWarning size={14} color={colors.heroWarn} />
                  ) : (
                    <BatteryCharging size={14} color={colors.heroWarn} />
                  )}
                  <AppText variant="caption" color={colors.heroWarn} style={{ fontFamily: "BeVietnamPro_600SemiBold", flexShrink: 1 }}>
                    Mất điện AC{hub.battery_pct !== null ? ` · Pin ${hub.battery_pct}%` : ""}
                  </AppText>
                </View>
              ) : null}
              {hub.mic_muted_hw ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.heroTray, paddingHorizontal: 10, paddingVertical: 5 }}>
                  <MicOff size={14} color={colors.heroTextSecondary} />
                  <AppText variant="caption" color={colors.heroText} style={{ fontFamily: "BeVietnamPro_600SemiBold", flexShrink: 1 }}>
                    Mic Hub đang tắt
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </SurfaceCard>

      <WeekCheckinStrip
        weekDots={weekDots}
        checkedDays={checkedDays}
        timezone={tz}
        showModal={showWeekModal}
        setShowModal={setShowWeekModal}
      />
    </>
  );
}
