"use client";

import { sanitizeTelHref } from "@lumohub/family-shared";
import React from "react";
import { Pencil, Phone, Plus, Users, Watch } from "lucide-react";
import type { BandOverview, ElderRead } from "@lumohub/family-shared";
import { mobilityGroupLabelVi } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface EldersRosterCardProps {
  elders: ElderRead[];
  bands: BandOverview[];
  onManageElders: () => void;
}

export function EldersRosterCard({
  elders,
  bands,
  onManageElders,
}: EldersRosterCardProps) {
  const bandByElderId = new Map(
    bands.filter((b) => b.elder_profile_id != null).map((b) => [b.elder_profile_id as number, b])
  );

  return (
    <section className="lumo-card p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Users aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
          <h2 className="text-[15px] sm:text-base font-bold text-ink truncate">
            Hồ sơ Ba Mẹ ({elders.length})
          </h2>
        </div>
        <TouchButton size="sm" variant="secondary" onClick={onManageElders}>
          {elders.length > 0 ? (
            <>
              <Pencil aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />
              <span>Quản lý &amp; Sửa</span>
            </>
          ) : (
            <>
              <Plus aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />
              <span>Thêm hồ sơ</span>
            </>
          )}
        </TouchButton>
      </div>

      {elders.length === 0 ? (
        <p className="py-2 text-xs sm:text-sm text-ink-secondary">
          Chưa lưu hồ sơ Ba/Mẹ. Hãy thêm tên và số điện thoại để bật nút gọi nhanh 1 chạm khi có cảnh báo.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {elders.map((el) => {
            const band = bandByElderId.get(el.id);
            const initial = el.display_name.trim().charAt(0).toUpperCase() || "B";
            return (
              <li
                key={el.id}
                className="py-3 first:pt-1 last:pb-0 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="h-10 w-10 rounded-full bg-accent-soft text-accent-ink font-bold text-sm flex items-center justify-center shrink-0">
                    {initial}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm sm:text-[15px] font-bold text-ink">{el.display_name}</p>
                      <StatusBadge
                        tone="accent"
                        label={mobilityGroupLabelVi(el.mobility_group ?? "independent")}
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-2 gap-y-0.5 text-xs text-ink-secondary tabular-nums">
                      <span>{el.phone || "Chưa lưu SĐT"}</span>
                      <span aria-hidden="true" className="hidden sm:inline">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Watch aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink shrink-0" />
                        <span>
                          {band
                            ? `${band.wear_mode === "chest_pendant" ? "Band đeo cổ" : "Band đeo tay"}${
                                band.battery_pct !== null ? ` · ${band.battery_pct}%` : ""
                              }`
                            : "Chưa gán LUMO Band"}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                {el.phone?.trim() ? (
                  <a
                    href={sanitizeTelHref(el.phone.trim())}
                    className="lumo-pressable min-h-[38px] inline-flex items-center gap-1.5 rounded-btn bg-accent px-3 text-xs font-semibold text-on-accent hover:bg-accent-hover shrink-0 whitespace-nowrap"
                  >
                    <Phone aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Gọi {el.display_name}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={onManageElders}
                    className="lumo-pressable min-h-[38px] inline-flex items-center gap-1 rounded-btn bg-bg-muted px-2.5 text-xs font-semibold text-accent-ink hover:bg-accent-soft/75 shrink-0 whitespace-nowrap"
                  >
                    <span>Thêm SĐT</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
