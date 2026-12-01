import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { Home } from "lucide-react-native";
import { HouseholdCreateSchema, JoinInviteRequestSchema, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";

interface NoHouseholdCardProps {
  onDone: () => Promise<void>;
}

export function NoHouseholdCard({ onDone }: NoHouseholdCardProps) {
  const { colors } = useLumoTheme();
  const [tab, setTab] = useState<"create" | "join">("create");
  const [name, setName] = useState("Nhà Ba Mẹ");
  const [inviteCode, setInviteCode] = useState("");
  const [relationship, setRelationship] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreate = async () => {
    setErrorMsg(null);
    const parsed = HouseholdCreateSchema.safeParse({
      name,
      timezone: "Asia/Ho_Chi_Minh",
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Tên hộ gia đình chưa hợp lệ.");
      return;
    }
    setBusy(true);
    try {
      await apiClient.createHousehold(parsed.data);
      await onDone();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa tạo được ngôi nhà mới.");
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    setErrorMsg(null);
    const parsed = JoinInviteRequestSchema.safeParse({
      invite_code: inviteCode,
      relationship_label: relationship.trim() || undefined,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Mã mời gồm đúng 6 chữ số.");
      return;
    }
    setBusy(true);
    try {
      await apiClient.joinHousehold(parsed.data);
      setInviteCode("");
      setRelationship("");
      await onDone();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Mã mời không đúng hoặc đã hết hạn.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SurfaceCard style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: LUMO_RADIUS.pill,
            backgroundColor: colors.accentSoft,
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Home size={22} color={colors.accentInk} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <AppText variant="h1">Chưa có ngôi nhà nào được liên kết</AppText>
          <AppText variant="secondary">
            Tạo ngôi nhà mới để ghép nối LUMO Hub hoặc nhập mã mời 6 số từ anh chị em trong gia đình.
          </AppText>
        </View>
      </View>

      <View style={{ flexDirection: "row", backgroundColor: colors.bgMuted, borderRadius: LUMO_RADIUS.subcard, padding: 4, gap: 4 }}>
        {(
          [
            { key: "create", label: "Tạo ngôi nhà mới" },
            { key: "join", label: "Nhập mã mời" },
          ] as const
        ).map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setTab(item.key);
                setErrorMsg(null);
              }}
              style={{
                flex: 1,
                minHeight: 44,
                borderRadius: LUMO_RADIUS.button,
                backgroundColor: active ? colors.surface : "transparent",
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 8,
              }}
            >
              <AppText variant="label" numberOfLines={1} color={active ? colors.accentInk : colors.textSecondary}>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {tab === "create" ? (
        <View style={{ gap: 12 }}>
          <AppTextInput
            label="Tên ngôi nhà"
            maxLength={120}
            value={name}
            onChangeText={setName}
            placeholder="Ví dụ: Nhà Ba Mẹ"
          />
          <TouchButton size="lg" fullWidth loading={busy} onPress={() => void handleCreate()}>
            Bắt đầu thiết lập ngôi nhà
          </TouchButton>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <AppTextInput
            label="Mã mời 6 chữ số"
            numeric
            keyboardType="number-pad"
            maxLength={6}
            value={inviteCode}
            onChangeText={(t) => setInviteCode(t.replace(/\D/g, ""))}
            placeholder="Ví dụ: 123456"
          />
          <AppTextInput
            label="Vai trò trong nhà (không bắt buộc)"
            maxLength={60}
            value={relationship}
            onChangeText={setRelationship}
            placeholder="Ví dụ: Con gái út"
          />
          <TouchButton size="lg" fullWidth loading={busy} onPress={() => void handleJoin()}>
            Tham gia ngôi nhà
          </TouchButton>
        </View>
      )}

      {errorMsg ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 12 }}>
          <AppText variant="label" color={colors.dangerInk}>{errorMsg}</AppText>
        </View>
      ) : null}
    </SurfaceCard>
  );
}
