import React from "react";
import { View } from "react-native";
import { formatLocalDateIso } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { useLumoTheme } from "@/context/ThemeContext";

export interface BirthDateParts {
  day: string;
  month: string;
  year: string;
}

export function splitBirthDateParts(iso: string | null | undefined): BirthDateParts {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return { day: "", month: "", year: "" };
  }
  const [year = "", month = "", day = ""] = iso.split("-");
  return { day: String(Number(day)), month: String(Number(month)), year };
}

export function buildBirthDateIso(parts: BirthDateParts): { value: string | null; error: string | null } {
  const dStr = parts.day.trim();
  const mStr = parts.month.trim();
  const yStr = parts.year.trim();
  if (!dStr && !mStr && !yStr) return { value: null, error: null };
  if (!dStr || !mStr || !yStr) {
    return { value: null, error: "Nhập đủ ngày, tháng, năm sinh." };
  }
  const d = Number(dStr);
  const m = Number(mStr);
  const y = Number(yStr);
  if (!Number.isInteger(d) || !Number.isInteger(m) || !Number.isInteger(y) || y < 1900 || m < 1 || m > 12 || d < 1 || d > 31) {
    return { value: null, error: "Ngày sinh không hợp lệ." };
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return { value: null, error: "Ngày sinh không tồn tại." };
  }
  const iso = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const todayIso = formatLocalDateIso(Date.now(), "Asia/Ho_Chi_Minh");
  if (iso > todayIso) {
    return { value: null, error: "Ngày sinh không hợp lệ." };
  }
  return { value: iso, error: null };
}

interface ElderBirthDateInputsProps {
  value: BirthDateParts;
  onChange: (next: BirthDateParts) => void;
}

export function ElderBirthDateInputs({ value, onChange }: ElderBirthDateInputsProps) {
  const { colors } = useLumoTheme();
  const cleanDigits = (text: string) => text.replace(/\D/g, "");

  return (
    <View style={{ gap: 4 }}>
      <AppText variant="caption" color={colors.textMuted}>Ngày sinh</AppText>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <AppTextInput
          flex={1}
          numeric
          keyboardType="number-pad"
          maxLength={2}
          value={value.day}
          onChangeText={(t) => onChange({ ...value, day: cleanDigits(t) })}
          placeholder="Ngày"
        />
        <AppTextInput
          flex={1}
          numeric
          keyboardType="number-pad"
          maxLength={2}
          value={value.month}
          onChangeText={(t) => onChange({ ...value, month: cleanDigits(t) })}
          placeholder="Tháng"
        />
        <AppTextInput
          flex={1}
          numeric
          keyboardType="number-pad"
          maxLength={4}
          value={value.year}
          onChangeText={(t) => onChange({ ...value, year: cleanDigits(t) })}
          placeholder="Năm"
        />
      </View>
    </View>
  );
}
