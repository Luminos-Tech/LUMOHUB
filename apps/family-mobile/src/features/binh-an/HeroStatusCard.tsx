import React, { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BatteryCharging, BatteryWarning, CalendarDays, Check, MicOff, X } from "lucide-react-native";
import { isHubHeartbeatStale, LUMO_RADIUS, type OverviewResponse } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { type BadgeTone, StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { type DialTone, TelemetryDial } from "@/features/binh-an/TelemetryDial";
import { formatShortDate, formatTimeHHMM, getShortWeekdayVi } from "@/lib/format";

interface HeroStatusCardProps {
  overview: OverviewResponse;
  onOpenHubSheet?: () => void;
  onOpenBandSheet?: () => void;
}

const BAND_DAILY_STEP_GOAL = 3000;

export function HeroStatusCard({ overview, onOpenHubSheet, onOpenBandSheet }: HeroStatusCardProps) {
  const { colors } = useLumoTheme();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showWeekModal, setShowWeekModal] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const tz = overview.household.timezone;
  const hub = overview.hub;
  const checkin = overview.today_checkin;
  const hubOnline = Boolean(hub && hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs));
  const hubStale = Boolean(hub && !hubOnline);

  let tone: BadgeTone = "offline";
  let badgeLabel = "Chưa kết nối Hub";
  let headline = "Kết nối LUMO Hub để theo dõi bình an cùng ba mẹ";
  let subline = "Chạm Ghép nối LUMO Hub để quét tem QR dưới đáy thiết bị.";

  if (overview.active_incident) {
    tone = overview.active_incident.status === "checking" ? "warn" : "danger";
    badgeLabel = overview.active_incident.status === "checking" ? "Đang gọi kiểm tra" : "Cần kiểm tra ngay";
    headline = "Gia đình đang xử lý một cảnh báo an toàn";
    subline = `Ghi nhận lúc ${formatTimeHHMM(overview.active_incident.occurred_at, tz)}.`;
  } else if (!hub) {
    tone = "offline";
  } else if (hubStale) {
    tone = "offline";
    badgeLabel = "Hub ngoại tuyến";
    headline = hub.last_heartbeat_at
      ? `Mất kết nối từ ${formatTimeHHMM(hub.last_heartbeat_at, tz)}`
      : "LUMO Hub chưa gửi tín hiệu kết nối";
    subline = "Không hiển thị trạng thái bình an khi Hub mất liên lạc quá 5 phút.";
  } else if (checkin) {
    tone = "safe";
    badgeLabel = "Hôm nay bình an";
    headline = `Nhà ba mẹ vừa điểm danh lúc ${formatTimeHHMM(checkin.first_checkin_at, tz)}`;
    subline =
      checkin.source === "hub_button"
        ? "Ba mẹ đã bấm nút trung tâm trên LUMO Hub."
        : "Ba mẹ vừa trò chuyện bằng giọng nói với LUMO.";
  } else {
    tone = "warn";
    badgeLabel = "Chờ điểm danh hôm nay";
    headline = "Chưa thấy ba mẹ điểm danh trong ngày hôm nay";
    subline = hub.last_heartbeat_at
      ? `Hub đang trực tuyến · Cập nhật lúc ${formatTimeHHMM(hub.last_heartbeat_at, tz)}.`
      : "Hub đang trực tuyến.";
  }

  const weekDots = checkin?.week_dots ?? [];
  const checkedDays = weekDots.filter((d) => d.checked_in).length;
  const checkinDialTone: DialTone =
    weekDots.length === 0 ? "offline" : checkedDays >= 5 ? "safe" : checkedDays >= 2 ? "accent" : "warn";

  const bands = overview.bands;
  const totalSteps = bands.reduce((acc, b) => acc + (b.steps_today || 0), 0);
  const totalActiveMin = bands.reduce((acc, b) => acc + (b.activity_minutes_today || 0), 0);
  const movementDialPct = bands.length > 0 ? Math.min(100, (totalSteps / (BAND_DAILY_STEP_GOAL * bands.length)) * 100) : null;
  const movementDialTone: DialTone =
    bands.length === 0 ? "offline" : totalSteps >= 2000 ? "safe" : totalSteps > 0 ? "accent" : "offline";

  const minBandBatt = bands
    .map((b) => b.battery_pct)
    .filter((v): v is number => typeof v === "number")
    .sort((a, b) => a - b)[0];
  const powerPct = hub?.battery_pct ?? minBandBatt ?? null;
  const powerTone: DialTone =
    !hub || powerPct === null
      ? "offline"
      : !hubOnline
        ? "offline"
        : powerPct < 20
          ? "danger"
          : !hub.is_charging_ac
            ? "warn"
            : "safe";

  return (
    <>
      <SurfaceCard style={{ gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <StatusBadge tone={tone} label={badgeLabel} pulse={tone === "danger"} />
          <AppText variant="caption">{overview.household.name}</AppText>
        </View>

        <View style={{ gap: 5 }}>
          <AppText variant="hero">{headline}</AppText>
          <AppText variant="secondary">{subline}</AppText>
        </View>

        <View style={{ flexDirection: "row", gap: 8 }}>
          <TelemetryDial
            title="Bình An"
            valueText={weekDots.length > 0 ? `${checkedDays}/${weekDots.length}` : "--"}
            subtitle={weekDots.length > 0 ? "7 ngày qua" : "Chưa có"}
            progressPct={weekDots.length > 0 ? (checkedDays / weekDots.length) * 100 : null}
            tone={checkinDialTone}
            ariaLabel={`Nhịp điểm danh 7 ngày: ${checkedDays} ngày`}
            onPress={weekDots.length > 0 ? () => setShowWeekModal(true) : undefined}
          />
          <TelemetryDial
            title="Vận Động"
            valueText={bands.length > 0 ? totalSteps.toLocaleString("vi-VN") : "--"}
            unit={bands.length > 0 ? "bước" : undefined}
            subtitle={bands.length > 0 ? `${totalActiveMin} phút` : "Chưa ghép"}
            progressPct={movementDialPct}
            tone={movementDialTone}
            ariaLabel={bands.length > 0 ? `Vận động ${totalSteps} bước` : "Chưa ghép Band"}
            onPress={hub ? onOpenBandSheet : undefined}
          />
        <TelemetryDial
          title="Pin & Hub"
          valueText={powerPct !== null ? `${powerPct}%` : "--"}
          subtitle={
            !hub ? "Chưa ghép" : !hubOnline ? "Ngoại tuyến" : hub.is_charging_ac ? "Cắm điện" : "Pin dự phòng"
          }
          progressPct={powerPct}
          tone={powerTone}
          ariaLabel={powerPct !== null ? `Pin thiết bị ${powerPct}%` : "Chưa có dữ liệu pin"}
          onPress={onOpenHubSheet}
        />
      </View>

      {hub && (!hub.is_charging_ac || hub.mic_muted_hw) ? (
        <View style={{ gap: 8 }}>
          {!hub.is_charging_ac ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                borderRadius: LUMO_RADIUS.subcard,
                backgroundColor: colors.warnSoft,
                paddingHorizontal: 12,
                paddingVertical: 10,
              }}
            >
              {hub.battery_pct !== null && hub.battery_pct < 25 ? (
                <BatteryWarning size={18} color={colors.warnInk} />
              ) : (
                <BatteryCharging size={18} color={colors.warnInk} />
              )}
              <AppText variant="label" color={colors.warnInk} style={{ flex: 1 }}>
                Nhà đang mất điện · Dùng pin dự phòng
                {hub.battery_pct !== null ? ` (${hub.battery_pct}%)` : ""}
              </AppText>
            </View>
          ) : null}

          {hub.mic_muted_hw ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                borderRadius: LUMO_RADIUS.subcard,
                backgroundColor: colors.offlineSoft,
                paddingHorizontal: 12,
                paddingVertical: 10,
              }}
            >
              <MicOff size={18} color={colors.textSecondary} />
              <AppText variant="label" color={colors.text} style={{ flex: 1 }}>
                Mic trên Hub đang tắt bằng nút gạt
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}

      {!hub ? (
        <TouchButton fullWidth onPress={() => onOpenHubSheet?.()}>
          Ghép nối LUMO Hub ngay
        </TouchButton>
      ) : null}

      {weekDots.length > 0 ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <AppText variant="label" color={colors.textSecondary} style={{ fontSize: 13 }}>
              Nhịp điểm danh 7 ngày · {checkedDays}/{weekDots.length} ngày
            </AppText>
            <Pressable
              accessibilityRole="button"
              hitSlop={6}
              onPress={() => setShowWeekModal(true)}
              style={{ minHeight: 36, paddingHorizontal: 8, borderRadius: LUMO_RADIUS.button, flexDirection: "row", alignItems: "center", gap: 5 }}
            >
              <CalendarDays size={14} color={colors.accentInk} />
              <AppText variant="label" color={colors.accentInk} style={{ fontSize: 13 }}>Chi tiết</AppText>
            </Pressable>
          </View>

          <View style={{ flexDirection: "row", gap: 6 }}>
            {weekDots.map((dot, idx) => {
              const isToday = idx === weekDots.length - 1;
              return (
                <Pressable
                  key={dot.date}
                  onPress={() => setShowWeekModal(true)}
                  accessibilityRole="button"
                  accessibilityLabel={`${getShortWeekdayVi(dot.date)} ngày ${formatShortDate(dot.date, tz)}: ${
                    dot.checked_in ? "Đã điểm danh" : "Chưa ghi nhận"
                  }`}
                  style={{
                    flex: 1,
                    minHeight: 54,
                    borderRadius: LUMO_RADIUS.subcard,
                    backgroundColor: isToday ? colors.accentSoft : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    paddingVertical: 6,
                  }}
                >
                  <AppText variant="caption" color={isToday ? colors.accentInk : colors.textMuted} style={isToday ? { fontFamily: "BeVietnamPro_700Bold" } : undefined}>
                    {getShortWeekdayVi(dot.date)}
                  </AppText>
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: LUMO_RADIUS.pill,
                      backgroundColor: dot.checked_in ? colors.safe : colors.bgMuted,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {dot.checked_in ? (
                      <Check size={13} color={colors.onAccent} strokeWidth={3} />
                    ) : (
                      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.textMuted }} />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      </SurfaceCard>

      <Modal visible={showWeekModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowWeekModal(false)}>
        <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface }}>
            <AppText variant="h2" style={{ flex: 1 }} numberOfLines={1}>Chi tiết điểm danh 7 ngày</AppText>
            <TouchButton variant="ghost" accessibilityLabel="Đóng chi tiết 7 ngày" icon={<X size={20} color={colors.text} />} onPress={() => setShowWeekModal(false)}>
              Đóng
            </TouchButton>
          </View>
          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 14 }}>
            <SurfaceCard style={{ gap: 12 }}>
              {weekDots.map((dot) => (
                <View key={dot.date} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                  <AppText variant="num">{getShortWeekdayVi(dot.date)} · {formatShortDate(dot.date, tz)}</AppText>
                  <StatusBadge tone={dot.checked_in ? "safe" : "offline"} label={dot.checked_in ? "Đã điểm danh" : "Chưa có dữ liệu"} />
                </View>
              ))}
            </SurfaceCard>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
