import React from "react";
import Image from "next/image";
import clsx from "clsx";

export type DevicePresenceStatus = "online" | "offline" | "alert";

interface DeviceAvatarBadgeProps {
  src: string;
  alt: string;
  status: DevicePresenceStatus;
  offlineLabel?: string | null;
  size?: number;
  dimmed?: boolean;
}

export function DeviceAvatarBadge({
  src,
  alt,
  status,
  offlineLabel,
  size = 64,
  dimmed = false,
}: DeviceAvatarBadgeProps) {
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <Image
        src={src}
        alt={alt}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={clsx(
          "rounded-[18px] object-cover bg-bg-muted transition-opacity",
          dimmed && "opacity-75 grayscale-[20%]"
        )}
      />

      {status === "alert" ? (
        <span
          aria-label="Cảnh báo"
          className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-danger text-on-accent ring-2 ring-surface flex items-center justify-center text-[11px] font-bold leading-none"
        >
          !
        </span>
      ) : status === "online" ? (
        <span
          aria-label="Đang kết nối"
          className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-safe ring-2 ring-surface"
        />
      ) : offlineLabel ? (
        <span
          aria-label={`Ngoại tuyến ${offlineLabel}`}
          className="absolute -bottom-1 -right-1 h-[18px] min-w-[26px] px-1.5 rounded-full bg-offline-badge-bg text-offline-badge-fg ring-2 ring-surface flex items-center justify-center text-[10px] font-bold tabular-nums leading-none"
        >
          {offlineLabel}
        </span>
      ) : (
        <span
          aria-label="Ngoại tuyến"
          className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-offline ring-2 ring-surface"
        />
      )}
    </div>
  );
}
