import React, { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Mic } from "lucide-react-native";
import { LUMO_RADIUS, VOICE_SLOTS_ORDERED, type VoiceSlotMeta } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { VoiceSlotCard } from "@/features/loi-nhan/VoiceSlotCard";
import { VoiceSlotSheetModal } from "@/features/loi-nhan/VoiceSlotSheetModal";
import { useFamilyStore } from "@/store/family-store";

export default function LoiNhanScreen() {
  const router = useRouter();
  const { colors } = useLumoTheme();
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const voices = useFamilyStore((s) => s.voices);
  const isOnlineBrowser = useFamilyStore((s) => s.isOnlineBrowser);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshVoices = useFamilyStore((s) => s.refreshVoices);

  const [refreshing, setRefreshing] = useState(false);
  const [activeSlot, setActiveSlot] = useState<VoiceSlotMeta | null>(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshVoices();
    } finally {
      setRefreshing(false);
    }
  };

  const openNextSlot = () => {
    const nextUnrecorded = VOICE_SLOTS_ORDERED.find((s) => !voices.some((v) => v.slot_key === s.slot_key));
    setActiveSlot(nextUnrecorded ?? VOICE_SLOTS_ORDERED[0] ?? null);
  };

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 48, gap: 14 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={colors.accentInk} />
        }
      >
        <MobileTopBar
          title="Lời nhắn gia đình"
          subtitle={`Đã thu ${voices.length}/4 lời nhắn phát trực tiếp về Hub`}
        />

        <OfflineDegradedBanner />

        {loadingBootstrap ? (
          <SkeletonList rows={4} />
        ) : errorMessage && households.length === 0 ? (
          <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
        ) : activeHouseholdId === null ? (
          <EmptyStateCard
            icon={<Mic size={26} color={colors.accentInk} />}
            title="Chưa có ngôi nhà để gửi lời nhắn"
            description="Hãy tạo ngôi nhà hoặc nhập mã mời ở mục Bình An trước khi thu âm."
            ctaLabel="Về mục Bình An"
            onAction={() => router.push("/(tabs)/binh-an")}
          />
        ) : (
          <View style={{ gap: 14 }}>
            <SurfaceCard style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <AppText variant="h2">Studio lời nhắn</AppText>
                <StatusBadge
                  tone={overview?.hub ? "safe" : "offline"}
                  label={overview?.hub ? "Đã nối LUMO Hub" : "Chưa có Hub"}
                />
              </View>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {VOICE_SLOTS_ORDERED.map((slot) => {
                  const filled = voices.some((v) => v.slot_key === slot.slot_key);
                  return (
                    <View
                      key={slot.slot_key}
                      style={{ flex: 1, height: 8, borderRadius: LUMO_RADIUS.pill, backgroundColor: filled ? colors.accent : colors.border }}
                    />
                  );
                })}
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <AppText variant="caption" style={{ flex: 1 }}>
                  {voices.length}/4 lời nhắn sẵn sàng trên LUMO Hub
                </AppText>
                <TouchButton size="sm" onPress={openNextSlot}>
                  {voices.length < 4 ? "Thu mục tiếp theo" : "Mở Studio"}
                </TouchButton>
              </View>
            </SurfaceCard>

            {VOICE_SLOTS_ORDERED.map((slot) => {
              const existing = voices.find((v) => v.slot_key === slot.slot_key);
              return (
                <VoiceSlotCard
                  key={slot.slot_key}
                  slot={slot}
                  voice={existing}
                  isOffline={!isOnlineBrowser}
                  onOpenSheet={() => setActiveSlot(slot)}
                />
              );
            })}
          </View>
        )}
      </ScrollView>

      {activeHouseholdId !== null ? (
        <VoiceSlotSheetModal
          visible={activeSlot !== null}
          slot={activeSlot}
          voice={activeSlot ? voices.find((v) => v.slot_key === activeSlot.slot_key) : undefined}
          householdId={activeHouseholdId}
          hubId={overview?.hub?.id ?? null}
          codec="pcm_24k"
          isOffline={!isOnlineBrowser}
          onClose={() => setActiveSlot(null)}
          onChanged={async () => {
            await refreshVoices();
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}
