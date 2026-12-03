import { useNowTick } from "@/lib/use-now-tick";
import React, { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Mic } from "lucide-react-native";
import { isHubHeartbeatStale, VOICE_SLOTS_ORDERED, type VoiceSlotMeta } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { useLumoTheme } from "@/context/ThemeContext";
import { VoiceSlotCard } from "@/features/loi-nhan/VoiceSlotCard";
import { VoiceSlotSheetModal } from "@/features/loi-nhan/VoiceSlotSheetModal";
import { VoiceStudioHero } from "@/features/loi-nhan/VoiceStudioHero";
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

  const nowMs = useNowTick();
  const [refreshing, setRefreshing] = useState(false);
  const [activeSlot, setActiveSlot] = useState<VoiceSlotMeta | null>(null);


  const hub = overview?.hub ?? null;
  const hubOnline = Boolean(hub && hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs));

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
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: "transparent" }}>
      <MobileTopBar title="Lời nhắn" />

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 98, gap: 10 }}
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
          <View style={{ gap: 10 }}>
            <VoiceStudioHero
              voices={voices}
              hubOnline={hubOnline}
              hasHub={Boolean(hub)}
              callableElder={elders.find((e) => Boolean(e.phone?.trim()))}
              onQuickRecordNext={openNextSlot}
            />

            {VOICE_SLOTS_ORDERED.map((slot) => {
              const existing = voices.find((v) => v.slot_key === slot.slot_key);
              return (
                <VoiceSlotCard
                  key={slot.slot_key}
                  slot={slot}
                  voice={existing}
                  hubId={hub?.id ?? null}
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
          hubId={hub?.id ?? null}
          codec={hub?.capabilities?.includes("audio_16k") ? "pcm_16k" : "pcm_24k"}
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
