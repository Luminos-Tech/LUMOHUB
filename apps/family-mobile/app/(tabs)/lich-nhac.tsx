import React, { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { CalendarClock, ChevronRight, Mic } from "lucide-react-native";
import { LUMO_RADIUS, type ScheduleRead } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { NextScheduleHero } from "@/features/lich-nhac/NextScheduleHero";
import { QUICK_CHECKIN_PRESETS, QuickCheckinPresetsCard } from "@/features/lich-nhac/QuickCheckinPresetsCard";
import { ScheduleFormModal } from "@/features/lich-nhac/ScheduleFormModal";
import { ScheduleRowCard } from "@/features/lich-nhac/ScheduleRowCard";
import { ApiError, apiClient } from "@/lib/api-client";
import { useFamilyStore } from "@/store/family-store";

function periodOfTime(hhmm: string): "morning" | "afternoon" | "evening" {
  const hour = Number(hhmm.slice(0, 2));
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}

export default function LichNhacScreen() {
  const router = useRouter();
  const { colors } = useLumoTheme();
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const schedules = useFamilyStore((s) => s.schedules);
  const voices = useFamilyStore((s) => s.voices);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshSchedules = useFamilyStore((s) => s.refreshSchedules);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleRead | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [presetBusy, setPresetBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const nextSchedule = useMemo(() => {
    const enabled = schedules.filter((s) => s.is_enabled).sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));
    if (enabled.length === 0) return null;
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    return enabled.find((s) => s.time_of_day >= nowHHMM) ?? enabled[0] ?? null;
  }, [schedules]);

  const handleToggle = async (item: ScheduleRead) => {
    setBusyId(item.id);
    setActionError(null);
    try {
      await apiClient.patchSchedule(item.id, { is_enabled: !item.is_enabled });
      await refreshSchedules();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Chưa cập nhật được lịch nhắc.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyId(id);
    setActionError(null);
    try {
      await apiClient.deleteSchedule(id);
      await refreshSchedules();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Chưa xóa được lịch nhắc.");
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickPreset = async (preset: (typeof QUICK_CHECKIN_PRESETS)[number]) => {
    if (activeHouseholdId === null || presetBusy) return;
    setPresetBusy(true);
    setActionError(null);
    const existing = schedules.find((s) => s.schedule_type === "checkin_prompt" && s.time_of_day === preset.hhmm);
    try {
      if (existing) {
        await apiClient.patchSchedule(existing.id, { is_enabled: !existing.is_enabled });
      } else {
        await apiClient.createSchedule(activeHouseholdId, {
          schedule_type: "checkin_prompt",
          title: preset.title,
          time_of_day: preset.hhmm,
          days_mask: 127,
          tts_text: "Ba mẹ ơi, bấm nút giữa trên LUMO Hub để con cháu biết nhà mình bình an nhé.",
          is_enabled: true,
        });
      }
      await refreshSchedules();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Chưa bật được nhắc điểm danh.");
    } finally {
      setPresetBusy(false);
    }
  };

  const voiceTitleById = new Map(voices.map((v) => [v.id, v.title]));
  const enabledCount = schedules.filter((s) => s.is_enabled).length;
  const sections: { key: "morning" | "afternoon" | "evening"; title: string }[] = [
    { key: "morning", title: "Buổi sáng (05:00 – 11:59)" },
    { key: "afternoon", title: "Buổi trưa và chiều (12:00 – 17:59)" },
    { key: "evening", title: "Buổi tối (18:00 – 04:59)" },
  ];

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <MobileTopBar title="Lịch nhắc" subtitle="Lời nhắc tự phát đúng giờ qua LUMO Hub" />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 14 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                await refreshSchedules();
              } finally {
                setRefreshing(false);
              }
            }}
            tintColor={colors.accentInk}
          />
        }
      >
        <OfflineDegradedBanner />

        {loadingBootstrap ? (
          <SkeletonList rows={3} />
        ) : errorMessage && households.length === 0 ? (
          <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
        ) : activeHouseholdId === null ? (
          <EmptyStateCard
            icon={<CalendarClock size={26} color={colors.accentInk} />}
            title="Chưa có ngôi nhà để đặt lịch nhắc"
            description="Hãy tạo ngôi nhà hoặc nhập mã mời ở mục Bình An trước."
            ctaLabel="Về mục Bình An"
            onAction={() => router.push("/(tabs)/binh-an")}
          />
        ) : (
          <View style={{ gap: 14 }}>
            <NextScheduleHero
              nextSchedule={nextSchedule}
              enabledCount={enabledCount}
              totalCount={schedules.length}
              voiceTitle={nextSchedule?.voice_message_id ? voiceTitleById.get(nextSchedule.voice_message_id) ?? null : null}
              onAdd={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            />

            {actionError ? (
              <SurfaceCard tone="danger" style={{ padding: 12 }}>
                <AppText variant="label" color={colors.dangerInk}>{actionError}</AppText>
              </SurfaceCard>
            ) : null}

            {schedules.length === 0 ? (
              <EmptyStateCard
                icon={<CalendarClock size={26} color={colors.accentInk} />}
                title="Chưa có lịch nhắc chăm sóc nào"
                description="Thêm nhắc uống thuốc, chào buổi sáng hoặc lời hỏi thăm để LUMO Hub tự phát đúng giờ."
                ctaLabel="Tạo lịch nhắc đầu tiên"
                onAction={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
              />
            ) : (
              sections.map((sec) => {
                const items = schedules
                  .filter((s) => periodOfTime(s.time_of_day) === sec.key)
                  .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));
                if (items.length === 0) return null;
                return (
                  <SurfaceCard key={sec.key} style={{ gap: 4 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingBottom: 4 }}>
                      <AppText variant="caption" color={colors.textMuted} style={{ fontFamily: "BeVietnamPro_700Bold", flexShrink: 1 }}>
                        {sec.title.toUpperCase()}
                      </AppText>
                      <AppText variant="caption" color={colors.textMuted} style={{ fontVariant: ["tabular-nums"], flexShrink: 0 }}>
                        {items.length} mục
                      </AppText>
                    </View>
                    {items.map((item, idx) => (
                      <ScheduleRowCard
                        key={item.id}
                        item={item}
                        voiceTitle={item.voice_message_id ? voiceTitleById.get(item.voice_message_id) : undefined}
                        busy={busyId === item.id}
                        showDivider={idx > 0}
                        showBottomRail={idx < items.length - 1}
                        onToggle={(target) => void handleToggle(target)}
                        onEdit={(target) => {
                          setEditing(target);
                          setModalOpen(true);
                        }}
                      />
                    ))}
                  </SurfaceCard>
                );
              })
            )}

            <QuickCheckinPresetsCard
              schedules={schedules}
              busy={presetBusy}
              onSelectPreset={(preset) => void handleQuickPreset(preset)}
            />

            <SurfaceCard style={{ padding: 14 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push("/(tabs)/loi-nhan")}
                style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}
              >
                <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ width: 38, height: 38, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Mic size={17} color={colors.accentInk} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="label" numberOfLines={1}>Dùng giọng con cháu</AppText>
                    <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
                      {voices.length > 0 ? `Đang có ${voices.length}/4 bản thu gán được vào lịch` : "Thu giọng thật trong Studio Lời Nhắn"}
                    </AppText>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.textMuted} style={{ flexShrink: 0 }} />
              </Pressable>
            </SurfaceCard>
          </View>
        )}
      </ScrollView>

      {activeHouseholdId !== null ? (
        <ScheduleFormModal
          visible={modalOpen}
          householdId={activeHouseholdId}
          voices={voices}
          editingSchedule={editing}
          onClose={() => setModalOpen(false)}
          onSaved={refreshSchedules}
          onDelete={handleDelete}
        />
      ) : null}
    </SafeAreaView>
  );
}
