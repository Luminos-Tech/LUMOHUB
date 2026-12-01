import React, { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import {
  BatteryCharging,
  BatteryWarning,
  MessageSquareHeart,
  MicOff,
  Phone,
  ShieldAlert,
} from "lucide-react-native";
import { type ElderRead, isHubHeartbeatStale, LUMO_RADIUS, type OverviewResponse } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { type BadgeTone, StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { type DialTone, TelemetryDial } from "@/features/binh-an/TelemetryDial";
import { WeekCheckinStrip } from "@/features/binh-an/WeekCheckinStrip";
import { formatTimeHHMM } from "@/lib/format";

interface HeroStatusCardProps {
  overview: OverviewResponse;
  elders: ElderRead[];
  neighborName: string;
  neighborPhone?: string;
  onSpeakClick: () => void;
  onOpenHubSheet?: () => void;
  onOpenBandSheet?: () => void;
}

const BAND_DAILY_STEP_GOAL = 3000;

export function HeroStatusCard({
  overview,
  elders,
  neighborName,
  neighborPhone,
  onSpeakClick,
  onOpenHubSheet,
  onOpenBandSheet,
}: HeroStatusCardProps) {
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
  let subline = "Chạm Ghép nối thiết bị để quét tem QR dưới đáy Hub.";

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
      ? `LUMO Hub đang trực tuyến · Cập nhật lúc ${formatTimeHHMM(hub.last_heartbeat_at, tz)}.`
      : "LUMO Hub đang trực tuyến.";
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

  const callableElders = elders.filter((e) => Boolean(e.phone?.trim())).slice(0, 2);

  return (
    <>
      <SurfaceCard ambient style={{ gap: 14 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <StatusBadge tone={tone} label={badgeLabel} pulse={tone === "danger"} />
          <AppText variant="caption" color={colors.textMuted} numberOfLines={1} style={{ flexShrink: 1 }}>
            {overview.household.name}
          </AppText>
        </View>

        <View style={{ gap: 5 }}>
          <AppText variant="hero">{headline}</AppText>
          <AppText variant="secondary">{subline}</AppText>
        </View>

        <View style={{ flexDirection: "row", gap: 6 }}>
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
            subtitle={!hub ? "Chưa ghép" : !hubOnline ? "Ngoại tuyến" : hub.is_charging_ac ? "Cắm điện" : "Pin dự phòng"}
            progressPct={powerPct}
            tone={powerTone}
            ariaLabel={powerPct !== null ? `Pin thiết bị ${powerPct}%` : "Chưa có dữ liệu pin"}
            onPress={onOpenHubSheet}
          />
        </View>

        {hub && (!hub.is_charging_ac || hub.mic_muted_hw) ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {!hub.is_charging_ac ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.warnSoft, paddingHorizontal: 10, paddingVertical: 6 }}>
                {hub.battery_pct !== null && hub.battery_pct < 25 ? (
                  <BatteryWarning size={15} color={colors.warnInk} />
                ) : (
                  <BatteryCharging size={15} color={colors.warnInk} />
                )}
                <AppText variant="caption" color={colors.warnInk} style={{ fontFamily: "BeVietnamPro_600SemiBold", flexShrink: 1 }}>
                  Nhà đang mất điện · Dùng pin dự phòng{hub.battery_pct !== null ? ` (${hub.battery_pct}%)` : ""}
                </AppText>
              </View>
            ) : null}
            {hub.mic_muted_hw ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: LUMO_RADIUS.pill, backgroundColor: colors.offlineSoft, paddingHorizontal: 10, paddingVertical: 6 }}>
                <MicOff size={15} color={colors.textSecondary} />
                <AppText variant="caption" color={colors.text} style={{ fontFamily: "BeVietnamPro_600SemiBold", flexShrink: 1 }}>
                  Công tắc mic trên Hub đang tắt
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={{ gap: 10 }}>
          {hub ? (
            <TouchButton
              size="lg"
              fullWidth
              icon={<MessageSquareHeart size={19} color={colors.onAccent} />}
              onPress={onSpeakClick}
            >
              Gửi lời hỏi thăm về Hub
            </TouchButton>
          ) : (
            <TouchButton size="lg" fullWidth onPress={() => onOpenHubSheet?.()}>
              Ghép nối LUMO Hub ngay
            </TouchButton>
          )}

          {callableElders.length > 0 || (hubStale && neighborPhone) ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {callableElders.map((el) => (
                <TouchButton
                  key={el.id}
                  variant="secondary"
                  style={{ flexGrow: 1, minWidth: 128 }}
                  icon={<Phone size={15} color={colors.accentInk} />}
                  onPress={() => void Linking.openURL(`tel:${el.phone?.trim().replace(/\s+/g, "")}`).catch(() => {})}
                >
                  {`Gọi ${el.display_name}`}
                </TouchButton>
              ))}
              {hubStale && neighborPhone ? (
                <TouchButton
                  variant="secondary"
                  style={{ flexGrow: 1, minWidth: 140, borderColor: colors.warn, backgroundColor: colors.warnSoft }}
                  icon={<ShieldAlert size={15} color={colors.warnInk} />}
                  onPress={() => void Linking.openURL(`tel:${neighborPhone.replace(/\s+/g, "")}`).catch(() => {})}
                >
                  <AppText variant="label" color={colors.warnInk} numberOfLines={1} style={{ flexShrink: 1 }}>
                    {`Nhờ ${neighborName}`}
                  </AppText>
                </TouchButton>
              ) : null}
            </View>
          ) : null}
        </View>

        <WeekCheckinStrip
          weekDots={weekDots}
          checkedDays={checkedDays}
          timezone={tz}
          showModal={showWeekModal}
          setShowModal={setShowWeekModal}
        />
      </SurfaceCard>
    </>
  );
}
