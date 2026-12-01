import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { LUMO_COLORS } from "@lumohub/family-shared";
import { ApiError, apiClient } from "@/lib/api-client";
import { getEnvEasProjectId } from "@/lib/env";
import {
  buildCriticalLocalNotificationContent,
  IOS_CRITICAL_INTERRUPTION_LEVEL,
  LUMO_CRITICAL_CHANNEL_ID,
  LUMO_CRITICAL_VIBRATION_PATTERN,
} from "@/lib/push-payload";
import {
  clearStoredPushToken,
  getStoredPushToken,
  getStoredPushOwner,
  flushPushUnregister,
  queuePushUnregister,
  setStoredPushToken,
} from "@/lib/secure-storage";

export type PushRegistrationStatus =
  | "idle"
  | "registered"
  | "denied"
  | "simulator"
  | "error";

export interface PushRegistrationOutcome {
  status: PushRegistrationStatus;
  message: string;
  tokenProvider?: "expo" | "fcm" | "apns";
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    priority: Notifications.AndroidNotificationPriority.MAX,
  }),
});

export async function configureCriticalNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(LUMO_CRITICAL_CHANNEL_ID, {
    name: "Cảnh báo khẩn cấp LUMO",
    description: "Kênh ưu tiên cao cho SOS, té ngã và im lặng bất thường từ LUMO Hub.",
    importance: Notifications.AndroidImportance.MAX,
    bypassDnd: true,
    enableVibrate: true,
    vibrationPattern: [...LUMO_CRITICAL_VIBRATION_PATTERN],
    enableLights: true,
    lightColor: LUMO_COLORS.danger,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    showBadge: true,
    sound: "default",
    audioAttributes: {
      usage: Notifications.AndroidAudioUsage.ALARM,
      contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      flags: {
        enforceAudibility: true,
        requestHardwareAudioVideoSynchronization: false,
      },
    },
  });
}

function resolveEasProjectId(): string | undefined {
  const fromExtra = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)
    ?.eas?.projectId;
  const fromEasConfig = (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig
    ?.projectId;
  return getEnvEasProjectId() ?? fromExtra ?? fromEasConfig;
}

export async function registerMobilePushNotifications(): Promise<PushRegistrationOutcome> {
  await configureCriticalNotificationChannel();

  const existingPerms = await Notifications.getPermissionsAsync();
  let finalStatus = existingPerms.status;
  if (finalStatus !== "granted") {
    const requested = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
        allowCriticalAlerts: false,
      },
    });
    finalStatus = requested.status;
  }

  if (finalStatus !== "granted") {
    return {
      status: "denied",
      message: "Bạn chưa cấp quyền thông báo. Vui lòng bật trong Cài đặt để nhận cảnh báo khẩn cấp.",
    };
  }

  if (!Device.isDevice) {
    return {
      status: "simulator",
      message: "Máy ảo không tạo được Push Token thật. Kênh lumo_critical & Time-Sensitive đã sẵn sàng.",
    };
  }

  const platform: "ios" | "android" = Platform.OS === "ios" ? "ios" : "android";
  const deviceName = Device.modelName || Device.deviceName || `${platform.toUpperCase()} LUMO`;

  let pushToken = "";
  let tokenProvider: "expo" | "fcm" | "apns" = platform === "ios" ? "apns" : "fcm";

  const easProjectId = resolveEasProjectId();
  if (easProjectId) {
    try {
      const expoToken = await Notifications.getExpoPushTokenAsync({ projectId: easProjectId });
      if (expoToken.data) {
        pushToken = expoToken.data;
        tokenProvider = "expo";
      }
    } catch {
      // Fallback to native FCM/APNs device push token
    }
  }

  if (!pushToken) {
    try {
      const nativeToken = await Notifications.getDevicePushTokenAsync();
      if (typeof nativeToken.data === "string" && nativeToken.data.trim()) {
        pushToken = nativeToken.data.trim();
        tokenProvider = platform === "ios" ? "apns" : "fcm";
      }
    } catch {
      return {
        status: "error",
        message: "Chưa lấy được mã nhận thông báo từ thiết bị. Cần cấu hình EAS/FCM trong bản build native.",
      };
    }
  }

  if (!pushToken) {
    return {
      status: "error",
      message: "Thiết bị chưa trả về Push Token hợp lệ.",
    };
  }

  try {
    const owner = (await apiClient.getMe()).id;
    await flushPushUnregister(owner, (token) => apiClient.unregisterMobilePushToken({ push_token: token }));
    await apiClient.registerMobilePushToken({
      platform,
      push_token: pushToken,
      token_provider: tokenProvider,
      device_name: deviceName.slice(0, 100),
    });
    await setStoredPushToken(pushToken, owner);
    return {
      status: "registered",
      tokenProvider,
      message:
        platform === "android"
          ? `Đã bật kênh khẩn cấp Android (${LUMO_CRITICAL_CHANNEL_ID}).`
          : `Đã bật thông báo ưu tiên iOS (${IOS_CRITICAL_INTERRUPTION_LEVEL}).`,
    };
  } catch (err) {
    return {
      status: "error",
      message:
        err instanceof ApiError
          ? err.code === "PUSH_TOKEN_CONFLICT" ? "Thiết bị đang nhận thông báo cho một tài khoản khác." : err.message
          : "Không đăng ký được thông báo đẩy với máy chủ.",
    };
  }
}

export async function unregisterMobilePushNotifications(): Promise<void> {
  const stored = await getStoredPushToken();
  if (!stored) return;
  try {
    await apiClient.unregisterMobilePushToken({ push_token: stored });
  } catch {
    const owner = await getStoredPushOwner();
    if (owner !== null) await queuePushUnregister({ owner, token: stored });
  } finally {
    await clearStoredPushToken();
  }
}

export async function triggerCriticalLocalTestAlert(): Promise<void> {
  await configureCriticalNotificationChannel();
  await Notifications.scheduleNotificationAsync({
    content: buildCriticalLocalNotificationContent(
      "Kiểm tra thông báo khẩn cấp LUMO",
      "Chuông và rung ưu tiên cao đã hoạt động trên thiết bị này.",
      { kind: "local_self_test" }
    ),
    trigger:
      Platform.OS === "android"
        ? { channelId: LUMO_CRITICAL_CHANNEL_ID }
        : null,
  });
}
