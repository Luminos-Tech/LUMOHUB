import React, { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Share, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { AlertTriangle, CheckCircle2, MapPin, Share2, ShieldAlert } from "lucide-react-native";
import { type ActiveIncidentOverview, LUMO_RADIUS, type Resolution } from "@lumohub/family-shared";
import { EmergencyCallButtons } from "@/components/emergency/EmergencyCallButtons";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";
import { formatTimeHHMM, incidentLabelVi } from "@/lib/format";
import { useFamilyStore } from "@/store/family-store";

export function EmergencyTakeoverModal() {
  const { colors } = useLumoTheme();
  const overview = useFamilyStore((s) => s.overview);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const elders = useFamilyStore((s) => s.elders);
  const refreshOverview = useFamilyStore((s) => s.refreshOverview);

  const activeIncident = overview?.active_incident ?? null;
  const tz = overview?.household.timezone ?? "Asia/Ho_Chi_Minh";
  const currentHousehold = households.find((h) => h.id === activeHouseholdId);

  const [resolvedResult, setResolvedResult] = useState<{
    incident: ActiveIncidentOverview;
    resolution: Resolution;
  } | null>(null);
  useEffect(() => {
    if (activeIncident?.id !== undefined) setResolvedResult((previous) =>
      previous?.incident.id === activeIncident.id ? previous : null
    );
  }, [activeIncident?.id]);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (activeIncident) {
      setErrorMsg(null);
      if (activeIncident.status === "open") {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      }
    }
  }, [activeIncident]);

  const visible = Boolean(activeIncident || resolvedResult);
  if (!visible) return null;

  const neighborPhone = currentHousehold?.neighbor_phone?.trim() || "";
  const neighborName = currentHousehold?.neighbor_name?.trim() || "hàng xóm";
  const addressText = currentHousehold?.address?.trim() || "";

  const handleClaimCheck = async () => {
    if (!activeIncident) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await apiClient.claimCheckIncident(activeIncident.id);
      await refreshOverview();
    } catch (err) {
      if (err instanceof ApiError && err.code === "INCIDENT_ALREADY_CLAIMED") {
        setErrorMsg(err.message);
        await refreshOverview();
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : "Không thể nhận kiểm tra sự cố.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async (resolution: Resolution) => {
    if (!activeIncident) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await apiClient.resolveIncident(activeIncident.id, {
        status: resolution,
        resolution_note: note.trim() ? note.trim() : null,
      });
      setResolvedResult({ incident: activeIncident, resolution });
      setNote("");
      await refreshOverview();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Không thể cập nhật kết quả xử lý.");
    } finally {
      setSubmitting(false);
    }
  };

  const isStep3 = resolvedResult !== null && activeIncident === null;
  const isChecking = activeIncident?.status === "checking";
  const isIos = Platform.OS === "ios";

  const scrollBody = (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 18, paddingBottom: 36, gap: 16 }}
    >
      {isStep3 && resolvedResult ? (
        <SurfaceCard style={{ gap: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: LUMO_RADIUS.pill,
                backgroundColor: colors.safeSoft,
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <CheckCircle2 size={26} color={colors.safeInk} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <StatusBadge
                tone="safe"
                label={resolvedResult.resolution === "resolved" ? "Đã xác nhận an toàn" : "Đã ghi nhận báo động giả"}
              />
              <AppText variant="h1">Đã đóng cảnh báo và tắt còi trên LUMO Hub</AppText>
              <AppText variant="secondary" style={{ fontVariant: ["tabular-nums"] }}>
                {`Sự cố ${incidentLabelVi(resolvedResult.incident.incident_type).toLowerCase()} lúc ${formatTimeHHMM(resolvedResult.incident.occurred_at, tz)} đã được lưu vào nhật ký.`}
              </AppText>
            </View>
          </View>
          <TouchButton size="lg" fullWidth onPress={() => setResolvedResult(null)}>
            Quay lại màn hình Bình An
          </TouchButton>
        </SurfaceCard>
      ) : activeIncident ? (
        <SurfaceCard style={{ gap: 16 }}>
          <View
            style={{
              borderRadius: LUMO_RADIUS.subcard,
              borderWidth: 1,
              borderColor: isChecking ? colors.warn : colors.danger,
              padding: 16,
              backgroundColor: isChecking ? colors.warnSoft : colors.dangerSoft,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
              {isChecking ? (
                <AlertTriangle size={24} color={colors.warnInk} style={{ flexShrink: 0 }} />
              ) : (
                <ShieldAlert size={24} color={colors.dangerInk} style={{ flexShrink: 0 }} />
              )}
              <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                <StatusBadge
                  tone={isChecking ? "warn" : "danger"}
                  pulse={!isChecking}
                  label={isChecking ? "Đang kiểm tra" : "Cần kiểm tra ngay"}
                />
                <AppText variant="h1">{incidentLabelVi(activeIncident.incident_type)}</AppText>
                <AppText variant="secondary" style={{ fontVariant: ["tabular-nums"] }}>
                  {`Ghi nhận lúc ${formatTimeHHMM(activeIncident.occurred_at, tz)}${isChecking && activeIncident.checking_by_name ? ` · ${activeIncident.checking_by_name} đang gọi kiểm tra` : ""}`}
                </AppText>
              </View>
            </View>
          </View>

          {addressText ? (
            <View
              style={{
                borderRadius: LUMO_RADIUS.subcard,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surfaceElevated,
                padding: 12,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <MapPin size={16} color={colors.accentInk} style={{ flexShrink: 0 }} />
              <AppText variant="label" style={{ flex: 1, minWidth: 0 }}>
                {addressText}
              </AppText>
              <TouchButton
                size="sm"
                variant="secondary"
                icon={<Share2 size={14} color={colors.text} />}
                onPress={() => void Share.share({ message: `Địa chỉ cần hỗ trợ: ${addressText}` }).catch(() => {})}
              >
                Chia sẻ
              </TouchButton>
            </View>
          ) : null}

          {errorMsg ? (
            <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 12 }}>
              <AppText variant="label" color={colors.dangerInk}>
                {errorMsg}
              </AppText>
            </View>
          ) : null}

          <EmergencyCallButtons
            elders={elders}
            bands={overview?.bands ?? []}
            neighborName={neighborName}
            neighborPhone={neighborPhone}
            onDialError={setErrorMsg}
          />

          {!isChecking ? (
            <TouchButton
              variant="danger"
              size="lg"
              fullWidth
              style={{ minHeight: 54 }}
              loading={submitting}
              onPress={() => void handleClaimCheck()}
            >
              Tôi đang gọi kiểm tra
            </TouchButton>
          ) : (
            <View style={{ gap: 12 }}>
              <AppTextInput
                label="Ghi chú tình hình cho cả nhà (tùy chọn)"
                multiline
                numberOfLines={2}
                maxLength={300}
                value={note}
                onChangeText={setNote}
                placeholder="Ví dụ: Ba đã nghe máy, đang nghỉ ngơi bình thường."
              />
              <TouchButton
                variant="safe"
                size="lg"
                fullWidth
                style={{ minHeight: 54 }}
                loading={submitting}
                onPress={() => void handleResolve("resolved")}
              >
                Xác nhận đã an toàn
              </TouchButton>
              <TouchButton
                variant="secondary"
                size="lg"
                fullWidth
                style={{ minHeight: 54 }}
                loading={submitting}
                onPress={() => void handleResolve("false_alarm")}
              >
                Báo động giả
              </TouchButton>
            </View>
          )}
        </SurfaceCard>
      ) : null}
    </ScrollView>
  );

  const ModalSafeArea = isIos ? React.Fragment : SafeAreaProvider;
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => {
        if (isStep3) setResolvedResult(null);
      }}
    >
      <ModalSafeArea>
        <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.bg }}>
          {isIos ? (
            <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
              {scrollBody}
            </KeyboardAvoidingView>
          ) : (
            <View style={{ flex: 1 }}>{scrollBody}</View>
          )}
        </SafeAreaView>
      </ModalSafeArea>
    </Modal>
  );
}