"use client";

import React, { useState } from "react";
import { DoorOpen, Link2, Plus, Unlink } from "lucide-react";
import {
  OrgHouseholdAttachSchema,
  OrgHouseholdCreateSchema,
  type OrgRole,
  type OrgRoomSummary,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatTimeHHMM } from "@/lib/format";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface OrgRoomsPanelProps {
  orgId: number;
  myRole: OrgRole | null | undefined;
  rooms: OrgRoomSummary[];
  onChanged: () => Promise<void>;
}

function getRoomStatusBadge(room: OrgRoomSummary): {
  tone: "safe" | "warn" | "danger" | "offline";
  label: string;
} {
  if (!room.hub_serial_code) {
    return { tone: "offline", label: "Chưa ghép Hub" };
  }
  switch (room.hero_state) {
    case "CRITICAL_ALERT":
      return {
        tone: "danger",
        label: room.open_incidents_count > 0 ? `${room.open_incidents_count} sự cố khẩn cấp` : "Cảnh báo khẩn cấp",
      };
    case "CHECKING_BY_MEMBER":
      return { tone: "warn", label: "Nhân sự đang kiểm tra" };
    case "HUB_OFFLINE":
      return { tone: "offline", label: "Ngoại tuyến (> 300s)" };
    case "PENDING_CHECKIN":
      return { tone: "warn", label: "Chờ điểm danh hôm nay" };
    case "SAFE_CHECKED_IN":
      return { tone: "safe", label: "Trực tuyến · Bình an" };
    default:
      if (!room.hub_is_online) {
        return { tone: "offline", label: "Ngoại tuyến (> 300s)" };
      }
      return room.open_incidents_count > 0
        ? { tone: "danger", label: `${room.open_incidents_count} sự cố mở` }
        : { tone: "warn", label: "Cần chú ý" };
  }
}

export function OrgRoomsPanel({ orgId, myRole, rooms, onChanged }: OrgRoomsPanelProps) {
  const canManage = myRole === "org_admin";
  const [showCreate, setShowCreate] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [iosCritical, setIosCritical] = useState(false);
  const [attachId, setAttachId] = useState("");
  const [confirmDetachId, setConfirmDetachId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = OrgHouseholdCreateSchema.safeParse({
      name: roomName,
      timezone: "Asia/Ho_Chi_Minh",
      ios_critical_alerts_enabled: iosCritical,
    });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: parsed.error.issues[0]?.message ?? "Tên phòng chưa hợp lệ." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.createOrgHousehold(orgId, parsed.data);
      setRoomName("");
      setIosCritical(false);
      setShowCreate(false);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã tạo phòng chăm sóc mới." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa tạo được phòng." });
    } finally {
      setBusy(false);
    }
  };

  const handleAttachRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = OrgHouseholdAttachSchema.safeParse({ household_id: Number(attachId) });
    if (!parsed.success) {
      setFeedback({ type: "err", msg: "Vui lòng nhập ID hộ gia đình hợp lệ." });
      return;
    }
    setBusy(true);
    try {
      await apiClient.attachOrgHousehold(orgId, parsed.data);
      setAttachId("");
      await onChanged();
      setFeedback({ type: "ok", msg: `Đã gắn phòng #${parsed.data.household_id} vào tổ chức.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Không thể gắn phòng." });
    } finally {
      setBusy(false);
    }
  };

  const handleDetachRoom = async (householdId: number) => {
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.detachOrgHousehold(orgId, householdId);
      setConfirmDetachId(null);
      await onChanged();
      setFeedback({ type: "ok", msg: `Đã gỡ phòng #${householdId} khỏi tổ chức.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Không thể gỡ phòng." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      {canManage ? (
        <div className="lumo-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-ink">Quản lý phòng & hộ trực thuộc</h2>
            <TouchButton variant="secondary" onClick={() => setShowCreate((v) => !v)}>
              <Plus aria-hidden="true" className="h-4 w-4" />
              <span>{showCreate ? "Ẩn biểu mẫu" : "Tạo phòng mới"}</span>
            </TouchButton>
          </div>

          {showCreate ? (
            <form onSubmit={(e) => void handleCreateRoom(e)} className="lumo-subcard p-4 space-y-3">
              <div>
                <label htmlFor="room-name" className="block text-sm font-semibold text-ink mb-1">
                  Tên phòng / khu chăm sóc
                </label>
                <input
                  id="room-name"
                  type="text"
                  required
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="Phòng 204 - Cụ Nguyễn Thị Lan"
                  className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
                />
              </div>
              <label className="inline-flex items-center gap-2.5 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={iosCritical}
                  onChange={(e) => setIosCritical(e.target.checked)}
                  className="h-4 w-4 rounded border-border"
                />
                <span>Bật cờ iOS Critical Alerts cho phòng này</span>
              </label>
              <div className="flex justify-end">
                <TouchButton type="submit" loading={busy}>
                  Xác nhận tạo phòng
                </TouchButton>
              </div>
            </form>
          ) : null}

          <form onSubmit={(e) => void handleAttachRoom(e)} className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[200px]">
              <label htmlFor="attach-hh-id" className="block text-xs font-semibold text-ink-muted mb-1">
                Gắn hộ gia đình có sẵn (nhập ID hộ do bạn sở hữu)
              </label>
              <input
                id="attach-hh-id"
                type="number"
                min={1}
                value={attachId}
                onChange={(e) => setAttachId(e.target.value)}
                placeholder="Ví dụ: 12"
                className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-sm tabular-nums text-ink"
              />
            </div>
            <TouchButton type="submit" variant="secondary" loading={busy}>
              <Link2 aria-hidden="true" className="h-4 w-4" />
              <span>Gắn phòng</span>
            </TouchButton>
          </form>
        </div>
      ) : null}

      {feedback ? (
        <p
          role="status"
          className={`rounded-subcard px-4 py-3 text-sm font-semibold ${
            feedback.type === "err" ? "bg-danger-soft text-danger" : "bg-safe-soft text-safe"
          }`}
        >
          {feedback.msg}
        </p>
      ) : null}

      {rooms.length === 0 ? (
        <EmptyStateCard
          icon={<DoorOpen aria-hidden="true" className="h-6 w-6" />}
          title="Chưa có phòng nào trong tổ chức"
          description={
            canManage
              ? "Tạo phòng mới hoặc gắn ID hộ gia đình để bắt đầu theo dõi trạng thái Hub và sự cố."
              : "Quản trị viên tổ chức chưa gắn phòng nào vào danh sách theo dõi."
          }
          ctaLabel={canManage ? "Tạo phòng đầu tiên" : "Làm mới"}
          onAction={() => (canManage ? setShowCreate(true) : void onChanged())}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {rooms.map((room) => {
            const badge = getRoomStatusBadge(room);
            return (
              <article key={room.household_id} className="lumo-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-ink">{room.name}</h3>
                    <p className="text-xs text-ink-muted tabular-nums">
                      Mã hộ #{room.household_id} · Hub: {room.hub_serial_code || "Chưa gán"}
                    </p>
                  </div>
                  <StatusBadge
                    tone={badge.tone}
                    label={badge.label}
                    pulse={badge.tone === "danger"}
                  />
                </div>
                <p className="text-sm text-ink-secondary tabular-nums">
                  Check-in gần nhất:{" "}
                  {room.last_checkin_at
                    ? formatTimeHHMM(room.last_checkin_at, room.timezone)
                    : "Chưa ghi nhận hôm nay"}
                </p>
                {canManage ? (
                  <div className="pt-2 border-t border-border flex items-center justify-end gap-2">
                    {confirmDetachId === room.household_id ? (
                      <>
                        <TouchButton variant="ghost" onClick={() => setConfirmDetachId(null)}>
                          Hủy
                        </TouchButton>
                        <TouchButton
                          variant="danger"
                          loading={busy}
                          onClick={() => void handleDetachRoom(room.household_id)}
                        >
                          Xác nhận gỡ
                        </TouchButton>
                      </>
                    ) : (
                      <TouchButton
                        variant="ghost"
                        onClick={() => setConfirmDetachId(room.household_id)}
                      >
                        <Unlink aria-hidden="true" className="h-4 w-4" />
                        <span>Gỡ khỏi tổ chức</span>
                      </TouchButton>
                    )}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
