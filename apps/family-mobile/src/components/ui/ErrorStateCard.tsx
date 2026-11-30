import React from "react";
import { View } from "react-native";
import { AlertCircle, RefreshCw } from "lucide-react-native";
import { LUMO_COLORS, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";

interface ErrorStateCardProps {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}

export function ErrorStateCard({ message, onRetry, retrying = false }: ErrorStateCardProps) {
  return (
    <SurfaceCard style={{ alignItems: "center", gap: 12, paddingVertical: 24 }}>
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: LUMO_RADIUS.pill,
          backgroundColor: LUMO_COLORS.dangerSoft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <AlertCircle size={24} color={LUMO_COLORS.danger} />
      </View>
      <AppText variant="h2" style={{ textAlign: "center" }}>
        Không thể tải dữ liệu lúc này
      </AppText>
      <AppText variant="secondary" style={{ textAlign: "center" }}>
        {message}
      </AppText>
      <TouchButton
        variant="secondary"
        fullWidth
        loading={retrying}
        icon={<RefreshCw size={18} color={LUMO_COLORS.text} />}
        onPress={onRetry}
      >
        Thử tải lại
      </TouchButton>
    </SurfaceCard>
  );
}
