import React from "react";

export function SkeletonHero() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Đang tải dữ liệu gia đình">
      <div className="lumo-card p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="h-7 w-40 rounded-full bg-bg-muted" />
          <div className="h-5 w-24 rounded-full bg-bg-muted" />
        </div>
        <div className="h-8 w-3/4 rounded-btn bg-bg-muted" />
        <div className="h-5 w-1/2 rounded-btn bg-bg-muted" />
        <div className="grid grid-cols-7 gap-2 pt-2">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className="h-10 rounded-subcard bg-bg-muted" />
          ))}
        </div>
      </div>
      <div className="lumo-card p-5 space-y-3">
        <div className="h-5 w-44 rounded-btn bg-bg-muted" />
        <div className="h-14 w-full rounded-subcard bg-bg-muted" />
      </div>
      <div className="h-14 w-full rounded-btn bg-bg-muted" />
    </div>
  );
}

export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Đang tải danh sách">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="lumo-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="h-5 w-40 rounded-btn bg-bg-muted" />
            <div className="h-6 w-24 rounded-full bg-bg-muted" />
          </div>
          <div className="h-4 w-2/3 rounded-btn bg-bg-muted" />
          <div className="h-11 w-full rounded-btn bg-bg-muted" />
        </div>
      ))}
    </div>
  );
}
