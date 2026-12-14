import React, { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Mic } from "lucide-react-native";
import { VOICE_SLOTS_ORDERED, type VoiceSlotMeta } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { CustomVoiceListCard } from "@/features/loi-nhan/CustomVoiceListCard";
import { CustomVoiceSheetModal } from "@/features/loi-nhan/CustomVoiceSheetModal";
import { VoiceSlotCard } from "@/features/loi-nhan/VoiceSlotCard";
import { VoiceSlotSheetModal } from "@/features/loi-nhan/VoiceSlotSheetModal";
import { VoiceStudioHero } from "@/features/loi-nhan/VoiceStudioHero";
import { type CustomVoiceMemo, listCustomVoiceMemos } from "@/lib/custom-voice-store";
import { useFamilyStore } from "@/store/family-store";

export default function LoiNhanScreen() {
  const router = useRouter();
  const { colors } = useLumoTheme();
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const elders = useFamilyStore((s) => s.elders);
  const voices = useFamilyStore((s) => s.voices);
  const isOnlineBrowser = useFamilyStore((s) => s.isOnlineBrowser);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshVoices = useFamilyStore((s) => s.refreshVoices);

  const [refreshing, setRefreshing] = useState(false);
  const [activeSlot, setActiveSlot] = useState<VoiceSlotMeta | null>(null);
  const [customSheetOpen, setCustomSheetOpen] = useState(false);
  const [customMemos, setCustomMemos] = useState<CustomVoiceMemo[]>([]);

  const reloadCustomMemos = useCallback(async () => {
    if (activeHouseholdId === null) {
      setCustomMemos([]);
      return;
    }
    const items = await listCustomVoiceMemos(activeHouseholdId);
    setCustomMemos(items);
  }, [activeHouseholdId]);

  useEffect(() => {
    void reloadCustomMemos();
  }, [reloadCustomMemos]);

  const hub = overview?.hub ?? null;
  const codec = hub?.capabilities?.includes("audio_16k") ? "pcm_16k" : "pcm_24k";

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshVoices();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: "transparent" }}>
      <MobileTopBar title="Lời nhắn" />

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 98, gap: 12 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={colors.accentInk} />
        }
      >
        <OfflineDegradedBanner />

        {loadingBootstrap ? (
          <SkeletonList rows={4} />
        ) : errorMessage && households.length === 0 ? (
          <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
        ) : activeHouseholdId === null ? (
          <EmptyStateCard
            icon={<Mic size={26} color={colors.accentInk} />}
            title="Chưa có ngôi nhà"
            description="Tạo nhà hoặc nhập mã mời tại mục Bình An."
            ctaLabel="Về Bình An"
            onAction={() => router.push("/(tabs)/binh-an")}
          />
        ) : (
          <View style={{ gap: 12 }}>
            <VoiceStudioHero
              voices={voices}
              callableElder={elders.find((e) => Boolean(e.phone?.trim()))}
            />

            <SurfaceCard style={{ padding: 0, overflow: "hidden" }}>
              {VOICE_SLOTS_ORDERED.map((slot, idx) => {
                const existing = voices.find((v) => v.slot_key === slot.slot_key);
                return (
                  <VoiceSlotCard
                    key={slot.slot_key}
                    slot={slot}
                    voice={existing}
                    hubId={hub?.id ?? null}
                    isOffline={!isOnlineBrowser}
                    showDivider={idx > 0}
                    onOpenSheet={() => setActiveSlot(slot)}
                  />
                );
              })}
            </SurfaceCard>
            <CustomVoiceListCard
              memos={customMemos}
              householdId={activeHouseholdId}
              codec={codec}
              isOffline={!isOnlineBrowser}
              onLocalChanged={reloadCustomMemos}
              onHubSynced={refreshVoices}
            />

            <View style={{ alignItems: "center", paddingTop: 6 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ghi âm thêm lời nhắn"
                onPress={() => setCustomSheetOpen(true)}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: colors.danger,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Mic size={24} color={colors.onAccent} />
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>

      {activeHouseholdId !== null ? (
        <>
          <VoiceSlotSheetModal
            visible={activeSlot !== null}
            slot={activeSlot}
            voice={activeSlot ? voices.find((v) => v.slot_key === activeSlot.slot_key) : undefined}
            householdId={activeHouseholdId}
            hubId={hub?.id ?? null}
            codec={codec}
            isOffline={!isOnlineBrowser}
            onClose={() => setActiveSlot(null)}
            onChanged={async () => {
              await refreshVoices();
            }}
          />
          <CustomVoiceSheetModal
            visible={customSheetOpen}
            householdId={activeHouseholdId}
            codec={codec}
            isOffline={!isOnlineBrowser}
            onClose={() => setCustomSheetOpen(false)}
            onLocalSaved={reloadCustomMemos}
            onHubSynced={async () => {
              await refreshVoices();
            }}
          />
        </>
      ) : null}
    </SafeAreaView>
  );
}

