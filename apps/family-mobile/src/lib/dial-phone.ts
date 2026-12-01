import { Linking } from "react-native";
import { sanitizeTelHref } from "@lumohub/family-shared";

export async function dialPhoneSafe(phone: string | null | undefined): Promise<void> {
  const href = sanitizeTelHref(phone);
  if (href) await Linking.openURL(href);
}
