"use client";

import React, { useEffect, useState } from "react";
import {
  BatteryCharging,
  BatteryWarning,
  CalendarDays,
  MessageSquareHeart,
  MicOff,
  Phone,
  X,
} from "lucide-react";
import clsx from "clsx";
import { ElderRead, isHubHeartbeatStale, OverviewResponse } from "@lumohub/family-shared";
import { formatShortDate, formatTimeHHMM, getShortWeekdayVi } from "@/lib/format";
import { BadgeTone, StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface HeroStatusCardProps {
  overview: OverviewResponse;
  elders: ElderRead[];
  onSpeakClick: () => void;
  onOpenHubSheet: () => void;
}

export function HeroStatusCard({
  overview,
  elders,
  onSpeakClick,
  onOpenHubSheet,
}: HeroStatusCardProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showWeekModal, setShowWeekModal] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const tz = overview.household.timezone;
  const hub = overview.hub;
  const checkin = overview.today_checkin;
  const hubStale = hub ? !hub.is_online || isHubHeartbeatStale(hub.last_heartbeat_at, nowMs) : false;

  let tone: BadgeTone = "offline";
  let badgeLabel = "Chưa ghép nối LUMO Hub";
  let headline = "Kết nối LUMO Hub để bắt đầu điểm danh cùng ba mẹ";
  let subline = "Chạm Ghép nối LUMO Hub để nhập mã QR dưới đáy thiết bị.";

  if (overview.active_incident) {
    tone = overview.active_incident.status === "checking" ? "warn" : "danger";
    badgeLabel = overview.active_incident.status === "checking" ? "Đang gọi kiểm tra" : "Có cảnh báo cần xem";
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
  const callableElders = elders.filter((e) => Boolean(e.phone?.trim()));

  return (
    <section className="lumo-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge tone={tone} label={badgeLabel} pulse={tone === "danger"} />
        <span className="text-xs font-semibold text-ink-muted">
          {overview.household.name}
        </span>
      </div>

      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-bold text-ink leading-snug text-balance">
          {headline}
        </h1>
        <p className="text-sm text-ink-secondary leading-relaxed text-pretty">{subline}</p>
      </div>

      {hub || callableElders.length > 0 ? (
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 pt-0.5">
          {hub ? (
            <TouchButton
              size="md"
              className="w-full sm:w-auto whitespace-nowrap"
              onClick={onSpeakClick}
            >
              <MessageSquareHeart aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>Gửi lời hỏi thăm về Loa</span>
            </TouchButton>
          ) : null}
          {callableElders.length > 0 ? (
            <div
              className={clsx(
                "grid gap-2 sm:flex sm:items-center",
                callableElders.length > 1 ? "grid-cols-2" : "grid-cols-1"
              )}
            >
              {callableElders.slice(0, 2).map((elder) => (
                <a
                  key={elder.id}
                  href={`tel:${elder.phone?.trim()}`}
                  className="lumo-pressable min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-btn border border-border bg-surface-elevated px-3.5 py-2 text-sm font-semibold text-ink hover:bg-bg-muted whitespace-nowrap"
                >
                  <Phone aria-hidden="true" className="h-4 w-4 text-accent shrink-0" />
                  <span className="truncate">Gọi {elder.display_name}</span>
                </a>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {hub && (!hub.is_charging_ac || hub.mic_muted_hw) ? (
        <div className="flex flex-wrap gap-2">
          {!hub.is_charging_ac ? (
            <span className="inline-flex items-center gap-1.5 rounded-subcard border border-warn/35 bg-warn-soft px-3 py-1.5 text-xs font-semibold text-ink">
              {hub.battery_pct !== null && hub.battery_pct < 25 ? (
                <BatteryWarning aria-hidden="true" className="h-3.5 w-3.5 text-warn shrink-0" />
              ) : (
                <BatteryCharging aria-hidden="true" className="h-3.5 w-3.5 text-warn shrink-0" />
              )}
              <span>
                Mất điện nhà · Đang dùng pin dự phòng 1S2P
                {hub.battery_pct !== null ? ` (${hub.battery_pct}%)` : ""}
              </span>
            </span>
          ) : null}
          {hub.mic_muted_hw ? (
            <span className="inline-flex items-center gap-1.5 rounded-subcard border border-border bg-offline-soft px-3 py-1.5 text-xs font-semibold text-ink">
              <MicOff aria-hidden="true" className="h-3.5 w-3.5 text-offline shrink-0" />
              <span>Công tắc mic mặt sau (GPIO38) đang gạt tắt</span>
            </span>
          ) : null}
        </div>
      ) : null}

      {!hub ? (
        <div>
          <TouchButton onClick={onOpenHubSheet}>
            Ghép nối LUMO Hub ngay
          </TouchButton>
        </div>
      ) : null}

      {weekDots.length > 0 ? (
        <div className="pt-2 border-t border-border space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-semibold text-ink-secondary">
              Nhịp điểm danh 7 ngày gần nhất
            </span>
            <button
              type="button"
              onClick={() => setShowWeekModal(true)}
              className="min-h-[36px] shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-btn px-2 text-xs sm:text-sm font-semibold text-accent hover:bg-bg-muted"
            >
              <CalendarDays aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <span>Xem chi tiết</span>
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {weekDots.map((dot) => (
              <button
                key={dot.date}
                type="button"
                onClick={() => setShowWeekModal(true)}
                aria-label={`${getShortWeekdayVi(dot.date)} ngày ${formatShortDate(dot.date, tz)}: ${
                  dot.checked_in ? "Đã điểm danh" : "Chưa ghi nhận"
                }`}
                className="min-h-[44px] rounded-subcard border border-border bg-surface-elevated py-1.5 flex flex-col items-center justify-center gap-1 hover:border-border-strong"
              >
                <span className="text-[11px] font-semibold text-ink-muted leading-none">
                  {getShortWeekdayVi(dot.date)}
                </span>
                <span
                  aria-hidden="true"
                  className={clsx(
                    "h-2.5 w-2.5 rounded-full",
                    dot.checked_in ? "bg-safe" : "bg-border-strong"
                  )}
                />
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {showWeekModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="week-modal-title"
          className="fixed inset-0 z-40 bg-ink/40 p-4 flex items-center justify-center"
        >
          <div className="lumo-card w-full max-w-md p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 id="week-modal-title" className="text-base sm:text-lg font-bold text-ink">
                Chi tiết điểm danh 7 ngày
              </h2>
              <button
                type="button"
                aria-label="Đóng cửa sổ chi tiết"
                onClick={() => setShowWeekModal(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-btn text-ink-secondary hover:bg-bg-muted"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <ul className="divide-y divide-border">
              {weekDots.map((dot) => (
                <li
                  key={dot.date}
                  className="py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <span className="font-semibold text-ink tabular-nums">
                    {getShortWeekdayVi(dot.date)} · {formatShortDate(dot.date, tz)}
                  </span>
                  <StatusBadge
                    tone={dot.checked_in ? "safe" : "offline"}
                    label={dot.checked_in ? "Đã điểm danh" : "Chưa có dữ liệu"}
                  />
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </section>
  );
}
