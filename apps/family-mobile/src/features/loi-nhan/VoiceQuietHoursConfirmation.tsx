import { View } from "react-native";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";

export function VoiceQuietHoursConfirmation({ onPlay, onCancel }: { onPlay: () => void; onCancel: () => void }) {
  return (
    <SurfaceCard tone="warn" style={{ gap: 10 }}>
      <AppText variant="label">Hiện đang trong Giờ yên tĩnh ban đêm. Bạn có muốn phát bản thu này ngay không?</AppText>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TouchButton style={{ flex: 1 }} onPress={onPlay}>Vẫn phát ngay</TouchButton>
        <TouchButton variant="secondary" style={{ flex: 1 }} onPress={onCancel}>Để sau</TouchButton>
      </View>
    </SurfaceCard>
  );
}
