"use client";

import { formatBirthDateVi, sanitizeTelHref, type BandOverview, type ElderRead } from "@lumohub/family-shared";
import React from "react";
import { Cake, Phone, Plus, Settings, Users, Watch } from "lucide-react";
import { mobilityGroupLabelVi } from "@/lib/format";
import { IconActionButton } from "@/components/ui/SettingsList";
import { StatusBadge } from "@/components/ui/StatusBadge";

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
    <section className="lumo-group p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Users aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
          <h2 className="text-[15px] sm:text-base font-bold text-ink whitespace-nowrap">Hồ sơ Ba Mẹ</h2>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">{elders.length}</span>
        </div>
        <IconActionButton
          label={elders.length > 0 ? "Quản lý hồ sơ Ba Mẹ" : "Thêm hồ sơ Ba Mẹ"}
          onClick={onManageElders}
        >
          {elders.length > 0 ? (
            <Settings aria-hidden="true" className="h-4 w-4" />
          ) : (
            <Plus aria-hidden="true" className="h-4 w-4" />
          )}
        </IconActionButton>
      </div>

      {elders.length === 0 ? (
        <p className="py-2 text-xs sm:text-sm text-ink-secondary border-t border-border pt-3">
          Thêm tên, SĐT và ngày sinh để gọi nhanh và báo sinh nhật.
        </p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {elders.map((el) => {
            const band = bandByElderId.get(el.id);
            const initial = el.display_name.trim().charAt(0).toUpperCase() || "B";
            return (
              <li
                key={el.id}
                className="py-3 last:pb-0 flex flex-wrap items-center justify-between gap-3"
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
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-secondary tabular-nums">
                      <span>{el.phone || "Chưa lưu SĐT"}</span>
                      <span aria-hidden="true" className="text-border-strong">·</span>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap">
                        <Watch aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink shrink-0" />
                        <span>
                          {band
                            ? `${band.wear_mode === "chest_pendant" ? "Đeo cổ" : "Đeo tay"}${
                                band.battery_pct !== null ? ` · ${band.battery_pct}%` : ""
                              }`
                            : "Chưa gán Band"}
                        </span>
                      </span>
                      {el.birth_date ? (
                        <>
                          <span aria-hidden="true" className="text-border-strong">·</span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <Cake aria-hidden="true" className="h-3.5 w-3.5 text-warm-ink shrink-0" />
                            <span>Sinh nhật {formatBirthDateVi(el.birth_date)}</span>
                          </span>
                        </>
                      ) : null}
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
