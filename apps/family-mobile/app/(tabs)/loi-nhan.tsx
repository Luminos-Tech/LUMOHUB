import React, { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Mic, Settings2 } from "lucide-react-native";
import {
  type AudioCodec,
  LUMO_COLORS,
  LUMO_RADIUS,
  VOICE_SLOTS_ORDERED,
} from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { OfflineDegradedBanner } from "@/components/layout/OfflineDegradedBanner";
import { AppText } from "@/components/ui/AppText";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { VoiceSlotCard } from "@/features/loi-nhan/VoiceSlotCard";
import { useFamilyStore } from "@/store/family-store";

export default function LoiNhanScreen() {
  const router = useRouter();
  const loadingBootstrap = useFamilyStore((s) => s.loadingBootstrap);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);
  const overview = useFamilyStore((s) => s.overview);
  const voices = useFamilyStore((s) => s.voices);
  const isOnlineBrowser = useFamilyStore((s) => s.isOnlineBrowser);
  const errorMessage = useFamilyStore((s) => s.errorMessage);
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const refreshVoices = useFamilyStore((s) => s.refreshVoices);

  const [codec, setCodec] = useState<AudioCodec>("pcm_16k");
  const [showCodec, setShowCodec] = useState(false);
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
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: LUMO_COLORS.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 32, gap: 14 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={LUMO_COLORS.accent}
          />
        }
      >
        <MobileTopBar
          title="Lời nhắn gia đình"
          subtitle={`Đã thu ${voices.length}/4 ô phát thẳng về Loa Hub`}
        />

        <OfflineDegradedBanner />

        {loadingBootstrap ? (
          <SkeletonList rows={4} />
        ) : errorMessage && households.length === 0 ? (
          <ErrorStateCard message={errorMessage} onRetry={() => void bootstrap()} />
        ) : activeHouseholdId === null ? (
          <EmptyStateCard
            icon={<Mic size={26} color={LUMO_COLORS.accent} />}
            title="Chưa có ngôi nhà để gửi lời nhắn"
            description="Hãy tạo ngôi nhà hoặc nhập mã mời ở mục Bình An trước khi thu âm."
            ctaLabel="Về mục Bình An"
            onAction={() => router.push("/(tabs)/binh-an")}
          />
        ) : (
          <View style={{ gap: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <AppText variant="secondary">Thu âm bằng micro điện thoại</AppText>
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowCodec((v) => !v)}
                style={{
                  minHeight: 44,
                  paddingHorizontal: 12,
                  borderRadius: LUMO_RADIUS.button,
                  borderWidth: 1,
                  borderColor: LUMO_COLORS.border,
                  backgroundColor: LUMO_COLORS.surface,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <Settings2 size={15} color={LUMO_COLORS.accent} />
                <AppText variant="caption" color={LUMO_COLORS.textSecondary}>
                  {codec === "pcm_16k" ? "Dev 4MB (15s)" : "16MB (30s)"}
                </AppText>
              </Pressable>
            </View>

            {showCodec ? (
              <SurfaceCard elevated style={{ gap: 8 }}>
                <AppText variant="caption" color={LUMO_COLORS.textSecondary}>
                  Cấu hình bộ nhớ LittleFS của Hub:
                </AppText>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {(["pcm_16k", "pcm_24k"] as const).map((item) => {
                    const selected = codec === item;
                    return (
                      <Pressable
                        key={item}
                        accessibilityRole="button"
                        onPress={() => setCodec(item)}
                        style={{
                          flex: 1,
                          minHeight: 44,
                          borderRadius: LUMO_RADIUS.button,
                          borderWidth: 1,
                          borderColor: selected ? LUMO_COLORS.accent : LUMO_COLORS.border,
                          backgroundColor: selected ? LUMO_COLORS.accentSoft : LUMO_COLORS.surface,
                          alignItems: "center",
                          justifyContent: "center",
                          paddingHorizontal: 10,
                        }}
                      >
                        <AppText
                          variant="caption"
                          color={selected ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}
                        >
                          {item === "pcm_16k" ? "Dev 4MB (16kHz · 15s)" : "Prod 16MB (24kHz · 30s)"}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </SurfaceCard>
            ) : null}

            {VOICE_SLOTS_ORDERED.map((slot) => {
              const existing = voices.find((v) => v.slot_key === slot.slot_key);
              return (
                <VoiceSlotCard
                  key={slot.slot_key}
                  slot={slot}
                  voice={existing}
                  householdId={activeHouseholdId}
                  hubId={overview?.hub?.id ?? null}
                  codec={codec}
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
