import { useNowTick } from "@/lib/use-now-tick";
import React, { useState } from "react";
import { View } from "react-native";
import { BatteryCharging, BatteryWarning, MicOff } from "lucide-react-native";
import { isHubHeartbeatStale, LUMO_RADIUS, type OverviewResponse } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { type BadgeTone, StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { type DialTone, TelemetryDial } from "@/features/binh-an/TelemetryDial";
import { WeekCheckinStrip } from "@/features/binh-an/WeekCheckinStrip";
import { formatTimeHHMM } from "@/lib/format";

interface HeroStatusCardProps {
  overview: OverviewResponse;
  onOpenHubSheet?: () => void;
  onOpenBandSheet?: () => void;
}

const BAND_DAILY_STEP_GOAL = 3000;

export function HeroStatusCard({
  overview,
  onOpenHubSheet,
  onOpenBandSheet,
}: HeroStatusCardProps) {
  const { colors } = useLumoTheme();
  const nowMs = useNowTick();
  const [showWeekModal, setShowWeekModal] = useState(false);


  const tz = overview.household.timezone;
  const hub = overview.hub;
  const checkin = overview.today_checkin;
  const hubOnline = Boolean(hub && hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs));
  const hubStale = Boolean(hub && !hubOnline);

  let tone: BadgeTone = "offline";
  let badgeLabel = "Chưa ghép Hub";
  let headline = "Chưa ghép LUMO Hub";
  let subline = "Quét mã QR dưới đáy Hub để bắt đầu.";

  if (overview.active_incident) {
    tone = overview.active_incident.status === "checking" ? "warn" : "danger";
    badgeLabel = overview.active_incident.status === "checking" ? "Đang kiểm tra" : "Cần kiểm tra";
    headline = "Cảnh báo an toàn";
    subline = `Lúc ${formatTimeHHMM(overview.active_incident.occurred_at, tz)}`;
  } else if (!hub) {
    tone = "offline";
  } else if (hubStale) {
    tone = "offline";
    badgeLabel = "Hub ngoại tuyến";
    headline = hub.last_heartbeat_at
      ? `Hub ngoại tuyến · ${formatTimeHHMM(hub.last_heartbeat_at, tz)}`
      : "Hub chưa kết nối";
    subline = "Kiểm tra điện hoặc Wi-Fi tại nhà.";
  } else if (checkin) {
    tone = "safe";
    badgeLabel = "Bình an";
    headline = `Đã điểm danh · ${formatTimeHHMM(checkin.first_checkin_at, tz)}`;
    subline = checkin.source === "hub_button" ? "Nút trên LUMO Hub" : "Giọng nói LUMO";
  } else {
    tone = "warn";
    badgeLabel = "Chờ điểm danh";
    headline = "Chưa điểm danh hôm nay";
    subline = hub.last_heartbeat_at
      ? `Hub trực tuyến · ${formatTimeHHMM(hub.last_heartbeat_at, tz)}`
      : "Hub trực tuyến";
  }

  const weekDots = checkin?.week_dots ?? [];
  const checkedDays = weekDots.filter((d) => d.checked_in).length;
  const checkinDialTone: DialTone =
    weekDots.length === 0 || checkedDays === 0 ? "offline" : checkedDays >= 5 ? "safe" : "warn";

  const bands = overview.bands;
  const totalSteps = bands.reduce((acc, b) => acc + (b.steps_today || 0), 0);
  const totalActiveMin = bands.reduce((acc, b) => acc + (b.activity_minutes_today || 0), 0);
  const movementDialPct = bands.length > 0 ? Math.min(100, (totalSteps / (BAND_DAILY_STEP_GOAL * bands.length)) * 100) : null;
  const movementDialTone: DialTone =
    bands.length === 0 || totalSteps === 0 ? "offline" : "accent";

  const minBandBatt = bands
    .map((b) => b.battery_pct)
    .filter((v): v is number => typeof v === "number")
    .sort((a, b) => a - b)[0];
  const powerPct = hub?.battery_pct ?? minBandBatt ?? null;
  const powerTone: DialTone =
    !hub || powerPct === null || !hubOnline
      ? "offline"
      : powerPct < 20
        ? "danger"
        : !hub.is_charging_ac
          ? "warn"
          : "power";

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
