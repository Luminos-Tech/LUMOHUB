import React, { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Mic } from "lucide-react-native";
import {
  VOICE_SLOTS_ORDERED,
  isCustomVoiceSlot,
  type VoiceSlotMeta,
} from "@lumohub/family-shared";
import { MobileTopBar } from "@/components/layout/MobileTopBar";
import { AppText } from "@/components/ui/AppText";
import { EmptyStateCard } from "@/components/ui/EmptyStateCard";
import { ErrorStateCard } from "@/components/ui/ErrorStateCard";
import { SkeletonList } from "@/components/ui/Skeleton";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { CustomVoiceSheetModal } from "@/features/loi-nhan/CustomVoiceSheetModal";
import { VoiceSlotCard } from "@/features/loi-nhan/VoiceSlotCard";
import { VoiceSlotSheetModal } from "@/features/loi-nhan/VoiceSlotSheetModal";
import { VoiceStudioHero } from "@/features/loi-nhan/VoiceStudioHero";
import { usePullRefresh } from "@/hooks/usePullRefresh";
import { useFamilyStore } from "@/stores/family-store";

type ActiveSheetTarget =
  | { kind: "preset"; slot: VoiceSlotMeta }
  | { kind: "custom"; voiceId: number }
  | null;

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

  const { refreshing, onRefresh } = usePullRefresh();
  const [sheetTarget, setSheetTarget] = useState<ActiveSheetTarget>(null);
  const [customSheetOpen, setCustomSheetOpen] = useState(false);

  const hub = overview?.hub ?? null;
  const codec = hub?.capabilities?.includes("audio_16k") ? "pcm_16k" : "pcm_24k";
  const customVoices = voices.filter((v) => isCustomVoiceSlot(v.slot_key));
  const activeSlot = sheetTarget?.kind === "preset" ? sheetTarget.slot : null;
  const activeVoice =
    sheetTarget?.kind === "preset"
      ? voices.find((v) => v.slot_key === sheetTarget.slot.slot_key)
      : sheetTarget?.kind === "custom"
        ? voices.find((v) => v.id === sheetTarget.voiceId)
        : undefined;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: "transparent" }}>
      <MobileTopBar title="Lời nhắn" />

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 98, gap: 12 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.accentInk} />
        }
      >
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
              {VOICE_SLOTS_ORDERED.map((slot, idx) => (
                <VoiceSlotCard
                  key={slot.slot_key}
                  slot={slot}
                  voice={voices.find((v) => v.slot_key === slot.slot_key)}
                  hubId={hub?.id ?? null}
                  isOffline={!isOnlineBrowser}
                  showDivider={idx > 0}
                  onOpenSheet={() => setSheetTarget({ kind: "preset", slot })}
                />
              ))}
            </SurfaceCard>

            {customVoices.length > 0 ? (
              <SurfaceCard style={{ padding: 0, overflow: "hidden" }}>
                <View style={{ paddingHorizontal: 15, paddingVertical: 10 }}>
                  <AppText variant="caption" color={colors.textMuted} style={{ textTransform: "uppercase" }}>
                    Lời nhắn thêm ({customVoices.length})
                  </AppText>
                </View>
                {customVoices.map((voice) => (
                  <VoiceSlotCard
                    key={voice.id}
                    title={voice.title}
                    voice={voice}
                    hubId={hub?.id ?? null}
                    isOffline={!isOnlineBrowser}
                    showDivider
                    onOpenSheet={() => setSheetTarget({ kind: "custom", voiceId: voice.id })}
                  />
                ))}
              </SurfaceCard>
            ) : null}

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
            visible={sheetTarget !== null}
            slot={activeSlot}
            voice={activeVoice}
            householdId={activeHouseholdId}
            hubId={hub?.id ?? null}
            codec={codec}
            isOffline={!isOnlineBrowser}
            onClose={() => setSheetTarget(null)}
            onChanged={refreshVoices}
          />
          <CustomVoiceSheetModal
            visible={customSheetOpen}
            householdId={activeHouseholdId}
            codec={codec}
            isOffline={!isOnlineBrowser}
            onClose={() => setCustomSheetOpen(false)}
            onSaved={refreshVoices}
          />
        </>
      ) : null}
    </SafeAreaView>
  );
}
