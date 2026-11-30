import React, { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Mic } from "lucide-react-native";
import { VOICE_SLOTS_ORDERED } from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { useLumoTheme } from "@/context/ThemeContext";
import { VoiceSlotCard } from "@/features/loi-nhan/VoiceSlotCard";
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

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshVoices();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 14 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={colors.accentInk} />
        }
      >
        <MobileTopBar
          title="Lời nhắn gia đình"
          subtitle={`Đã thu ${voices.length}/4 lời nhắn phát trực tiếp về loa`}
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
            {VOICE_SLOTS_ORDERED.map((slot) => {
              const existing = voices.find((v) => v.slot_key === slot.slot_key);
              return (
                <VoiceSlotCard
                  key={slot.slot_key}
                  slot={slot}
                  voice={existing}
                  householdId={activeHouseholdId}
                  hubId={overview?.hub?.id ?? null}
                  codec="pcm_24k"
                  isOffline={!isOnlineBrowser}
                  onChanged={async () => {
                    await refreshVoices();
                  }}
                />
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
