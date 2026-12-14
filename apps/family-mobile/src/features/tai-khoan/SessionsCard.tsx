import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, View } from "react-native";
import { Monitor, RefreshCw, Smartphone, Trash2 } from "lucide-react-native";
import { LUMO_RADIUS, type SessionItem } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";
import { formatShortDate, formatTimeHHMM } from "@/lib/format";

import { useMobileSessionStore } from "@/store/mobile-session-store";

function formatSessionNetworkVi(ipPrefix: string | null | undefined): string {
  const clean = ipPrefix?.trim();
  if (!clean) return "Mạng không rõ";
  if (clean.startsWith("127.") || clean.startsWith("192.168.") || clean.startsWith("10.")) {
    return "Mạng nội bộ";
  }
  return `IP ${clean}`;
}

export function SessionsCard({
  embedded = false,
  onCountChange,
}: {
  embedded?: boolean;
  onCountChange?: (count: number) => void;
}) {
  const authenticated = useMobileSessionStore((state) => state.authStatus === "authenticated" && !state.signingOut);
  const { colors } = useLumoTheme();
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  const loadSessions = useCallback(async () => {
    if (!authenticated) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await apiClient.listSessions();
      setSessions(list);
      onCountChangeRef.current?.(list.length);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa tải được danh sách phiên đăng nhập.");
    } finally {
      setLoading(false);
    }
  }, [authenticated]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handleRevoke = async (sessionId: number) => {
    setBusyId(sessionId);
    setErrorMsg(null);
    try {
      await apiClient.revokeSession(sessionId);
      await loadSessions();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa thu hồi được phiên đăng nhập này.");
    } finally {
      setBusyId(null);
    }
  };

  if (!authenticated) return null;

  const visibleSessions = sessions.slice(0, 6);

  const listBody = (
    <View style={{ gap: 10 }}>
      {errorMsg ? (
        <View
          style={{
            borderRadius: LUMO_RADIUS.subcard,
            backgroundColor: colors.dangerSoft,
            padding: 10,
            gap: 6,
          }}
        >
          <AppText variant="caption" color={colors.dangerInk}>
            {errorMsg}
          </AppText>
        </View>
      ) : null}

      {loading && sessions.length === 0 ? (
        <AppText variant="caption" color={colors.textSecondary}>
          Đang kiểm tra các thiết bị đã đăng nhập...
        </AppText>
      ) : visibleSessions.length === 0 ? (
        <AppText variant="caption" color={colors.textSecondary}>
          Chưa ghi nhận thêm thiết bị nào khác.
        </AppText>
      ) : (
        <View
          style={
            embedded
              ? {
                  borderRadius: 16,
                  backgroundColor: colors.surfaceElevated,
                  paddingHorizontal: 14,
                }
              : undefined
          }
        >
          {visibleSessions.map((s, idx) => {
            const Icon = s.platform === "web" ? Monitor : Smartphone;
            const hasMore = idx < visibleSessions.length - 1;
            const deviceLabel = s.device_name || `Thiết bị (${s.platform.toUpperCase()})`;
            return (
              <View
                key={s.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingVertical: 10,
                  borderBottomWidth: hasMore ? 1 : 0,
                  borderBottomColor: colors.border,
                }}
              >
                <Icon size={17} color={colors.accentInk} style={{ flexShrink: 0 }} />

                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <AppText variant="label" numberOfLines={1}>
                    {deviceLabel}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary} style={{ fontVariant: ["tabular-nums"] }}>
                    {`${s.platform.toUpperCase()} · ${formatSessionNetworkVi(s.ip_prefix)} · ${formatShortDate(s.created_at)} ${formatTimeHHMM(s.created_at)}`}
                  </AppText>
                </View>

                <TouchButton
                  variant="ghost"
                  size="sm"
                  disabled={busyId !== null}
                  loading={busyId === s.id}
                  accessibilityLabel={`Thu hồi phiên ${deviceLabel}`}
                  icon={<Trash2 size={16} color={colors.dangerInk} />}
                  onPress={() =>
                    Alert.alert(
                      "Thu hồi phiên đăng nhập?",
                      `Thiết bị "${deviceLabel}" sẽ cần đăng nhập lại để truy cập LUMO.`,
                      [
                        { text: "Hủy", style: "cancel" },
                        { text: "Thu hồi", style: "destructive", onPress: () => void handleRevoke(s.id) },
                      ]
                    )
                  }
                >
                  {null}
                </TouchButton>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );

  if (embedded) return listBody;

  return (
    <SurfaceCard style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
          <Smartphone size={18} color={colors.accentInk} style={{ flexShrink: 0 }} />
          <AppText variant="h2" style={{ flexShrink: 1 }}>
            {`Thiết bị đang đăng nhập (${sessions.length})`}
          </AppText>
        </View>
        <TouchButton
          size="sm"
          variant="ghost"
          accessibilityLabel="Tải lại phiên đăng nhập"
          icon={<RefreshCw size={15} color={colors.textSecondary} />}
          loading={loading}
          onPress={() => void loadSessions()}
        >
          {null}
        </TouchButton>
      </View>

      {listBody}
    </SurfaceCard>
  );
}
