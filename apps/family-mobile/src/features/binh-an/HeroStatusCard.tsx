import React, { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BatteryCharging, BatteryWarning, CalendarDays, MicOff, X } from "lucide-react-native";
import {
  isHubHeartbeatStale,
  LUMO_COLORS,
  LUMO_RADIUS,
  type OverviewResponse,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { type BadgeTone, StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { formatShortDate, formatTimeHHMM, getShortWeekdayVi } from "@/lib/format";

interface HeroStatusCardProps {
  overview: OverviewResponse;
  onOpenHubSheet?: () => void;
}

export function HeroStatusCard({ overview, onOpenHubSheet }: HeroStatusCardProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showWeekModal, setShowWeekModal] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const tz = overview.household.timezone;
  const hub = overview.hub;
  const checkin = overview.today_checkin;
  const hubStale = hub
    ? !hub.is_online || isHubHeartbeatStale(hub.last_heartbeat_at, nowMs)
    : false;

  let tone: BadgeTone = "offline";
  let badgeLabel = "Chưa ghép nối LUMO Hub";
  let headline = "Kết nối LUMO Hub để bắt đầu điểm danh cùng ba mẹ";
  let subline = "Chạm Ghép nối LUMO Hub để quét mã QR dưới đáy thiết bị.";

  if (overview.active_incident) {
    tone = overview.active_incident.status === "checking" ? "warn" : "danger";
    badgeLabel =
      overview.active_incident.status === "checking"
        ? "Đang gọi kiểm tra"
        : "Có cảnh báo cần xem";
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
    headline = `Nhà ba mẹ vừa có sinh hoạt lúc ${formatTimeHHMM(checkin.first_checkin_at, tz)}`;
    subline =
      checkin.source === "hub_button"
        ? "Điểm danh qua nút nhấn trung tâm trên LUMO Hub."
        : "Điểm danh qua cuộc trò chuyện bằng giọng nói với LUMO.";
  } else {
    tone = "warn";
    badgeLabel = "Chờ điểm danh hôm nay";
    headline = "Chưa thấy ba mẹ điểm danh trong ngày hôm nay";
    subline = hub.last_heartbeat_at
      ? `LUMO Hub đang trực tuyến · Cập nhật lúc ${formatTimeHHMM(hub.last_heartbeat_at, tz)}.`
      : "LUMO Hub đang trực tuyến.";
  }

  const weekDots = checkin?.week_dots ?? [];

  return (
    <SurfaceCard style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <StatusBadge tone={tone} label={badgeLabel} pulse={tone === "danger"} />
        <AppText variant="caption">{overview.household.name}</AppText>
      </View>

      <View style={{ gap: 6 }}>
        <AppText variant="hero">{headline}</AppText>
        <AppText variant="secondary">{subline}</AppText>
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
                backgroundColor: LUMO_COLORS.warnSoft,
                borderWidth: 1,
                borderColor: LUMO_COLORS.warn,
                paddingHorizontal: 12,
                paddingVertical: 10,
              }}
            >
              {hub.battery_pct !== null && hub.battery_pct < 25 ? (
                <BatteryWarning size={18} color={LUMO_COLORS.warn} />
              ) : (
                <BatteryCharging size={18} color={LUMO_COLORS.warn} />
              )}
              <AppText variant="label" style={{ flex: 1 }}>
                Mất điện nhà · Đang dùng pin dự phòng 1S2P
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
                backgroundColor: LUMO_COLORS.offlineSoft,
                borderWidth: 1,
                borderColor: LUMO_COLORS.border,
                paddingHorizontal: 12,
                paddingVertical: 10,
              }}
            >
              <MicOff size={18} color={LUMO_COLORS.offline} />
              <AppText variant="label" style={{ flex: 1 }}>
                Công tắc mic mặt sau (GPIO38) đang gạt tắt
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
        <View style={{ borderTopWidth: 1, borderTopColor: LUMO_COLORS.border, paddingTop: 12, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <AppText variant="label" color={LUMO_COLORS.textSecondary} style={{ fontSize: 13 }}>
              Nhịp điểm danh 7 ngày gần nhất
            </AppText>
            <Pressable
              accessibilityRole="button"
              hitSlop={6}
              onPress={() => setShowWeekModal(true)}
              style={{
                minHeight: 36,
                paddingHorizontal: 8,
                borderRadius: LUMO_RADIUS.button,
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
              }}
            >
              <CalendarDays size={14} color={LUMO_COLORS.accent} />
              <AppText variant="label" color={LUMO_COLORS.accent} style={{ fontSize: 13 }}>
                Chi tiết
              </AppText>
            </Pressable>
          </View>

          <View style={{ flexDirection: "row", gap: 6 }}>
            {weekDots.map((dot) => (
              <Pressable
                key={dot.date}
                onPress={() => setShowWeekModal(true)}
                accessibilityRole="button"
                accessibilityLabel={`${getShortWeekdayVi(dot.date)} ngày ${formatShortDate(dot.date, tz)}: ${
                  dot.checked_in ? "Đã điểm danh" : "Chưa ghi nhận"
                }`}
                style={{
                  flex: 1,
                  minHeight: 48,
                  borderRadius: LUMO_RADIUS.subcard,
                  borderWidth: 1,
                  borderColor: LUMO_COLORS.border,
                  backgroundColor: LUMO_COLORS.surfaceElevated,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  paddingVertical: 6,
                }}
              >
                <AppText variant="caption">{getShortWeekdayVi(dot.date)}</AppText>
                <View
                  style={{
                    width: 11,
                    height: 11,
                    borderRadius: LUMO_RADIUS.pill,
                    backgroundColor: dot.checked_in ? LUMO_COLORS.safe : LUMO_COLORS.borderStrong,
                  }}
                />
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <Modal visible={showWeekModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowWeekModal(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: LUMO_COLORS.bg }}>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <AppText variant="h1">Chi tiết điểm danh 7 ngày</AppText>
              <TouchButton
                variant="ghost"
                accessibilityLabel="Đóng chi tiết 7 ngày"
                icon={<X size={20} color={LUMO_COLORS.text} />}
                onPress={() => setShowWeekModal(false)}
              >
                Đóng
              </TouchButton>
            </View>
            <SurfaceCard style={{ gap: 12 }}>
              {weekDots.map((dot) => (
                <View
                  key={dot.date}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingVertical: 6,
                    borderBottomWidth: 1,
                    borderBottomColor: LUMO_COLORS.border,
                  }}
                >
                  <AppText variant="num">
                    {getShortWeekdayVi(dot.date)} · {formatShortDate(dot.date, tz)}
                  </AppText>
                  <StatusBadge
                    tone={dot.checked_in ? "safe" : "offline"}
                    label={dot.checked_in ? "Đã điểm danh" : "Chưa có dữ liệu"}
                  />
                </View>
              ))}
            </SurfaceCard>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SurfaceCard>
  );
}
